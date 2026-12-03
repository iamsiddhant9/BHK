# BHK — Development Tracker

Last Updated: 2026-12-03

## Current Status
- **Completed:** Milestones 0–8 (All planned milestones complete)

---

## Completed Tasks
- **Milestone 0 — Project Inspection & Architecture:** Completed.
- **Milestone 1 — Foundation:** Completed.
- **Milestone 2 — Authentication and Profiles:** Completed.
- **Milestone 3 — Property Management:** Completed.
- **Milestone 4 — Flatmate Discovery:** Completed.
- **Milestone 5 — Group Formation and Messaging:** Completed.
- **Milestone 6 — AI Flat Hunter:** Completed.
- **Milestone 7 — Rental Calculator, Listing Freshness & Verification:** Completed.
- **Milestone 8 — Testing and Deployment**
  - Hardened production settings (`DJANGO_SECRET_KEY` guard when `DEBUG=False`, HSTS, SSL redirect, `HttpOnly` cookies, `JSONRenderer`-only in production, upload size limits).
  - Optimized `FlatGroupSerializer` and `ConversationSummarySerializer` to use prefetched caches without N+1 SQL queries.
  - Added backend security/integration tests (`apps/core/test_security_and_integration.py`) and Web API unit tests (`aiAndModeration.test.ts`).
  - Verified `manage.py check --deploy` with `DJANGO_DEBUG=False`.
  - Authored [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and finalized documentation.

---

## Known Issues & Notes
- `GEMINI_API_KEY`, `FCM_CREDENTIALS_JSON_PATH`, and `GOOGLE_MAPS_API_KEY` are configured via `.env` and intentionally omitted from version control.
- `OTPRequestView` logs OTP challenges internally until an SMS/Email gateway provider is connected.
