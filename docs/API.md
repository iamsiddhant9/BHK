# BHK API Documentation (`/api/v1/`)

All endpoints are served under `/api/v1/`. Interactive OpenAPI documentation is available at `/api/v1/docs/` and the raw OpenAPI schema at `/api/v1/schema/`.

---

## Health & System

### `GET /api/v1/health/`
Checks backend, PostgreSQL/PostGIS, and Redis connectivity.

---

## Authentication (`/api/v1/auth/`)

- **`POST /api/v1/auth/register/`** — Register a `seeker` or `owner` account (`email`, `password`, `full_name`, `role`, optional `phone_number`). Returns `user` + JWT `tokens` (`access`, `refresh`). Public registration of `admin` is rejected.
- **`POST /api/v1/auth/login/`** — Authenticate with `email` and `password`. Returns `user` + JWT `tokens`. Rate-limited (`15/minute`).
- **`POST /api/v1/auth/logout/`** *(Authenticated)* — Blacklists the provided `refresh` token (`205 Reset Content`).
- **`POST /api/v1/auth/token/refresh/`** — Rotates and refreshes JWT `access` / `refresh` tokens.
- **`POST /api/v1/auth/change-password/`** *(Authenticated)* — Verifies `current_password` and sets validated `new_password`.
- **`POST /api/v1/auth/otp/request/`** — Creates a salted SHA-256 hashed OTP challenge (`10m` TTL) for `login`, `phone_verify`, or `password_reset`.
- **`POST /api/v1/auth/otp/verify/`** — Verifies OTP `code` (max 5 attempts) and marks `phone_verified=True` when `purpose=phone_verify`.

---

## Users & Profiles (`/api/v1/users/`)

- **`GET /api/v1/users/me/`** *(Authenticated)* — Returns authenticated user, role, phone status, and `profile`.
- **`PATCH /api/v1/users/me/`** *(Authenticated)* — Updates `phone_number` and/or `profile` (`full_name`, `age`, `occupation`, `organization_name`, `preferred_city`, `preferred_localities`, `monthly_budget_min`, `monthly_budget_max`, `move_in_date`, `bio`). Validates budget range (`min <= max`) and active locality slugs; ignores read-only fields (`is_verified`, `role`).
- **`POST /api/v1/users/me/avatar/`** *(Authenticated, multipart)* — Uploads avatar image (`<= 5 MB`, JPG/PNG/WEBP verified via Pillow).
- **`GET /api/v1/users/admin-check/`** *(Admin RBAC)* — Verifies `IsAdminRole` permission enforcement.

---

## Properties (`/api/v1/properties/`)

