# BHK — Flat & Flatmate Discovery Platform

> **Bedroom, Hall, Kitchen.**
> **Baaye Haath Ka Khel.**
> *Finding flats and flatmates, ab baaye haath ka khel.*

BHK helps students and working professionals in Navi Mumbai (Nerul, Seawoods, Kharghar, CBD Belapur, Vashi, Sanpada, Juinagar) find verified flats, discover compatible flatmates via deterministic weighted scoring, and form shared-housing groups.

---

## Repository Structure

```text
bhk/
├── backend/     # Django + DRF + GeoDjango (PostGIS) + Channels + Celery
├── web/         # React + TypeScript + Vite + PWA
├── mobile/      # React Native + Expo + TypeScript + Expo Router
├── shared/      # Shared domain constants, Stitch design tokens, API contracts
├── docs/        # Architecture & API documentation
├── DEVELOPMENT.md
└── README.md
```

---

## Prerequisites

- **Python** 3.11+ (`uv` recommended)
- **PostgreSQL** 18+ with **PostGIS**
- **Redis** 7+
- **Node.js** 20+ & **npm**
- **Homebrew GDAL / GEOS** (on macOS for GeoDjango)

---

## Local Setup

### 1. Environment Configuration
```bash
cp .env.example .env
# Update GEMINI_API_KEY and DB settings in .env as needed
```

### 2. PostgreSQL + PostGIS Database
Ensure PostgreSQL and Redis are running, then create the database and enable PostGIS:
```bash
createdb bhk_db
psql -d bhk_db -c "CREATE EXTENSION IF NOT EXISTS postgis;"
```

### 3. Backend (`backend/`)
```bash
cd backend
uv venv .venv --python 3.12
source .venv/bin/activate
uv pip install -r requirements.txt
python manage.py migrate
python manage.py seed_reference_data
python manage.py runserver
```

Run tests:
```bash
cd backend
pytest
```

Run Celery worker (optional in Milestone 1, required for async notifications/expiry):
```bash
cd backend
celery -A config worker -l info
```

### 4. Web App (`web/`)
```bash
cd web
cp .env.example .env
npm install
npm run dev
```

### 5. Mobile App (`mobile/`)
```bash
cd mobile
cp .env.example .env
npm install
npx expo start
```

---

## API & Deployment Documentation

Once the backend is running:
- OpenAPI Schema: `http://localhost:8000/api/v1/schema/`
- Swagger UI: `http://localhost:8000/api/v1/docs/`
- Markdown API Reference: [docs/API.md](docs/API.md)
- Production Deployment Guide: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- Development Tracker: [DEVELOPMENT.md](DEVELOPMENT.md)
