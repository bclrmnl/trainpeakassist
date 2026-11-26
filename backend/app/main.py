from fastapi import FastAPI

app = FastAPI(
    title="TrainPeakAssist API",
    docs_url=None,
    redoc_url=None,
)

@app.get("/healthz")
def health():
    return {"status": "healthy"}

@app.get("/api/v1/status")
def status():
    return {
        "application": "TrainPeakAssist",
        "status": "operational",
        "garmin_integration": "not_configured",
    }
