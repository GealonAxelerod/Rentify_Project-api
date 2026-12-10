# Rentify — System Architecture

Deliverable for the **System Architecture** requirement: three-tier architecture, business process,
API documentation pointer, authentication model, and secrets handling.

---

## 1. Three-Tier Architecture Diagram

Rentify follows a classic **presentation → application (service) → data** separation, with the
backend owning all AI and email integrations so the browser never holds secrets.

```
┌──────────────────────────────────────────────────────────────────────────┐
│  TIER 1 — PRESENTATION (React 19 + Vite)                                 │
│  ┌────────────┐  ┌────────────┐  ┌────────────┐                         │
│  │ Customer UI│  │  Staff UI  │  │  Admin UI  │   React Router 7 routes │
│  │ /home …    │  │ /staff/*   │  │ /admin/*   │   protected by auth     │
│  └─────┬──────┘  └─────┬──────┘  └─────┬──────┘                         │
│        └────────────────┴───────────────┘                                │
│                       fetch/JSON + JWT (Authorization: Bearer)           │
└──────────────────────────────┬───────────────────────────────────────────┘
                               │  HTTPS (CORS policy "Web")
                               ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  TIER 2 — APPLICATION (ASP.NET Core 8 / C#)                              │
│  Controllers (Auth, Rentals, Payments, Listings, Staff, Admin, …)        │
│  Services:  AuthService · AdminService · RentalStatusTransitionHelper   │
│             EmailService (Gmail) · CategoryMatcher (AI + DB fallback)    │
│  Security:  JWT issuing/verifying · role policies AdminOnly /           │
│             AdminOrStaff / UserOrAdmin · PBKDF2 password hashing        │
│  Emerg. tech: Gemini 2.5 Flash proxy (server-side) · QR tracking        │
│                         │                                                │
└─────────────────────────┼────────────────────────────────────────────────┘
                          │  Entity Framework Core 8 (parameterized LINQ)
                          ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  TIER 3 — DATA (Microsoft SQL Server)                                    │
│  Rentify_DB · 27 tables · 3NF · EF Core migrations                       │
│  Users/Customer/Staff/Admin · Listings · Rentals · Payments/Refunds ·    │
│  ActivityLogs · Notifications · UserPreferences · …                      │
└──────────────────────────────────────────────────────────────────────────┘
```

External services the application tier mediates (never the browser):
- **Gemini 2.5 Flash** — AI recommendations via `POST /api/assistant/recommendations`, with a deterministic database fallback when the key is absent.
- **Gmail SMTP** — OTP, staff-code, and notification emails via `EmailService`.
- **QR codes** — generated client-side for confirmation; verified server-side via `GET /api/staff/verify-tracking/{trackingNumber}`.

---

## 2. Business Process Diagram

The end-to-end rental lifecycle — the core value process of the system.

```mermaid
flowchart TD
  subgraph Customer
    A[Register / Login] --> B[Search & browse listings]
    B --> C[Reserve item + dates]
    C --> D[Checkout & pay]
  end

  subgraph Staff
    E[Review booking request] -->|accept| F[Prepare item: ready]
    E -->|reject| G[Record reason + cancellation]
    F --> H[Hand over: active]
    H --> I[Scan QR / verify tracking]
    I --> J[Mark returned]
  end

  subgraph Admin
    K[Approve staff application] --> E
    L[Monitor status history & audit log]
    M[Settle earnings · handle complaints]
    M --> N[Approve refund]
  end

  D --> E
  G -.->|refund request| M
  J --> O[Customer reviews]
  O --> L
  J --> P[Rental completed]
  P --> L
```

**Key invariants (enforced in `RentalStatusTransitionHelper.cs`):**
- Only valid transitions are accepted: `submitted → under_review → ready → active → completed`, with `cancelled`/`rejected` as terminal branches.
- Every transition writes an append-only row to `RentalStatusHistories` **and** an `ActivityLogs` entry, then notifies the customer.
- A rejection auto-creates a `RentalCancellation` with a reason; a completed rental unlocks the review/refund path.

---

## 3. API Documentation

- **Live/interactive:** Swagger UI is enabled at runtime (`/swagger`) — `app.UseSwagger()` / `app.UseSwaggerUI()` in `Program.cs`.
- **Static snapshot:** `swagger-current.json` (committed at the repo root) documents every endpoint, request/response model, and auth scheme.
- **Traceability:** `docs/TRACEABILITY_MATRIX.md` maps each requirement → endpoint → table → UI route → test.

**Authentication scheme:** JWT Bearer. Roles are embedded as the `role` claim; the server enforces named policies:

| Policy | Roles allowed | Typical use |
| :--- | :--- | :--- |
| `UserOrAdmin` | `User`, `Staff`, `Admin` | customer-owned resources |
| `AdminOrStaff` | `Staff`, `Admin` | booking queue, staff dashboards |
| `AdminOnly` | `Admin` | staff approval, reports, audit logs |

**Protected routes (frontend):** `frontend/src/App.jsx` guards every customer/admin/staff screen behind `isLoggedIn`, and the role-based home redirects send staff to `/staff`, owners to `/messages`, others to `/home`. Admin and staff trees render only under their respective layouts.

---

## 4. Secrets & Configuration (environment-variable discipline)

| Secret | Where it lives | Committed? |
| :--- | :--- | :--- |
| DB connection string | `BackendApi/appsettings.local.json` | ❌ gitignored |
| JWT `SecretKey` (≥32 chars) | `appsettings.local.json` | ❌ |
| `AdminBootstrap:Secret` | `appsettings.local.json` | ❌ |
| Gemini `ApiKey` | `appsettings.local.json` | ❌ |
| Gmail sender + app password | `appsettings.local.json` | ❌ |
| Frontend API base URL | `frontend/.env.local` | ❌ |
| Safe templates | `appsettings.example.json`, `frontend/.env.example` | ✅ placeholders only |

The committed `appsettings.json` holds **empty** secret values, and the example files carry only `REPLACE_WITH_…` placeholders — no real credential is ever in source control. All AI calls go through the backend tier (the frontend only ever talks to the Rentify API, which proxies Gemini), satisfying the *"AI calls through the backend"* requirement.

---

## 5. Deployment Topology

| Tier | Target | Mechanism |
| :--- | :--- | :--- |
| Frontend | Vercel / Netlify | `frontend/` built with Vite (`npm run build` → `dist/`) |
| Backend | Render / Railway | `BackendApi/Dockerfile` (container image), `VITE_API_BASE_URL` pointed at the public origin |
| Database | Azure SQL / Docker SQL Server | connection string supplied via environment at deploy time |

> **Submission evidence:** capture screenshots of the deployed frontend URL, the deployed API URL, and its `/swagger` page, and place them with this document.