- **`GET /api/v1/properties/localities/`** — Lists active localities (Navi Mumbai).
- **`GET /api/v1/properties/amenities/`** — Lists normalized property amenities.
- **`GET /api/v1/properties/`** — Lists active, non-expired listings with search (`q`), `locality`, `bhk_type`, `property_type`, `furnishing_status`, `min_rent`, `max_rent`, `amenities`, `verified_only`, PostGIS spatial filtering (`lat`, `lon`, `radius_km`), `ordering` (`rent_asc`, `rent_desc`, `distance`, `recently_confirmed`, `newest`), and pagination.
- **`POST /api/v1/properties/`** *(Owner/Admin)* — Creates a listing (`is_verified` always starts `False`; PostGIS `location` defaults to locality center if coordinates are omitted).
- **`GET /api/v1/properties/mine/`** *(Owner/Admin)* — Lists the owner's properties across all statuses (`active`, `paused`, `rented`, `expired`).
- **`GET/PATCH/DELETE /api/v1/properties/<id>/`** — Retrieves active property (or owner's own), masking exact address/coordinates when `show_exact_location=False` for non-owners. Owners/Admins can update or soft-remove.
- **`POST /api/v1/properties/<id>/images/`** *(Owner/Admin, multipart)* — Uploads validated JPG/PNG/WEBP photo (`<= 5 MB`).
- **`DELETE /api/v1/properties/<id>/images/<image_id>/`** *(Owner/Admin)* — Deletes a property photo.
- **`POST/DELETE /api/v1/properties/<id>/save/`** & **`GET /api/v1/properties/saved/`** *(Authenticated)* — Bookmarks, unbookmarks, and lists saved active properties.

---

## Flatmates, Compatibility & Matches (`/api/v1/flatmates/`, `/api/v1/matches/`)

- **`GET/PUT/PATCH /api/v1/users/me/lifestyle/`** *(Authenticated)* — Reads or updates the user's 14 lifestyle preference dimensions.
- **`GET /api/v1/flatmates/discover/`** *(Seeker)* — Returns privacy-safe compatible seekers (no email/phone) sorted deterministically by compatibility score (`score`, `why_you_match`, `potential_differences`), excluding blocked, already-acted, and matched users. Supports `locality`, `occupation`, `max_budget`, and `min_score`.
- **`GET /api/v1/flatmates/<user_id>/`** *(Seeker)* — Detailed privacy-safe seeker profile with compatibility breakdown.
- **`POST /api/v1/flatmates/<user_id>/interest/`** *(Seeker)* — Records `like` or `pass`; automatically creates an active `FlatmateMatch` on mutual `like`.
- **`GET /api/v1/flatmates/requests/`** *(Seeker)* — Lists pending incoming and outgoing flatmate interest requests.
- **`POST /api/v1/flatmates/requests/<interest_id>/respond/`** *(Seeker)* — Accepts or rejects an incoming request; `accept` creates a `FlatmateMatch`.
- **`GET /api/v1/matches/`** *(Seeker)* — Lists active mutual matches with peer profiles and compatibility scores.
- **`POST /api/v1/matches/<match_id>/unmatch/`** *(Seeker)* — Deactivates a match.
- **`GET /api/v1/flatmates/weights/`** *(Admin)* — Lists configurable compatibility dimension weights.

---

## Groups, Enquiries & Real-Time Messaging (`/api/v1/groups/`, `/api/v1/messages/`)

- **`GET/POST /api/v1/groups/`** *(Seeker)* — Lists joined/invited/open groups or creates a new shared-flat group (auto-creating a group `Conversation`).
- **`GET/PATCH /api/v1/groups/<id>/`** *(Seeker, privacy-enforced)* — Retrieves group details (non-members get `403` on private groups) or updates settings (group admin only).
- **`POST /api/v1/groups/<id>/invite/`**, **`/join/`**, **`/respond/`**, **`/leave/`** — Handles member invitations, join requests, admin approvals, and departures with automatic combined budget updates.
- **`GET/POST /api/v1/groups/<id>/shortlist/`** & **`GET /api/v1/groups/<id>/recommended-properties/`** *(Active member)* — Shortlists active properties and searches flats matching the group's BHK, localities, and combined budget.
- **`POST /api/v1/properties/<id>/enquiries/`**, **`GET /api/v1/properties/enquiries/`**, **`PATCH /api/v1/properties/enquiries/<enquiry_id>/`** — Sends owner enquiries (opening a `property_enquiry` conversation) and lets owners update visit status.
- **`GET/POST /api/v1/messages/conversations/`** *(Authenticated)* — Lists conversations with unread counts or opens a `direct_match` conversation (requires active `FlatmateMatch` and no block).
- **`GET/POST /api/v1/messages/conversations/<id>/messages/`** & **`POST .../read/`** — Reads message history, sends persisted messages (broadcast via Channels), and marks messages read.
- **`GET /api/v1/messages/blocks/`** & **`POST/DELETE /api/v1/messages/block/<user_id>/`** — Manages user blocking.
- **WebSocket `ws/chats/<conversation_id>/?token=<access_jwt>`** — Real-time message delivery and read receipts authenticated via JWT middleware.

---

## AI Flat Hunter (`/api/v1/ai/`)

- **`POST /api/v1/ai/flat-hunter/`** *(Throttled: `20/minute`)* — Extracts structured criteria via Gemini (`GEMINI_API_KEY`, falling back deterministically if unset/invalid), validates via Pydantic (`ExtractedRequirements`), searches active non-expired PostgreSQL/PostGIS properties via parameterized ORM queries, ranks deterministically, and returns grounded `recommendation_reason` strings or a clear `empty_state_message`.
- **`GET /api/v1/ai/search-history/`** *(Authenticated)* — Lists the user's recent AI Flat Hunter queries and extracted criteria.

---

## Rental Cost Calculator, Freshness, Moderation & Notifications

- **`GET/POST /api/v1/properties/<id>/cost-breakdown/`** — Calculates complete monthly & upfront move-in rental breakdown (`split_count`, `wifi_monthly`, `electricity_monthly`, `moving_cost`, `other_onetime_charges` overrides supported).
- **`POST /api/v1/properties/<id>/reconfirm/`** *(Owner/Admin)* — Refreshes `last_confirmed_at`, extends `expires_at` by 30 days, and reactivates `expired` listings.
- **`POST /api/v1/moderation/verifications/request/`** & **`GET /api/v1/moderation/verifications/mine/`** *(Owner/Admin)* — Submits formal verification evidence for a listing.
- **`POST /api/v1/moderation/reports/`** *(Authenticated)* — Reports a property, user, or message.
- **`GET /api/v1/moderation/admin/verifications/`**, **`POST .../review/`**, **`GET /api/v1/moderation/admin/reports/`**, **`POST .../resolve/`**, **`POST .../properties/<id>/remove/`**, **`GET .../activity/`** *(Admin only)* — Platform moderation & verification review endpoints.
- **`GET /api/v1/notifications/`**, **`POST /api/v1/notifications/<id>/read/`**, **`POST /api/v1/notifications/read-all/`**, **`POST /api/v1/notifications/devices/`** *(Authenticated)* — In-app notifications and FCM device token registration.
