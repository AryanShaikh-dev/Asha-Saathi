import os
import shutil
import tempfile
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

from app.engine import (
    BadAudioError,
    SpeechEngine,
    SttUnavailableError,
    convert_to_wav_16k_mono,
    get_wav_duration_seconds,
)

SUPPORTED_LANGUAGES = {"mr", "hi", "en"}
ALLOWED_CONTENT_TYPES = {
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/mpeg",
    "audio/mp3",
    "audio/aac",
    "audio/flac",
    "video/webm",
    "application/octet-stream",
}


def get_settings() -> dict[str, object]:
    return {
        "model_name": os.getenv("WHISPER_MODEL", "large-v3-turbo"),
        "device": os.getenv("WHISPER_DEVICE", "cpu"),
        "compute_type": os.getenv("WHISPER_COMPUTE_TYPE", "int8"),
        "max_audio_mb": int(os.getenv("MAX_AUDIO_MB", "10")),
        "max_audio_seconds": int(os.getenv("MAX_AUDIO_SECONDS", "60")),
        "temp_dir": os.getenv(
            "STT_TEMP_DIR", os.path.join(tempfile.gettempdir(), "asha_stt")
        ),
    }


def create_app(engine: Optional[SpeechEngine] = None) -> FastAPI:
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        os.makedirs(str(settings["temp_dir"]), exist_ok=True)
        if engine is not None:
            application.state.engine = engine
        else:
            eng = SpeechEngine(
                model_name=str(settings["model_name"]),
                device=str(settings["device"]),
                compute_type=str(settings["compute_type"]),
            )
            if os.getenv("STT_SKIP_MODEL_LOAD", "0") != "1":
                eng.load()
            application.state.engine = eng
        yield

    application = FastAPI(title="Asha Saathi STT Service", lifespan=lifespan)

    @application.exception_handler(HTTPException)
    async def http_exception_handler(_request: object, exc: HTTPException) -> JSONResponse:
        if isinstance(exc.detail, dict):
            return JSONResponse(status_code=exc.status_code, content=exc.detail)
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": "STT_ERROR", "message": str(exc.detail)},
        )

    @application.get("/health")
    def health() -> JSONResponse:
        eng: SpeechEngine = application.state.engine
        if not eng.is_loaded:
            return JSONResponse(
                status_code=503,
                content={
                    "status": "loading",
                    "service": "stt",
                    "model_loaded": False,
                    "model": eng.model_name,
                },
            )
        return JSONResponse(
            status_code=200,
            content={
                "status": "ok",
                "service": "stt",
                "model_loaded": True,
                "model": eng.model_name,
            },
        )

    @application.post("/transcribe")
    async def transcribe(
        file: UploadFile = File(...),
        language: Optional[str] = Form(default=None),
    ) -> JSONResponse:
        cfg = get_settings()
        max_bytes = int(cfg["max_audio_mb"]) * 1024 * 1024  # type: ignore[arg-type]
        max_seconds = float(cfg["max_audio_seconds"])  # type: ignore[arg-type]
        base_temp_dir = str(cfg["temp_dir"])
        os.makedirs(base_temp_dir, exist_ok=True)

        lang_hint: Optional[str] = None
        if language is not None and language.strip() != "":
            normalized_lang = language.strip().lower()
            if normalized_lang not in SUPPORTED_LANGUAGES:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "error": "BAD_AUDIO",
                        "message": "Unsupported language hint",
                    },
                )
            lang_hint = normalized_lang

        content_type = (file.content_type or "").split(";")[0].strip().lower()
        if content_type and content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=415,
                detail={
                    "error": "BAD_AUDIO",
                    "message": "Unsupported audio media type",
                },
            )

        request_dir = os.path.join(base_temp_dir, uuid.uuid4().hex)
        os.makedirs(request_dir, exist_ok=True)
        raw_path = os.path.join(request_dir, "input")
        wav_path = os.path.join(request_dir, "audio.wav")

        try:
            total_bytes = 0
            with open(raw_path, "wb") as out_file:
                while True:
                    chunk = await file.read(1024 * 256)
                    if not chunk:
                        break
                    total_bytes += len(chunk)
                    if total_bytes > max_bytes:
                        raise HTTPException(
                            status_code=413,
                            detail={
                                "error": "AUDIO_TOO_LARGE",
                                "message": "Audio exceeds maximum allowed size",
                            },
                        )
                    out_file.write(chunk)

            if total_bytes == 0:
                raise HTTPException(
                    status_code=400,
                    detail={"error": "BAD_AUDIO", "message": "Empty audio file"},
                )

            try:
                convert_to_wav_16k_mono(raw_path, wav_path)
                duration_s = get_wav_duration_seconds(wav_path)
            except BadAudioError as exc:
                raise HTTPException(
                    status_code=415,
                    detail={"error": "BAD_AUDIO", "message": str(exc)},
                ) from exc

            if duration_s > max_seconds:
                raise HTTPException(
                    status_code=422,
                    detail={
                        "error": "AUDIO_TOO_LONG",
                        "message": "Audio exceeds maximum duration",
                    },
                )

            eng: SpeechEngine = application.state.engine
            try:
                result = eng.transcribe(
                    wav_path, language_hint=lang_hint, duration_seconds=duration_s
                )
            except SttUnavailableError as exc:
                raise HTTPException(
                    status_code=503,
                    detail={"error": "STT_UNAVAILABLE", "message": str(exc)},
                ) from exc

            return JSONResponse(status_code=200, content=result)
        finally:
            await file.close()
            shutil.rmtree(request_dir, ignore_errors=True)

    @application.websocket("/ws")
    async def websocket_transcribe(websocket: WebSocket) -> None:
        await websocket.accept()
        cfg = get_settings()
        base_temp_dir = str(cfg["temp_dir"])
        os.makedirs(base_temp_dir, exist_ok=True)
        request_dir = os.path.join(base_temp_dir, uuid.uuid4().hex)
        os.makedirs(request_dir, exist_ok=True)
        wav_path = os.path.join(request_dir, "stream.wav")
        pcm_buffer = bytearray()
        lang_hint: Optional[str] = None

        try:
            while True:
                msg = await websocket.receive()
                if msg.get("type") == "websocket.disconnect":
                    break
                if "bytes" in msg and msg["bytes"] is not None:
                    pcm_buffer.extend(msg["bytes"])
                    if len(pcm_buffer) >= 32000:
                        _write_pcm16_wav(wav_path, bytes(pcm_buffer))
                        eng: SpeechEngine = application.state.engine
                        if eng.is_loaded:
                            res = eng.transcribe(
                                wav_path,
                                language_hint=lang_hint,
                                duration_seconds=len(pcm_buffer) / 32000.0,
                            )
                            await websocket.send_json(
                                {"type": "partial", "text": res["text"]}
                            )
                elif "text" in msg and msg["text"] is not None:
                    text_msg = msg["text"].strip()
                    if text_msg.startswith("lang:"):
                        hint = text_msg.split(":", 1)[1].strip().lower()
                        if hint in SUPPORTED_LANGUAGES:
                            lang_hint = hint
                    elif text_msg == "end":
                        break

            if len(pcm_buffer) > 0:
                _write_pcm16_wav(wav_path, bytes(pcm_buffer))
                eng = application.state.engine
                res = eng.transcribe(
                    wav_path,
                    language_hint=lang_hint,
                    duration_seconds=len(pcm_buffer) / 32000.0,
                )
                await websocket.send_json({"type": "final", **res})
            else:
                await websocket.send_json(
                    {
                        "type": "final",
                        "text": "",
                        "language": lang_hint or "mr",
                        "confidence": 0.0,
                        "durationMs": 0,
                        "segments": [],
                    }
                )
        except WebSocketDisconnect:
            pass
        finally:
            shutil.rmtree(request_dir, ignore_errors=True)

    return application


def _write_pcm16_wav(wav_path: str, pcm_bytes: bytes) -> None:
    import wave

    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(pcm_bytes)


app = create_app()
