#!/usr/bin/env bash
set -euo pipefail

# Attempt to enable PostGIS extension if DATABASE_URL is provided
python - <<'PY' || true
import os
import psycopg

db_url = (os.getenv("DATABASE_URL") or "").strip()
if db_url:
    try:
        with psycopg.connect(db_url, autocommit=True) as conn:
            with conn.cursor() as cur:
                cur.execute("CREATE EXTENSION IF NOT EXISTS postgis;")
                print("PostGIS extension ensured.")
    except Exception as exc:
        print(f"PostGIS extension setup skipped/deferred: {exc}")
PY

python manage.py migrate --noinput
python manage.py seed_reference_data

if [ "${RUN_DEMO_SEED:-False}" = "True" ]; then
  python manage.py seed_demo_data
fi

exec daphne -b 0.0.0.0 -p "${PORT:-8000}" config.asgi:application
