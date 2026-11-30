import math
import os
import subprocess
import wave
from dataclasses import dataclass
from typing import Any, Optional


class AudioTooLargeError(Exception):
    pass


class AudioTooLongError(Exception):
    pass


class BadAudioError(Exception):
    pass


class SttUnavailableError(Exception):
    pass


@dataclass
class SegmentInfo:
    start: float
    end: float
    text: str
    avg_logprob: float
    no_speech_prob: float


def compute_confidence(segments: list[SegmentInfo], text: str) -> float:
    """Compute [0, 1] confidence as exp(mean avg_logprob) * (1 - mean no_speech_prob)."""
    if not text.strip() or not segments:
        return 0.0
    mean_logprob = sum(seg.avg_logprob for seg in segments) / len(segments)
    mean_no_speech = sum(seg.no_speech_prob for seg in segments) / len(segments)
    raw = math.exp(mean_logprob) * max(0.0, 1.0 - mean_no_speech)
    return max(0.0, min(1.0, raw))


def convert_to_wav_16k_mono(input_path: str, output_path: str) -> None:
    """Convert any supported audio file to 16 kHz mono PCM WAV with noise/level normalization."""
    cmd = [
        "ffmpeg",
        "-y",
        "-nostdin",
        "-i",
        input_path,
        "-af",
        "highpass=f=80,dynaudnorm",
        "-ar",
        "16000",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
        "-f",
        "wav",
        output_path,
    ]
    try:
        result = subprocess.run(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            timeout=30,
            check=False,
        )
    except (subprocess.TimeoutExpired, OSError) as exc:
        raise BadAudioError("Failed to decode audio") from exc

    if result.returncode != 0 or not os.path.exists(output_path):
        raise BadAudioError("Invalid or unsupported audio file")


def get_wav_duration_seconds(wav_path: str) -> float:
    """Return duration in seconds of a WAV file."""
    try:
        with wave.open(wav_path, "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            if rate <= 0:
                raise BadAudioError("Invalid WAV sample rate")
            return frames / float(rate)
    except (wave.Error, EOFError) as exc:
        raise BadAudioError("Corrupt WAV output") from exc


INITIAL_PROMPTS: dict[Optional[str], str] = {
    "mr": (
        "आशा साथी आरोग्य भेट नोंद. आज सविता ताई, मीना ताई, सुनीता ताईंच्या घरी भेट दिली. "
        "बाळ तीन महिने, सहा महिने आहे. लसीकरण बाकी आहे. गरोदर तपासणी, नवजात बालक. "
        "पुढची भेट सोमवारी, मंगळवारी, बुधवारी, गुरुवारी, शुक्रवारी, शनिवारी, उद्या. "
        "पेंटाव्हॅलेंट, बीसीजी, पोलिओ, ताप, खोकला."
    ),
    "hi": (
        "आशा साथी स्वास्थ्य विजिट। आज सविता ताई, मीना दीदी के घर गई। "
        "बच्चा तीन महीने, छह महीने का है। टीकाकरण, गर्भवती जांच, नवजात शिशु। "
        "अगली विजिट सोमवार, मंगलवार, बुधवार, गुरुवार, शुक्रवार, कल। "
        "पेंटावेलेंट, बीसीजी, पोलियो, बुखार।"
    ),
    "en": (
        "ASHA Saathi health visit. Visited Savita tai, Meena didi today. "
        "Baby is 3 months, 6 months old. Vaccination followup, pregnancy checkup, newborn visit. "
        "Next visit Monday, Tuesday, Wednesday, Thursday, Friday, tomorrow. "
        "Pentavalent, BCG, OPV, fever."
    ),
    None: (
        "आशा साथी भेट. आज सविता ताई, मीना ताईंच्या घरी भेट दिली. बाळ महिने आहे. "
        "लसीकरण, गरोदर तपासणी, पुढची भेट सोमवारी, मंगळवारी, उद्या. "
        "Savita tai, vaccination followup, next visit Tuesday."
    ),
}


class SpeechEngine:
    """Wrapper around faster-whisper loaded once at startup."""

    def __init__(
        self,
        model_name: str = "large-v3-turbo",
        device: str = "cpu",
        compute_type: str = "int8",
    ) -> None:
        self.model_name = model_name
        self.device = device
        self.compute_type = compute_type
        self._model: Any = None

    @property
    def is_loaded(self) -> bool:
        return self._model is not None

    def load(self) -> None:
        if self._model is not None:
            return
        from faster_whisper import WhisperModel

        self._model = WhisperModel(
            self.model_name,
            device=self.device,
            compute_type=self.compute_type,
            cpu_threads=4,
        )

    def transcribe(
        self,
        wav_path: str,
        language_hint: Optional[str] = None,
        duration_seconds: Optional[float] = None,
    ) -> dict[str, Any]:
        if not self.is_loaded:
            raise SttUnavailableError("Speech model is not loaded")

        try:
            prompt = INITIAL_PROMPTS.get(language_hint, INITIAL_PROMPTS[None])
            raw_segments, info = self._model.transcribe(
                wav_path,
                language=language_hint if language_hint else None,
                initial_prompt=prompt,
                beam_size=2,
                temperature=0.0,
                repetition_penalty=1.15,
                no_repeat_ngram_size=3,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 400, "speech_pad_ms": 200},
                condition_on_previous_text=False,
            )
            segments: list[SegmentInfo] = []
            for seg in raw_segments:
                segments.append(
                    SegmentInfo(
                        start=float(seg.start),
                        end=float(seg.end),
                        text=str(seg.text).strip(),
                        avg_logprob=float(seg.avg_logprob),
                        no_speech_prob=float(seg.no_speech_prob),
                    )
                )
        except Exception as exc:
            raise SttUnavailableError("Transcription failed") from exc

        full_text = " ".join(s.text for s in segments if s.text).strip()
        confidence = compute_confidence(segments, full_text)
        detected_language = (
            language_hint
            if language_hint
            else str(getattr(info, "language", "unknown") or "unknown")
        )
        duration_ms = int(round((duration_seconds or 0.0) * 1000))

        return {
            "text": full_text,
            "language": detected_language,
            "confidence": round(confidence, 4),
            "durationMs": duration_ms,
            "segments": [
                {
                    "start": s.start,
                    "end": s.end,
                    "text": s.text,
                    "avgLogprob": s.avg_logprob,
                    "noSpeechProb": s.no_speech_prob,
                }
                for s in segments
            ],
        }
