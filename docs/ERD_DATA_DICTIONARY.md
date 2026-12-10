# Rentify — ERD & Data Dictionary

Database: **Rentify_DB** (Microsoft SQL Server) · 27 tables · 3NF · managed by EF Core 8 migrations
Source of truth: `BackendApi/Data/Rentify_DB_Schema.sql` + `BackendApi/Models/*.cs`

---

## 1. Entity-Relationship Diagram

The schema is grouped into five sub-domains. `Users` is the identity anchor; role tables
(`Customers`, `StaffMembers`, `Admins`) extend it one-to-one, and the rental/payment chain
is the core transactional spine.

```mermaid
erDiagram
    %% ── Identity & Roles ────────────────────────────────────
    Users ||--o| Customers : "1:1 customer profile"
    Users ||--o| StaffMembers : "1:1 staff identity"
    Users ||--o| Admins : "1:1 admin identity"
    Users ||--o{ Messages : "sends"
    Users ||--o{ Messages : "receives"
    Users ||--o{ Notifications : "notified of"
    Users ||--o{ ActivityLogs : "acted"
    Users ||--o{ PasswordResetOtps : "reset codes"
    Users ||--o| UserPreferences : "preferences"
    Users ||--o{ ChatHistories : "ai chats"
    Users ||--o{ ChallengeLogs : "captcha"
    Users ||--o{ SupportRequests : "help tickets"
    Users ||--o{ PaymentMethods : "saved methods"
    Users ||--o| Reviews : "reviewer"
    Users ||--o{ Listings : "owns"

    StaffApplications ||--o| StaffMembers : "approved as"
    Users ||--o{ StaffApplications : "applied"

    %% ── Catalog ──────────────────────────────────────────────
    Categories ||--o{ Listings : "categorizes"
    Listings ||--o{ ListingImages : "photos"
    Listings ||--o{ ListingApprovals : "reviewed by staff"
    Listings ||--o{ Rentals : "rented"
    Listings ||--o{ StaffApplications : "staff applies on"
    Users ||--o{ StaffAssignments : "assigned to"
    Listings ||--o{ StaffAssignments : "assigned to"

    %% ── Rental transactional spine ───────────────────────────
    Customers ||--o{ Rentals : "books"
    Rentals ||--o{ Payments : "billed by"
    Rentals ||--o{ RentalStatusHistories : "audited"
    Rentals ||--o| RentalCancellations : "cancelled"
    Payments ||--o{ Refunds : "refunded"
    Payments ||--o| Reviews : "rated"
    Rentals ||--o| Reviews : "rated"
    Reviews ||--o{ ReviewPhotos : "photos"

    %% ── Support / Comms ─────────────────────────────────────
    Notifications }o--|| NotificationTypes : "typed as"
    SupportRequests ||--o{ Messages : "attached to"
```

### Relationship legend
- `||--o|` one-to-one · `||--o{` one-to-many · `}o--||` many-to-one
- Solid cardinalities reflect enforced foreign keys in the schema.

---

## 2. Data Dictionary

### Identity & Roles

#### `Users` — core identity (PK: `UserId`)
| Column | Type | Constraint | Description |
| :--- | :--- | :--- | :--- |
| `UserId` | int | PK, IDENTITY | Surrogate primary key |
| `Email` | nvarchar(255) | NOT NULL, UNIQUE | Login credential, normalized lowercase |
| `UserName` | nvarchar(255) | NULL | Display name |
| `PasswordHash` | nvarchar(255) | NOT NULL | PBKDF2-HMAC-SHA256/512 hash (never plaintext) |
| `LoginType` | nvarchar(255) | NOT NULL | Role discriminator: `Customer`, `Staff`, `Admin` |
| `IsActive` | bit | NOT NULL, DEFAULT 1 | Soft-deactivate flag |
| `CreatedAt` | datetime2 | NOT NULL | Account creation timestamp |

> **Normalization note:** role-specific fields live in the child tables (`Customers`,
> `StaffMembers`, `Admins`) — a classic 3NF split that avoids repeating the identity.

