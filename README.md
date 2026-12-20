# BLANKET RUN – Every Blanket Counts, Every Delivery Matters.

A production-quality, real-time donation and volunteer coordination platform built to eliminate double-booked pickups, synchronize inventory automatically, and dynamically reroute supplies as shelter requirements change.

## Tech Stack

- **Frontend:** React 18, Vite, Tailwind CSS, Framer Motion, Lucide React, Recharts, Leaflet + OpenStreetMap
- **Backend:** Node.js, Express.js, JWT (HS256) + `scrypt` password hashing, Server-Sent Events (SSE) real-time push
- **Database:**
  - **Zero-config local mode (default):** Built-in ACID SQLite (`node:sqlite`, WAL mode, `BEGIN IMMEDIATE` atomic transactions) — works immediately on Node 24 with zero external setup!
  - **Supabase / PostgreSQL production mode:** Full schema, foreign keys, indexes, RLS policies, Realtime publication, and `claim_pickup_task` (`SELECT ... FOR UPDATE`) RPC included in [`supabase/schema.sql`](supabase/schema.sql) and [`supabase/seed.sql`](supabase/seed.sql).

## Normalized Database Tables (10)

1. `users`
2. `collection_points`
3. `donations`
4. `inventory`
5. `shelters`
6. `shelter_requirements`
7. `pickup_tasks`
8. `deliveries`
9. `notifications`
10. `transaction_history`

## Quick Start

```bash
# 1. Install dependencies (if not already installed)
npm run install:all

# 2. Run automated verification (double-booking lock, release, inventory sync, over-delivery guard)
npm run test:scenarios

# 3. Start API (http://localhost:4000) & Web App (http://localhost:5173)
npm run dev
```

Or build for production and serve from Express:

```bash
npm run build
npm start
```

## Sample Demo Accounts

All seeded records are clearly labeled as **Sample Demo Data**:
- 5 collection points
- 8 shelters (Critical / Medium / Normal priority)
- 15 volunteers (+ 1 Admin + 3 Shelter Managers)
- 30 donation bundles with active and completed deliveries

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| **Admin** | Aarav Mehta | `admin@blanketrun.org` | `Admin@123` |
| **Volunteer #1** | Maya Sharma | `maya@blanketrun.org` | `Volunteer@123` |
| **Volunteer #2** | Rohan Nair | `rohan@blanketrun.org` | `Volunteer@123` |
| **Shelter Manager** | Rev. Thomas Joseph | `shelter@blanketrun.org` | `Shelter@123` |

## Testing Double-Booking Prevention

1. **Interactive UI Lab:** Sign in and open **Smart Lock Lab** in the sidebar to fire two simultaneous claims (`Maya` vs `Rohan`) on any available bundle and inspect HTTP `200 WON_CLAIM` vs `409 BLOCKED_CONFLICT` with latency and audit records.
2. **Two Browser Tabs:** Sign in as `maya@blanketrun.org` in one window and `rohan@blanketrun.org` in an incognito window. Attempt to claim the exact same bundle simultaneously.
3. **Automated Test Suite:** Run `npm run test:scenarios`.

## Connecting Supabase / PostgreSQL

1. Create a new Supabase project.
2. Execute `supabase/schema.sql` and `supabase/seed.sql` in the SQL Editor.
3. Copy `.env.example` to `.env` and populate `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL`.
