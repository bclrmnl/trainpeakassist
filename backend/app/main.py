
from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth import get_current_user

ALLOWED_ORIGINS = [
    "https://trainpeakassist.netlify.app",
]

app = FastAPI(
    title="TrainPeakAssist API",
    docs_url=None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
    ],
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


@app.get("/api/v1/me")
def current_user(user_id: str = Depends(get_current_user)):
    return {
        "authenticated": True,
        "user_id": user_id,
    }
