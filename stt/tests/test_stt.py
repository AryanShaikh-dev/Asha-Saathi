import io
import math
import os
import subprocess
import wave
from types import SimpleNamespace
from typing import Any, Optional

import pytest
from fastapi.testclient import TestClient

from app.engine import (
    BadAudioError,
    SegmentInfo,
    SpeechEngine,
    compute_confidence,
    convert_to_wav_16k_mono,
    get_wav_duration_seconds,
)
from app.main import create_app


def make_wav_bytes(duration_s: float = 1.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    n_frames = int(duration_s * sample_rate)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * n_frames)
    return buf.getvalue()


def make_webm_opus_bytes(tmp_path: Any, duration_s: float = 1.0) -> bytes:
    wav_path = tmp_path / "src.wav"
    webm_path = tmp_path / "src.webm"
    wav_path.write_bytes(make_wav_bytes(duration_s=duration_s))
    res = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-nostdin",
            "-i",
            str(wav_path),
            "-c:a",
            "libopus",
            str(webm_path),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        check=False,
    )
    assert res.returncode == 0, res.stderr.decode(errors="ignore")
    return webm_path.read_bytes()


class FakeWhisperModel:
    def __init__(self, mode: str = "normal") -> None:
        self.mode = mode
        self.last_language: Optional[str] = None

    def transcribe(
        self,
        _wav_path: str,
        language: Optional[str] = None,
        vad_filter: bool = True,
        condition_on_previous_text: bool = False,
        **_kwargs: Any,
    ) -> tuple[list[Any], Any]:
        assert vad_filter is True
        assert condition_on_previous_text is False
        self.last_language = language

        if self.mode == "error":
            raise RuntimeError("inference crash")
        if self.mode == "silence":
            return [], SimpleNamespace(language=language or "mr")

        text = (
            "आज सविता ताईच्या घरी भेट दिली."
            if language == "mr"
            else "आज सविता ताई के घर गई।"
        )
        seg = SimpleNamespace(
            start=0.0,
            end=1.2,
            text=text,
            avg_logprob=-0.2,
            no_speech_prob=0.05,
        )
        return [seg], SimpleNamespace(language=language or "hi")


@pytest.fixture()
def temp_dir(tmp_path: Any, monkeypatch: pytest.MonkeyPatch) -> str:
    d = str(tmp_path / "stt_tmp")
    os.makedirs(d, exist_ok=True)
    monkeypatch.setenv("STT_TEMP_DIR", d)
    return d


def build_client(mode: str = "normal", loaded: bool = True) -> TestClient:
    engine = SpeechEngine(model_name="small", device="cpu", compute_type="int8")
    if loaded:
        engine._model = FakeWhisperModel(mode=mode)
    app = create_app(engine=engine)
    return TestClient(app)


def test_pt01_health_ok(temp_dir: str) -> None:
    with build_client(loaded=True) as client:
        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["model_loaded"] is True
        assert body["model"] == "small"


def test_health_loading_returns_503(temp_dir: str) -> None:
    with build_client(loaded=False) as client:
        res = client.get("/health")
        assert res.status_code == 503
        assert res.json()["model_loaded"] is False


def test_pt02_hindi_transcribe_and_pt09_cleanup(temp_dir: str) -> None:
    wav = make_wav_bytes(duration_s=1.0)
    with build_client(mode="normal") as client:
        res = client.post(
            "/transcribe",
            files={"file": ("sample_hi.wav", wav, "audio/wav")},
            data={"language": "hi"},
        )
        assert res.status_code == 200
        body = res.json()
        assert len(body["text"]) > 0
        assert body["language"] == "hi"
        assert 0.0 <= body["confidence"] <= 1.0
        assert body["durationMs"] > 0
        assert len(body["segments"]) == 1
    assert os.listdir(temp_dir) == []


def test_pt03_file_over_10mb_rejected(temp_dir: str) -> None:
    oversized = b"0" * (10 * 1024 * 1024 + 1)
    with build_client() as client:
        res = client.post(
            "/transcribe",
            files={"file": ("big.wav", oversized, "audio/wav")},
        )
        assert res.status_code == 413
        assert res.json()["error"] == "AUDIO_TOO_LARGE"
    assert os.listdir(temp_dir) == []


def test_pt04_non_audio_rejected(temp_dir: str) -> None:
    with build_client() as client:
        res_mime = client.post(
            "/transcribe",
            files={"file": ("notes.txt", b"hello world", "text/plain")},
        )
        assert res_mime.status_code in (400, 415)
        assert res_mime.json()["error"] == "BAD_AUDIO"

        res_corrupt = client.post(
            "/transcribe",
            files={"file": ("bad.wav", b"not-a-real-wav", "audio/wav")},
        )
        assert res_corrupt.status_code in (400, 415)
        assert res_corrupt.json()["error"] == "BAD_AUDIO"
    assert os.listdir(temp_dir) == []


