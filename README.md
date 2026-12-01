# TourMate

TourMate is a Next.js 16 application for the tourist-safety scenario described in the interview preparation notes: location monitoring, geo-fence checks, SOS alerts, incident response, responsive UI and secure role-based APIs.

It is a working **local demo**. It uses browser geolocation, Next.js Route Handlers, signed HTTP-only sessions and a serialized JSON file store. For production, replace the JSON store with a transactional database and add real notification/offline infrastructure.

---

## What is implemented

### Tourist console

- **Location monitoring** with `navigator.geolocation.watchPosition`
- Battery-aware updates: the client suppresses small movements and updates at most every 10 seconds unless forced
- **Geo-fence evaluation** using the haversine formula and GPS accuracy/confidence checks
- **Automatic alerts** when entering danger/restricted zones
- **SOS flow** with a confirmation dialog and a short delay to prevent accidental activation
- **Cancellation window** for false alarms
- Near-real-time incident polling every 5 seconds
- **Simulation presets** so geo-fencing and SOS can be tested without travelling
- Schematic responsive map with zone boundaries, latest position, accuracy circle and incident markers

### Responder console

- Live incident queue with filters: Active / All / Critical
- Summary cards for active, critical, handled and resolved-today incidents
- Incident detail with map, location, severity, assignment and alert count
- Status workflow: `New → Acknowledged → In Progress → Resolved → Closed`
- Assignment, response notes and audit activity feed
- Polling every 4 seconds

### Backend and security

- REST-style Route Handlers under `src/app/api`
- Signed, HTTP-only session cookie with HMAC-SHA256
- `scrypt` password hashing with per-user salt
- Role-based authorization: tourists cannot view others' incidents; responders manage incidents
- Input validation and coordinate/range checks
- In-memory rate limiting for login, location and incident endpoints
- Duplicate incident prevention: repeated SOS/geo-fence events update the active incident instead of creating a new case
- Security headers in `next.config.ts`
- HTTPS-only secure cookies in production

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 App Router |
| Language | TypeScript |
| UI | React 19 + hand-written CSS |
| APIs | Next.js Route Handlers |
| Storage | Local JSON file with serialized read-modify-write |
| Auth | HMAC-signed HTTP-only cookie |
| Location | Browser Geolocation API |
| Geo-fencing | Haversine distance + accuracy-aware confidence |

---

## Run locally

Requires Node.js 20.9 or newer.

```bash
npm install
```

Create a local environment file:

```bash
# macOS/Linux
cp .env.example .env.local

# Windows PowerShell
copy .env.example .env.local
```

Set `SESSION_SECRET` to a long random value. Generate one with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Start the development server:

```bash
npm run dev
```

Open <http://localhost:3000>.

Other scripts:

```bash
npm run typecheck
npm run build
npm run start
```

> In production, `secure: true` cookies require HTTPS. Use a reverse proxy or platform TLS termination. Browsers also generally require a secure context for geolocation.

---

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Tourist | `tourist@tourmate.demo` | `demo1234` |
| Responder | `responder@tourmate.demo` | `demo1234` |

Sign-in buttons on the login screen fill these automatically.

---

## Suggested walkthrough

1. Sign in as **Aarav Sharma (tourist)**.
2. Click **Start tracking**, or use the simulation preset **Restricted zone** to push a high-confidence location into the danger geo-fence.
3. An automatic geo-fence incident should appear in the status card and alert list.
4. Press **SOS**, confirm, and watch the responder console update.
5. Sign out, sign in as **Control Room (responder)**, select the incident, assign it, acknowledge it, add a note and resolve it.
6. Check the activity log to see the event trail.

To reset demo data, stop the server and delete `data/store.json`. It will be seeded again on the next request.

---

## API endpoints

