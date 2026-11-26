# TrainPeakAssist

Fitness analytics platform.

## Architecture

- Frontend: React, Vite, TypeScript
- Frontend hosting: Netlify
- Backend: FastAPI
- Backend runtime: Docker Compose on Ubuntu VPS
- Database and authentication: Supabase Cloud
- Private administration: Tailscale

## Frontend

Netlify build configuration is in netlify.toml.

Build command:
npm run build

Publish directory:
frontend/dist

## Backend

Run on the VPS:

sudo docker compose up -d --build

Local health check:

curl http://127.0.0.1:8000/healthz

## Security

- Do not commit .env.
- Do not expose Docker TCP API.
- API is bound to localhost only.
- No Garmin credentials or API assumptions are included.
- Authentication and RLS must be implemented before athlete data is accepted.