def test_pt05_audio_longer_than_60s_rejected(temp_dir: str) -> None:
    long_wav = make_wav_bytes(duration_s=61.0, sample_rate=8000)
    with build_client() as client:
        res = client.post(
            "/transcribe",
            files={"file": ("long.wav", long_wav, "audio/wav")},
        )
        assert res.status_code == 422
        assert res.json()["error"] == "AUDIO_TOO_LONG"
    assert os.listdir(temp_dir) == []


def test_pt06_webm_opus_and_wav_accepted(temp_dir: str, tmp_path: Any) -> None:
    wav = make_wav_bytes(duration_s=0.5)
    webm = make_webm_opus_bytes(tmp_path, duration_s=0.5)
    with build_client() as client:
        r_wav = client.post(
            "/transcribe",
            files={"file": ("clip.wav", wav, "audio/wav")},
        )
        r_webm = client.post(
            "/transcribe",
            files={"file": ("clip.webm", webm, "audio/webm")},
        )
        assert r_wav.status_code == 200
        assert r_webm.status_code == 200
    assert os.listdir(temp_dir) == []


def test_pt07_silence_returns_empty_no_hallucination(temp_dir: str) -> None:
    silence = make_wav_bytes(duration_s=2.0)
    with build_client(mode="silence") as client:
        res = client.post(
            "/transcribe",
            files={"file": ("silence.wav", silence, "audio/wav")},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["text"] == ""
        assert body["confidence"] == 0.0
    assert os.listdir(temp_dir) == []


def test_pt08_language_hint_hi_then_mr(temp_dir: str) -> None:
    wav = make_wav_bytes(duration_s=0.5)
    with build_client() as client:
        r_hi = client.post(
            "/transcribe",
            files={"file": ("a.wav", wav, "audio/wav")},
            data={"language": "hi"},
        )
        r_mr = client.post(
            "/transcribe",
            files={"file": ("b.wav", wav, "audio/wav")},
            data={"language": "mr"},
        )
        assert r_hi.status_code == 200
        assert r_hi.json()["language"] == "hi"
        assert r_mr.status_code == 200
        assert r_mr.json()["language"] == "mr"


def test_pt12_model_failure_returns_503_json(temp_dir: str) -> None:
    wav = make_wav_bytes(duration_s=0.5)
    with build_client(mode="error") as client:
        res = client.post(
            "/transcribe",
            files={"file": ("a.wav", wav, "audio/wav")},
        )
        assert res.status_code == 503
        assert res.json()["error"] == "STT_UNAVAILABLE"
    assert os.listdir(temp_dir) == []


def test_compute_confidence_unit() -> None:
    assert compute_confidence([], "") == 0.0
    segs = [SegmentInfo(0.0, 1.0, "hi", avg_logprob=-0.2, no_speech_prob=0.0)]
    assert math.isclose(compute_confidence(segs, "hi"), math.exp(-0.2), rel_tol=1e-4)
    segs_noisy = [SegmentInfo(0.0, 1.0, "hi", avg_logprob=-0.2, no_speech_prob=0.5)]
    assert math.isclose(
        compute_confidence(segs_noisy, "hi"), math.exp(-0.2) * 0.5, rel_tol=1e-4
    )


def test_ffmpeg_and_duration_errors(tmp_path: Any) -> None:
    bad_in = tmp_path / "bad.bin"
    bad_in.write_bytes(b"invalid")
    with pytest.raises(BadAudioError):
        convert_to_wav_16k_mono(str(bad_in), str(tmp_path / "out.wav"))
    with pytest.raises(BadAudioError):
        get_wav_duration_seconds(str(bad_in))


def test_pt10_websocket_streaming_partials_and_final(temp_dir: str) -> None:
    pcm_chunk = b"\x00\x00" * 16000  # 1 second of 16 kHz mono PCM16
    with build_client() as client:
        with client.websocket_connect("/ws") as ws:
            ws.send_text("lang:mr")
            ws.send_bytes(pcm_chunk)
            partial = ws.receive_json()
            assert partial["type"] == "partial"
            assert len(partial["text"]) > 0

            ws.send_text("end")
            final = ws.receive_json()
            assert final["type"] == "final"
            assert final["language"] == "mr"
            assert final["durationMs"] >= 1000
    assert os.listdir(temp_dir) == []


def test_pt11_concurrent_requests_do_not_mix(temp_dir: str) -> None:
    import concurrent.futures

    wav = make_wav_bytes(duration_s=0.5)
    with build_client() as client:
        def call(lang: str) -> tuple[str, str]:
            r = client.post(
                "/transcribe",
                files={"file": (f"{lang}.wav", wav, "audio/wav")},
                data={"language": lang},
            )
            assert r.status_code == 200
            return lang, r.json()["language"]

        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            results = list(pool.map(call, ["hi", "mr", "hi"]))
        assert results == [("hi", "hi"), ("mr", "mr"), ("hi", "hi")]
    assert os.listdir(temp_dir) == []
