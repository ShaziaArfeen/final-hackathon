# Sahulat Platform Architecture

## System Overview (Frontend, REST API, Socket.IO, Database, Storage)

```mermaid
flowchart LR
    subgraph Client["Frontend (React + Vite + Tailwind)"]
        UI["Customer / Provider / Admin Dashboards"]
        Track["Public QR Tracking (/track/:trackingNumber)"]
        SClient["Socket.IO Client + Polling Fallback"]
    end

    subgraph Backend["Node.js + Express Backend"]
        AuthMW["JWT & RBAC Middleware + Ownership Checks"]
        Routes["REST APIs (/auth, /services, /providers, /bookings, /payments, /notifications, /reviews, /admin)"]
        Multer["Multer Memory Upload"]
        SocketSrv["Socket.IO Server (JWT Auth + User/Booking Rooms)"]
    end

    subgraph Data["Persistence & External Storage"]
        Mongo["MongoDB + Mongoose (Users, Services, Providers, Bookings, Payments, Notifications, Reviews, Counters)"]
        Cloud["Cloudinary CDN (with Inline Data-URL Fallback)"]
    end

    UI -->|"HTTPS + Bearer JWT + Idempotency-Key"| AuthMW
    Track -->|"Public GET /bookings/track/:code"| Routes
    AuthMW --> Routes
    Routes --> Mongo
    Routes -->|"Upload Docs"| Multer --> Cloud
    Routes -->|"Persist Notification + Emit Event"| SocketSrv
    SocketSrv <-->|"WebSocket / Polling (JWT)"| SClient
```

## Booking Lifecycle & Real-Time Flow

```mermaid
sequenceDiagram
    participant C as Customer
    participant API as Express API
    participant DB as MongoDB
    participant IO as Socket.IO
    participant P as Verified Provider

    C->>API: POST /api/bookings (service, slot, area)
    API->>DB: Check slot conflict + Counter SH-2026-0001
    API->>DB: Save Booking + immutable statusHistory[0] + Notifications
    API->>IO: Emit booking:new_job to Provider room
    IO-->>P: Real-time Job Alert Toast + Badge Increment
    P->>API: PATCH /api/bookings/:id/status (Accepted -> On the way -> In Progress -> Completed)
    API->>DB: Validate state machine & ownership, append statusHistory
    API->>IO: Emit booking:status_changed + notification:new
    IO-->>C: Live status update without page reload
    C->>API: POST /api/payments/pay (Idempotency-Key)
    API->>DB: Atomic wallet debit + unique (customer, idempotencyKey) Payment
    API-->>C: Receipt + QR Code (/track/SH-2026-0001)
```
