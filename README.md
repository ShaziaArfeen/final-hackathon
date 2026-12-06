# Sahulat Platform — MERN + Socket.IO (MWAD-F)

**Sahulat** (*one app for everyday services*) is a full-stack Pakistani services marketplace built with **MongoDB, Express, React (Vite + Tailwind CSS), Node.js, and Socket.IO**. Households book home, health, bills, and education services; providers verify credentials, manage availability, and update jobs in real time; and admins monitor analytics, approve providers, and export reports.

---

## Core & Stretch Features Implemented

### Core Requirements
1. **Auth & Server-Side RBAC**:
   - JWT authentication + `bcryptjs` password hashing.
   - Roles: `Customer`, `Provider`, `Admin`.
   - **Admin sign-up protected by invite code** (`ADMIN_INVITE_CODE`, returns `403` if invalid).
   - Express `protect`, `authorize(...)`, and per-resource **ownership checks** on bookings, receipts, notifications, reviews, and provider profiles.
2. **Provider Management & Verification**:
   - Multipart document upload (`Multer` memory storage + `Cloudinary` CDN with safe inline data-URL fallback).
   - Admin verification queue (`pending` / `verified` / `rejected` with review notes) and **Verified** badges displayed to customers.
3. **Booking Lifecycle & Immutable History**:
   - Atomic sequential tracking numbers starting at **`SH-2026-0001`**.
   - Validated state machine: `Requested` → `Accepted` → `On the way` → `In Progress` → `Completed` (or `Cancelled`).
   - Full `statusHistory` audit trail enforced append-only / immutable at the Mongoose schema & query-middleware level.
4. **Real-Time Updates with Socket.IO + MongoDB Notifications**:
   - JWT-authenticated Socket.IO handshake (`socket.handshake.auth.token`) with user, role, and ownership-checked booking rooms.
   - Live customer status changes, provider new-job alerts, MongoDB-persisted notifications, unread count badge, and mark-as-read / mark-all-read.
   - Automatic polling fallback when deployed in serverless environments without persistent WebSockets.
5. **Simulated Sahulat Wallet with Idempotency**:
   - Atomic conditional balance deduction (`$gte` + `$inc`) and unique `(customer, idempotencyKey)` + `(booking, status='Paid')` indexes prevent double charges on retries.
   - Printable per-booking Receipt page with transaction metadata.
6. **Admin Dashboard**:
   - Aggregated analytics by status, category, Karachi area, simulated revenue, and synthetic fraud flags.
   - Search & multi-criteria filtering + provider verification queue.

### Stretch Goals Implemented
- **QR Code on Receipts → Public Tracking Page**: Every receipt renders a scannable QR code opening `/track/:trackingNumber` with privacy-safe limited info.
- **Reviews & Rating Aggregation**: Customers rate `Completed` bookings (1–5★); MongoDB aggregation updates provider `ratingAvg` and `reviewCount`.
- **CSV & PDF Report Export**: Admin console exports filtered booking/revenue reports as `.csv` and `.pdf` (`jsPDF` + `autoTable`).
- **Provider Availability Calendar with Slot Conflicts Prevented**: Providers manage date/time slots; double-booking the same provider + date + slot is blocked with `409 Conflict`.

---

## Seeded Demo Accounts (Synthetic Data)

Database seeding uses the synthetic **Sahulat Data Pack** (`data/`) and creates ready-to-test accounts for all roles:

| Role | Email | Password | Notes |
|---|---|---|---|
| **Customer** | `customer@sahulat.pk` | `Password123!` | PKR 25,000 starter wallet balance |
| **Verified Provider** | `provider@sahulat.pk` | `Password123!` | Verified AC Repair (`S001`) with slots |
| **Pending Provider** | `pending@sahulat.pk` | `Password123!` | Pending Admin verification demo |
| **Admin** | `admin@sahulat.pk` | `Password123!` | Full marketplace console access |

> Admin registration invite code (default): `SAHULAT-ADMIN-2026` (override via `ADMIN_INVITE_CODE` env var).

---

## Project Structure

```text
sahulat-final-hackathon/
├── api/index.js                # Vercel serverless entrypoint wrapping Express app
├── client/                     # React + Vite + Tailwind CSS + Socket.IO Client
├── server/                     # Express REST API, Mongoose Models, Socket.IO, Seeder & Tests
├── data/                       # Synthetic Sahulat Data Pack (clean CSV/JSON/MD)
├── docs/architecture.md        # System & sequence diagrams (Mermaid)
├── postman/                    # Postman Collection v2.1
├── vercel.json                 # Fullstack Vercel build & API rewrites
└── .env.example                # Environment variable template
```

---

## Running Locally

1. **Install dependencies**:
   ```bash
   npm run install:all
   ```
2. **Configure environment** (optional for local dev — if `MONGODB_URI` is omitted locally, `mongodb-memory-server` spins up automatically):
   ```bash
   cp .env.example server/.env
   ```
3. **Run Backend + Frontend together**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API + Socket.IO: `http://localhost:5000`
4. **Run Automated Integration Tests**:
   ```bash
   npm test
   ```

---

## Architecture & API Docs

- Architecture diagrams: [docs/architecture.md](docs/architecture.md)
- Postman collection: [postman/Sahulat_Platform.postman_collection.json](postman/Sahulat_Platform.postman_collection.json)

---

## AI Tools Declaration

Per FemHack 2026 rules, AI coding assistance (Google Antigravity / Gemini) was used to scaffold boilerplate, structure tests, and accelerate UI implementation. All synthetic records originate from the official FemHack 2026 Sahulat Data Pack.
