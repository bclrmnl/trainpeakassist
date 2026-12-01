import os
from dataclasses import dataclass
from functools import lru_cache
from uuid import UUID

import jwt
from jwt import PyJWKClient
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer


SUPABASE_JWT_ISSUER = os.getenv("SUPABASE_JWT_ISSUER", "").rstrip("/")

if not SUPABASE_JWT_ISSUER:
    raise RuntimeError("SUPABASE_JWT_ISSUER is not configured")

JWKS_URL = f"{SUPABASE_JWT_ISSUER}/.well-known/jwks.json"

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthenticatedUser:
    user_id: str
    access_token: str


@lru_cache(maxsize=1)
def get_jwks_client():
    return PyJWKClient(
        JWKS_URL,
        cache_keys=True,
        lifespan=300,
        timeout=10,
    )


def get_authenticated_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthenticatedUser:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials

    try:
        signing_key = get_jwks_client().get_signing_key_from_jwt(token)

        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256"],
            audience="authenticated",
            issuer=SUPABASE_JWT_ISSUER,
            options={
                "require": ["exp", "iat", "sub", "iss", "aud"],
            },
        )

        user_id = str(UUID(payload["sub"]))

        return AuthenticatedUser(
            user_id=user_id,
            access_token=token,
        )

    except (jwt.PyJWTError, ValueError, KeyError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user(
    user: AuthenticatedUser = Depends(get_authenticated_user),
) -> str:
    return user.user_id
