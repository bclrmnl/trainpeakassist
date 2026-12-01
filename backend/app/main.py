import os

import httpx
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from app.auth import (
    AuthenticatedUser,
    get_authenticated_user,
    get_current_user,
)

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_PUBLISHABLE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "")

if not SUPABASE_URL or not SUPABASE_PUBLISHABLE_KEY:
    raise RuntimeError("Supabase URL and publishable key must be configured")

ALLOWED_ORIGINS = [
    "https://trainpeakassist.netlify.app",
]

PROFILE_FIELDS = "id,display_name,created_at,updated_at"

app = FastAPI(
    title="TrainPeakAssist API",
    docs_url=None,
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "PATCH", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
    ],
)


class ProfileUpdate(BaseModel):
    display_name: str = Field(min_length=1, max_length=80)

    @field_validator("display_name")
    @classmethod
    def validate_display_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Display name cannot be blank")
        return value


def profile_request(
    method: str,
    user: AuthenticatedUser,
    *,
    json_body: dict | None = None,
):
    url = f"{SUPABASE_URL}/rest/v1/profiles"

    headers = {
        "apikey": SUPABASE_PUBLISHABLE_KEY,
        "Authorization": f"Bearer {user.access_token}",
        "Accept": "application/json",
    }

    params = {
        "id": f"eq.{user.user_id}",
        "select": PROFILE_FIELDS,
    }

    if method == "PATCH":
        headers["Prefer"] = "return=representation"

    try:
        with httpx.Client(timeout=10.0) as client:
            response = client.request(
                method,
                url,
                params=params,
                headers=headers,
                json=json_body,
            )
    except httpx.RequestError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach the profile database service",
        )

    if response.status_code >= 400:
        # Do not expose upstream response bodies or database details.
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Profile database request failed",
        )

    try:
        return response.json()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Invalid response from profile database service",
        )


@app.get("/healthz")
def health():
    return {"status": "healthy"}


@app.get("/api/v1/status")
def status_endpoint():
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


@app.get("/api/v1/me/profile")
def get_my_profile(
    user: AuthenticatedUser = Depends(get_authenticated_user),
):
    rows = profile_request("GET", user)

    if not isinstance(rows, list) or not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found",
        )

    return rows[0]


@app.patch("/api/v1/me/profile")
def update_my_profile(
    profile: ProfileUpdate,
    user: AuthenticatedUser = Depends(get_authenticated_user),
):
    rows = profile_request(
        "PATCH",
        user,
        json_body={"display_name": profile.display_name},
    )

    if not isinstance(rows, list) or not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found",
        )

    return rows[0]
