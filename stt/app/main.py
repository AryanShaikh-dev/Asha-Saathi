from fastapi import FastAPI

app = FastAPI(title="Asha Saathi STT Service")


@app.get("/health")
def health() -> dict[str, object]:
    return {"status": "ok", "service": "stt", "model_loaded": False}