| Method | Endpoint | Purpose | Access |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Sign in and receive HTTP-only session cookie | Public |
| `POST` | `/api/auth/logout` | Clear session | Authenticated |
| `GET` | `/api/auth/session` | Read current session | Authenticated |
| `GET` | `/api/geofences` | List configured geo-fences | Authenticated |
| `GET` | `/api/location` | Latest known location and zone status | Tourist |
| `POST` | `/api/location` | Submit a location update; evaluate geo-fences | Tourist |
| `GET` | `/api/incidents` | List incidents (scoped by role) | Authenticated |
| `POST` | `/api/incidents` | Create/merge an SOS or geo-fence incident | Tourist |
| `GET` | `/api/incidents/[id]` | Read one incident | Owner or responder |
| `PATCH` | `/api/incidents/[id]` | Update status, assignment or notes | Responder |
| `POST` | `/api/incidents/[id]/cancel` | Cancel a fresh false alarm | Tourist |
| `GET` | `/api/events` | Read audit events | Responder |

---

## Project structure

```text
src/
  app/
    api/                 # Route Handlers
    dashboard/           # Role-based dashboard page
    globals.css          # Responsive design system
    layout.tsx
    page.tsx             # Session check + login
  components/            # UI components, map, SOS dialog, toasts
  hooks/                 # Toast hook
  lib/                   # Auth, geo math, store, validation, types
data/
  store.json             # Generated at runtime (gitignored)
```

---

## How it maps to the interview answers

| Interview topic | Implementation |
| --- | --- |
| Real-time monitoring | Periodic `watchPosition`, timestamped updates, polling |
| Network/server loss handling | Client error status, retry on next update, last known location retained |
| Duplicate updates | Movement threshold, active-incident merging |
| Delayed/stale data | Captured timestamp on every location record |
| SOS flow | Confirm → latest location → API → validation → incident → alert → responder |
| Accidental SOS prevention | Confirmation dialog, short countdown, cancel window |
| Alert reliability | Validation, logging, duplicate merge, acknowledgement, status flow |
| Alert vs incident | Alert records are notifications attached to an incident case |
| Responsive/intuitive UI | Mobile-first CSS, large SOS button, clear status indicators |
| REST/JSON APIs | Route Handlers with typed request validation |
| Database | Users, locations, incidents, alerts and events in the local store |
| Auth/security | HMAC session, scrypt hashes, RBAC, HTTPS cookies, rate limits |
| Testing without travel | Simulation presets for safe/boundary/danger/outside coordinates |
| Scalability limitation | JSON store and in-memory rate limits are intentionally simple |

---

## Known limitations

These should be stated honestly in an interview:

- **Near-real-time, not zero latency.** Updates depend on GPS, browser throttling, network conditions and polling intervals.
- **No offline SOS delivery.** The app keeps the last known location but cannot transmit without connectivity.
- **JSON file store.** Suitable for a local demo, not concurrent production traffic or multi-instance deployment.
- **In-memory rate limiting.** Resets on restart and is not shared across servers.
- **Schematic map.** The map is not for navigation and does not use an external map provider.
- **No official emergency-service integration.** Responders here are demo users in the control-room console.
- **Client location can be spoofed.** Validation and authentication reduce misuse, but high-security deployments need additional verification.

---

## Production next steps

1. Replace `data/store.json` with PostgreSQL + PostGIS or another transactional geo-capable database.
2. Add WebSocket or SSE push instead of polling.
3. Persist rate limits in Redis.
4. Add real SMS/push/email notification providers with delivery receipts.
5. Add offline queueing and last-known-location caching on the device.
6. Add automated unit, integration and end-to-end tests.
7. Add consent screens, retention policies and privacy controls for location history.
8. Deploy behind HTTPS with a managed secret for `SESSION_SECRET`.

---

## Note on `AGENTS.md`

`AGENTS.md` is generated/maintained by Next.js 16 `next dev` for version-matched agent instructions. Keep it in the repository so future agents read the bundled Next.js 16 docs before changing code.