#### `Customers` (PK: `CustomerId` = `UserId`)
`FirstName`, `LastName` (nvarchar 255, NOT NULL), `Phone` (255, NULL), `CreatedAt`,
`Status` (bit, DEFAULT 0 — admin-disabled flag).

#### `StaffMembers` (PK: `StaffId` = `UserId`)
`ApplicationId` (FK → StaffApplications), `OriginalCustomerUserId` (FK → Users, the pre-staff
identity), `StaffCodeHash` (nvarchar max, hashed staff access code), `CreatedAt`.

#### `Admins` (PK: `AdminId` = `UserId`)
Bare extension table; `CreatedAt` only. Presence in the table confers the `Admin` JWT role.

#### `StaffApplications`
`ApplicationId` PK · `UserId` (applied user, nullable) · `ListingId` · `Type` · `Status` ·
`ReviewedBy` (FK → Users) · `ReviewedAt` · `ApplicantEmail` · `ApplicantFullName` ·
`ApplicantPasswordHash` (nvarchar 500) · `CreatedAt`.

---

### Catalog

#### `Categories`
`CategoryId` PK · `UserId` (creator) · `CategoryName` · `Description`.

#### `Listings`
`ListingId` PK · `CategoryId` (FK, ON DELETE SET NULL) · `OwnerUserId` (FK → Users) ·
`ApproveUserId` (FK → Users, the approving staff/admin) · `PropertyType` ·
`DailyRate` decimal(11,2) **CHECK ≥ 0** · `Type` · `Status` · `CreatedAt` · `Title` (nvarchar max).

#### `ListingImages`
`ImageId` PK · `ListingId` (FK, ON DELETE CASCADE) · `ImageUrl` NOT NULL · `UploadedAt`.

#### `ListingApprovals`
`ApprovalId` PK · `ListingId` (FK, CASCADE) · `ReviewerUserId` (FK → Users) · `Decision` NOT NULL ·
`ReviewedAt` · `Notes`.

#### `StaffAssignments`
`AssignmentId` PK · `UserId` (FK) · `ListingId` (FK) · `Active` bit · `ActiveAt`.

---

### Rental Transactional Spine

#### `Rentals`
`RentalId` PK · `ListingId` (FK, CASCADE) · `CustomerUserId` (FK → Customers) · `Channel`
(e.g. `web`, `kiosk`) · `StartDate` date NOT NULL · `EndDate` date NOT NULL **CHECK EndDate > StartDate** ·
`Status` · `TrackingNumber` (nvarchar max) · `CreatedAt`.

**Allowed status values:** `submitted`, `under_review`, `ready`, `active`, `completed`,
`cancelled`, `rejected` — enforced in `RentalStatusTransitionHelper.cs`.

#### `RentalStatusHistories`
`HistoryId` PK · `RentalId` (FK, CASCADE) · `OldStatus` · `NewStatus` · `ChangedBy` (FK → Users, SET NULL) ·
`ChangedAt`. Append-only audit of every transition.

#### `RentalCancellations`
`CancelId` PK · `RentalId` (FK, CASCADE) · `CancelledByUserId` (FK → Users) · `Reason` · `CancelledAt`.

#### `Payments`
`PaymentId` PK · `RentalId` (FK, CASCADE) · `Amount` decimal(12,3) **CHECK > 0** · `Status` · `Provider` ·
`ReviewedAt`.

#### `PaymentMethods`
`MethodId` PK · `UserId` (FK) · `Provider` · `ExternalReference` · `IsDefault` bit DEFAULT 0.

#### `Refunds`
`RefundId` PK · `PaymentId` (FK, CASCADE) · `Reason` · `Status` · `ProcessedAt` · `CreatedAt` ·
`PhoneNumber` · `Amount` decimal(12,3) NULL.

#### `Reviews`
`ReviewId` PK · `Rating` int NOT NULL · `Status` · `ReviewerId` (FK → Users) ·
`RentalPaymentId` (FK → Payments) · `RentalId` (FK → Rentals) · `Message` (nvarchar 500) ·
`DetailedRatingsJson` (nvarchar max) · `CreatedAt`.
Unique index on `(RentalId, ReviewerId)` — one review per customer per rental.

