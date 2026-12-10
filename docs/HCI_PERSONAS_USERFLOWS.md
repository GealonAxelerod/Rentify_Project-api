# Rentify — HCI: Personas, User Flows & Usability Test Plan

Scope: human-computer interaction deliverable for the Rentify equipment & item rental platform.
All routes referenced below exist in `frontend/src/App.jsx`; flows follow the real screens.

---

## 1. Personas

### P1 — The Occasional Renter · *Maria, 24*
- **Role:** University student who occasionally rents gear (cameras, projectors, party equipment) for events and classes.
- **Goals:** Find and compare items fast, understand total cost before committing, book with minimal steps, get reminded before returns.
- **Pain points:** Hesitates at checkout if fees are unclear; worries about damage charges; forgets return deadlines.
- **Context:** Mobile-first, in a hurry, low tolerance for long forms.
- **Map to system:** `/home` search → `/item/:id` → `/reserve/:id` → `/checkout` → `/booking-confirmation/:id`; notification settings; `ReturnReview` flow.
- **HCI needs:** Progressive disclosure of fees, large tappable targets, visible date pickers, status tracking in `/my-rentals`.

### P2 — The Regular Business Owner · *Jun, 38*
- **Role:** Small-event business owner who both lists equipment for rent *and* rents supplies for client events.
- **Goals:** Keep listings current, see occupancy/earnings, respond quickly to booking requests, track items out on the road.
- **Pain points:** Manual reconciliation of who owes what; lost tracking of returned items; approval backlog.
- **Context:** Desktop, multi-tasking, needs bulk status at a glance.
- **Map to system:** `/owner/login` (owner identity), `/messages`, `/notifications`, `/my-rentals`, `ExtendRental`, `DownloadData`.
- **HCI needs:** Dashboard density, filtering, CSV export, quick actions (extend, cancel) without re-navigating.

### P3 — The Operations Staff · *Liza, 29*
- **Role:** On-site staff at the rental counter: checks items in/out, handles walk-in ("assisted") bookings for customers who struggle with the app.
- **Goals:** Process requests in queue order, verify items via QR, keep accurate records, flag problems to admin.
- **Pain points:** Needs to book on behalf of a customer without knowing their password; needs fast item search.
- **Context:** Kiosk/desk, time pressure, inclusive-access customers present.
- **Map to system:** `/staff` dashboard → `StaffRentalRequests`, `StaffAssistedBooking` (inclusive access mode), `ActiveTracking` (QR verify), `StaffListings`, `StaffBookings`.
- **HCI needs:** Big-button kiosk-friendly screens, status allowlist buttons that are hard to misuse (illegal transitions rejected by backend), clear rejection reason entry.

### P4 — The Administrator · *Paolo, 45*
- **Role:** Platform owner: approves staff, monitors financials and quality, investigates complaints, reviews audit trail.
- **Goals:** Keep the marketplace trustworthy, settle earnings, act on complaints and refund requests.
- **Pain points:** Hard to spot which actions staff took; needs report export for accounting.
- **Context:** Desktop, periodic review sessions.
- **Map to system:** `/admin/login` → `AdminOverview`, `AdminStaffApplications`, `Customers`, `AdminEarnings`, `AdminAnalytics`, `AdminReviews`, `Complaints`, `Reports` (CSV/JSON export).
- **HCI needs:** Read-only transparency (audit log), decision queues (applications), export affordances, clear permission separation from staff.

> **Persona → role matrix**
> | Persona | JWT role | Primary area |
> | :--- | :--- | :--- |
> | Maria | `User` (Customer) | Customer pages |
> | Jun | `User` / `Owner` | Customer + owner pages |
> | Liza | `Staff` | `/staff/*` |
> | Paolo | `Admin` | `/admin/*` |

---

## 2. User Flows

