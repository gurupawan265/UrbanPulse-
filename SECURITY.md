# UrbanPulse Security & Architecture Guide

This document summarizes the core security mechanisms and concurrency architectures implemented in the UrbanPulse backend. It serves as a reference for the design choices made, particularly for portfolio and interview discussions.

## 1. Authentication & Authorization Model
- **JWT-based Auth:** All authenticated routes require a JSON Web Token passed in the `Authorization: Bearer <token>` header.
- **Role-based Access Control (RBAC):** Users are strictly identified as Owners, Renters, or Both. Specific mutating actions enforce ownership (e.g., only the listing owner can unpublish a listing, only a booking participant can view the booking).
- **Socket.io Handshake Auth:** WebSockets are authenticated at the handshake level. The JWT is extracted from `auth.token` and verified *before* the connection is fully established. This prevents unauthorized connections from draining server resources.
- **Room Isolation:** Socket.io rooms are strictly scoped per booking (`booking:{bookingId}`). The server explicitly verifies that a socket connection belongs to a valid participant (renter or owner) before permitting them to join a room, preventing eavesdropping.

## 2. Webhook Security (Razorpay)
- **Raw Body Parsing:** The `/payments/webhook` route is specifically mounted with `express.raw()` ahead of the global `express.json()` middleware. This is critical to preserve the exact raw byte buffer required for accurate cryptographic signature verification.
- **Timing Attack Resistance:** The HMAC signature received from Razorpay is compared against our locally computed signature using `crypto.timingSafeEqual`. This constant-time comparison prevents attackers from deducing the secret key by analyzing microsecond variations in the server's response time during standard string comparisons.
- **Idempotency Guarantee:** Razorpay (like most webhook providers) will retry webhooks on failure or timeout. We track the unique `event_id` in the `Payment.rawWebhookPayload` JSON. The handler safely drops duplicate events, ensuring side-effects (like state transitions and notifications) are strictly applied only once.

## 3. Defense-in-Depth Rate Limiting
We implement multiple layers of rate limiting using `express-rate-limit` backed by Upstash Redis, preventing abuse and resource exhaustion:
1. **Global Limiter (100 req/min/IP):** A baseline defense applied to all routes to block aggressive scraping or basic DDoS attempts.
2. **Search Limiter (20 req/min/IP):** Applied strictly to `GET /listings/search`. **Why?** Geospatial operations (like `ST_DWithin` and `ST_Distance`) and complex availability JOINs are computationally expensive. A malicious actor could easily exhaust the database CPU by spamming the search endpoint. Tighter limits protect the most expensive read paths.
3. **Login Limiter (5 req/min/IP+Email):** A very strict limiter applied to `POST /auth/login`. It uses a custom key generator combining the IP and the attempted email address to severely slow down credential stuffing and brute-force dictionary attacks.

## 4. SQL Injection Prevention
- **Strict Parameterization:** Because Prisma does not natively support PostGIS Geometry types (required for `ST_Buffer`, `ST_DWithin`, etc.), we rely on raw SQL queries (`$queryRaw` and `$executeRaw`).
- **No String Concatenation:** We **never** use standard string interpolation for variables in SQL. We strictly use Prisma's tagged template literals (e.g., `` Prisma.sql`...` `` or `` prisma.$queryRaw`...${variable}` ``). 
- **Design Rule:** Any developer touching raw SQL in this codebase must adhere to this pattern. ESLint rules (like `eslint-plugin-prisma`) or code review policies should enforce the rejection of dynamic SQL string building.

## 5. Double-Booking Concurrency Guarantee
To ensure two users cannot book the same listing for overlapping dates simultaneously, we employ a two-layer defense-in-depth strategy:

1. **Layer 1: Redis `SET NX` Lock (Fast-Path Optimization)**
   - Before hitting the database, the service attempts to acquire a short-lived Redis lock (`SET lock:listing:{id} NX PX 10000`).
   - If 50 users try to book the exact same listing at the exact same millisecond, Redis immediately rejects 49 of them with a `409 Conflict` without tying up Postgres connection pool threads. This acts as a highly scalable soft-protection.

2. **Layer 2: Postgres `FOR UPDATE` (Hard Correctness Guarantee)**
   - Once inside the Prisma `$transaction`, we execute a `SELECT ... FOR UPDATE` on the specific `Listing` row.
   - **Why a Row Lock?** By locking the specific Listing row, any concurrent transaction attempting to book the *same listing* is forced to wait until this transaction completes. It does not block bookings for *other* listings.
   - While holding this lock, we check the `Booking` table for overlapping dates. This completely closes the race window and guarantees ACID correctness even if the Redis layer fails open.

## 6. General Protections
- **Helmet:** Sets standard HTTP security headers (HSTS, X-Frame-Options, etc.).
- **CORS:** Strictly configured to only accept cross-origin requests from the known `FRONTEND_URL`.
- **Standardized Error Handling:** Global middleware catches all custom `AppError` instances, preventing stack traces from leaking to the client while returning consistent `{ error: { code, message } }` shapes.