#### `ReviewPhotos`
`PhotoId` PK · `ReviewId` (FK, CASCADE) · `Url` (nvarchar max) · `CreatedAt`.

---

### Support, Communication & Compliance

#### `Messages`
`MessageId` PK · `SenderId` (FK → Users, CASCADE) · `RecipientId` (FK → Users) · `MessageText` (nvarchar max) ·
`ReadAt` · `CreatedAt` · `SupportRequestId` (nullable link into SupportRequests) · attachments (URLs).

#### `Notifications`
`NotificationId` PK · `UserId` (FK, CASCADE) · `NotificationTypeId` (FK, CASCADE) · `Message` (nvarchar max) ·
`ReadAt` · `CreatedAt`.

#### `NotificationTypes`
`NotificationTypeId` PK · `TypeName` UNIQUE · `Description`. Seed rows: `BookingStatus`,
`BookingRejected`, `StaffApproval`, etc.

#### `SupportRequests`
`RequestId` PK · `UserId` (FK) · `Category` · `Subject` · `Message` (nvarchar max) · `Status` · `CreatedAt`.

#### `UserPreferences`
`UserId` PK (= Users.UserId, CASCADE) · granular boolean flags across three groups:
- **Privacy:** `PrivacyActivityStatus`, `PrivacySearchIndexing`, `PrivacyAnalyticsTracking`, `PrivacyPersonalizedAds`
- **Data permissions:** `UsageAnalytics`, `CrashReporting`, `PersonalizedExperience`, `LocationTracking`, `ContactSync`, `MarketingEmails`, `ThirdPartySharing`
- **Notification channels:** `Push*`, `Email*`, `Sms*` (rental updates, messages, offers, reminders, promotions) plus `QuietHoursStart/End`
- **Profile visibility:** `ProfileVisibility`, `ShowRentalHistory`, `ShowReviews`, `ShowFavorites`, `ShowLocation`, `AllowMessagesFrom`
- `UpdatedAt`

#### `ActivityLogs`
`LogId` PK · `UserId` (FK) · `Action` NOT NULL · `EntityType` NOT NULL · `EntityId` · `OccurredAt`.
The system audit log — written on auth events, all mutations, data exports, and audit-view access.

#### `ChatHistories`
`LogId` PK · `UserId` (FK) · `Action` · `IpAddress` (nvarchar 45) · `CreatedAt`. Logs AI assistant conversations.

#### `ChallengeLogs`
`LogId` PK · `UserId` (FK) · `UserName` · `IpAddress` (nvarchar 45) · `CreatedAt`. CAPTCHA challenge attempts.

#### `PasswordResetOtps`
`Id` PK · `UserId` (FK, CASCADE) · `OtpHash` (nvarchar max, hashed) · `ExpiresAt` · `Used` bit.

---

## 3. Referential Integrity & Safety

| Concern | Mechanism |
| :--- | :--- |
| Foreign keys | Enforced in SQL; `ON DELETE CASCADE` on detail tables (images, histories, refunds, photos, prefs), `SET NULL` where the parent is optional |
| Value domains | `CHECK (DailyRate >= 0)`, `CHECK (Amount > 0)`, `CHECK (EndDate > StartDate)` |
| Uniqueness | `Email`, `NotificationTypes.TypeName`, `Reviews(RentalId, ReviewerId)` |
| Secrets at rest | `PasswordHash`, `OtpHash`, `ApplicantPasswordHash`, `StaffCodeHash` — all hashed, never stored/revealed in plaintext |
| Audit trail | `RentalStatusHistories` (business state) + `ActivityLogs` (system actions) are append-only |
| Migration parity | `__EFMigrationsHistory` records every applied migration; the schema SQL mirrors the latest EF snapshot |

> The schema satisfies **3NF**: no partial or transitive dependencies — every non-key attribute
> depends on the whole key, and role/transaction detail is separated into its own table.