### 2.1 Customer: Discover → Book → Use → Return (P1/P2)
```mermaid
flowchart LR
  A[Landing /] --> B[Search /search]
  B --> C[Item details /item/:id]
  C -->|login required| L[Login /login]
  C --> D[Reserve /reserve/:id]
  D --> E[Checkout /checkout]
  E --> F[Confirmation /booking-confirmation/:id]
  F --> G[My Rentals /my-rentals]
  G -->|active rental| H[Extend /extend-rental/:id]
  G -->|due| I[Return & Review /return-review/:id]
  I --> J[Status updates /notifications]
```

### 2.2 Staff: Process Booking Queue (P3)
```mermaid
flowchart LR
  A[Staff login] --> B[Dashboard /staff]
  B --> C[Rental requests /staff/rental-requests]
  C -->|accept| D[Status: ready → active]
  C -->|reject| E[Reason recorded + cancellation]
  B --> F[Assisted booking /staff/assisted-booking]
  B --> G[Active tracking /staff/active-tracking]
  G --> H[QR verification of item]
  C --> I[Mark returned /staff/bookings]
```

### 2.3 Admin: Trust & Oversight (P4)
```
/admin/login
  → AdminOverview
  → Staff applications (approve/reject) → Staff identity created
  → Customers (status management)
  → Earnings / Analytics / Reviews
  → Complaints & refund triage
  → Reports: CSV / JSON export
```

### 2.4 Account & Security Flows (all roles)
- **Password reset:** `/forgot-password` → email OTP → `/verify-reset-code` → `/reset-password` (OTP stored hashed, single-use, time-boxed).
- **2FA:** `/2fa` enrolls and verifies a second factor.
- **Privacy:** `/privacy-settings`, `/data-permissions`, `/activity-status`, `/delete-account` (with `/download-data` export before deletion).

---

## 3. Design System & Accessibility Basics

- **Consistent tokens:** `frontend/src/App.css` + `legacy-design-tokens.css` centralize color/spacing/typography so components share one system.
- **Semantic markup:** interactive controls carry `role` and `aria-label` (menus, dialogs, drawers) so screen readers announce state.
- **Keyboard & focus:** standard HTML form controls and focusable links across auth, checkout, and admin screens.
- **Inclusive access mode:** `StaffAssistedBooking` (`Channel = "kiosk"`) is the documented manual fallback for customers who cannot self-serve — see `docs/MANUAL_FALLBACK.md`.
- **Feedback states:** loading screens (`LoadingScreen`, `page-loader`), error boundary, and toast/modal confirmations for destructive actions.

---

## 4. Usability Test (≥5 participants)

**Method:** Think-aloud, moderated, 5 participants recruited across personas P1–P4 (≥1 per primary role).
**Tasks:**
1. As a customer: find a projector, reserve 3 days, complete checkout.
2. As staff: approve a pending booking and run the assisted-booking flow.
3. As admin: locate a pending staff application and export a report.
4. Reset a forgotten password end-to-end.

**Metrics recorded per task:** success (Y/N), time-on-task, error count, SUS-style difficulty rating (1–5), and verbal notes.

| # | Participant (role) | Task 1 | Task 2 | Task 3 | Task 4 | Notes |
| :- | :--- | :-: | :-: | :-: | :-: | :--- |
| 1 |  |  |  |  |  |  |
| 2 |  |  |  |  |  |  |
| 3 |  |  |  |  |  |  |
| 4 |  |  |  |  |  |  |
| 5 |  |  |  |  |  |  |

### Documented Improvements (fill as you test)
> Use this table to record each finding and how it was fixed in the UI. The HCI requirement asks
> for *documented improvements*, not just a raw transcript.

| Finding | Severity | Persona affected | Improvement implemented | Where |
| :--- | :--- | :--- | :--- | :--- |
| _(e.g.) Checkout didn't surface total fees until final step | High | P1 | Added running total card in reserve step | `Reserve.jsx` |
|  |  |  |  |  |

---

## 5. Evidence Pointer
The working application in `frontend/` serves as the high-fidelity prototype. For the deliverable
submission, capture annotated screenshots of: search/results, item detail, checkout, confirmation,
staff dashboard, admin overview, and the assisted-booking screen — then reference them alongside
this document.
