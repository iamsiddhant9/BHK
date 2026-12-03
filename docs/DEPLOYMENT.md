# BHK — Production Deployment Guide

## 1. Required Services & Runtime
- **Python 3.12+** running Django + Daphne (ASGI) for HTTP & WebSockets
- **PostgreSQL 16+** with **PostGIS 3.x** extension enabled (`CREATE EXTENSION postgis;`)
- **Redis 7+** for Django Channels layer, Celery broker, and result backend
- **Celery Worker + Celery Beat** for scheduled listing expiry (`expire_stale_listings`), reminders, and FCM push dispatch
- **Object Storage (S3 / Cloudflare R2 / MinIO)** when `USE_S3_STORAGE=True`
- **External Keys:** `GEMINI_API_KEY` (AI Flat Hunter), `FCM_CREDENTIALS_JSON_PATH` (Firebase push notifications), `GOOGLE_MAPS_API_KEY` (optional maps integration)

---

## 2. Production Environment Variables

Configure these securely in your host/secret manager (never commit `.env`):

```env
DJANGO_DEBUG=False
DJANGO_SECRET_KEY=<generate-at-least-50-char-cryptographic-secret>
DJANGO_ALLOWED_HOSTS=api.bhk.example.com
DJANGO_SECURE_SSL_REDIRECT=True

DB_NAME=bhk_prod
DB_USER=bhk_app
DB_PASSWORD=<strong-db-password>
DB_HOST=<postgres-host>
DB_PORT=5432

REDIS_URL=redis://:<password>@<redis-host>:6379/0
CELERY_BROKER_URL=redis://:<password>@<redis-host>:6379/1
CELERY_RESULT_BACKEND=redis://:<password>@<redis-host>:6379/2

CORS_ALLOWED_ORIGINS=https://bhk.example.com

USE_S3_STORAGE=True
AWS_ACCESS_KEY_ID=<key>
AWS_SECRET_ACCESS_KEY=<secret>
AWS_STORAGE_BUCKET_NAME=bhk-media-prod
AWS_S3_REGION_NAME=ap-south-1

GEMINI_API_KEY=<gemini-api-key>
GEMINI_MODEL=gemini-2.5-flash
FCM_CREDENTIALS_JSON_PATH=/etc/bhk/firebase-service-account.json
```

---

## 3. Backend Startup Commands

1. **Apply migrations & seed reference localities/amenities/weights:**
   ```bash
   cd backend
   .venv/bin/python manage.py migrate --noinput
   .venv/bin/python manage.py seed_reference_data
   .venv/bin/python manage.py collectstatic --noinput
   .venv/bin/python manage.py check --deploy
   ```
2. **Run ASGI server (HTTP + WebSockets):**
   ```bash
   .venv/bin/daphne -b 0.0.0.0 -p 8000 config.asgi:application
   ```
3. **Run Celery worker & beat scheduler:**
   ```bash
   .venv/bin/celery -A config worker -l info
   .venv/bin/celery -A config beat -l info
   ```
4. **Reverse Proxy (Nginx):**
   - Terminate TLS (HTTPS/WSS) at Nginx or load balancer.
   - Proxy `/api/` and `/ws/` to `http://127.0.0.1:8000` with `Upgrade` and `Connection: upgrade` headers for WebSockets.

---

## 4. One-Click Cloud Deployment (Render + Vercel)

### Backend on Render (`render.yaml`)
1. Push this repository to GitHub.
2. In the [Render Dashboard](https://dashboard.render.com/), choose **New + → Blueprint** and select your repository ([render.yaml](file:///Users/siddhantsonarkar/bhk/render.yaml) provisions `bhk-api` with Docker/PostGIS + `bhk-db` PostgreSQL).
3. In Render's `bhk-api` Environment tab, set:
   - `GEMINI_API_KEY` (AI Flat Hunter)
   - `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL` (optional Gmail OTP)
   - `USE_S3_STORAGE=True` + S3/R2 keys for persistent media across deploys.

### Web App on Vercel (`web/`)
1. Import the same GitHub repository in [Vercel](https://vercel.com/new).
2. Set **Root Directory** to `web` (`web/vercel.json` handles SPA routing).
3. Add Environment Variable:
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`
4. Deploy!

---

## 5. Web PWA Build & Manual Deployment (`web/`)

```bash
cd web
VITE_API_BASE_URL=https://api.bhk.example.com/api/v1 npm run build
```
Serve `web/dist/` over CDN or Nginx with SPA fallback (`try_files $uri /index.html;`) and HTTPS so `/sw.js` and `manifest.webmanifest` install cleanly as a PWA.

---

## 5. Mobile Android Build (`mobile/`)

Set `EXPO_PUBLIC_API_BASE_URL=https://api.bhk.example.com/api/v1` in EAS secrets/env and build with Expo Application Services:
```bash
cd mobile
npx eas build --platform android
```

---

## 6. Pre-Launch Security Checklist
- [ ] `DJANGO_DEBUG=False` and strong `DJANGO_SECRET_KEY` configured
- [ ] `manage.py check --deploy` passes with zero critical warnings
- [ ] HTTPS / WSS enforced (`SECURE_SSL_REDIRECT=True`, HSTS active)
- [ ] `CORS_ALLOWED_ORIGINS` restricted to production web domain
- [ ] Object storage bucket blocks public write access; uploads validated server-side
- [ ] Celery Beat running `expire_stale_listings` daily
