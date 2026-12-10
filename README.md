# Rentify — Equipment & Item Rental Platform

Integrated Final Project for **CC 316 (Application Development & Emerging Technologies)**, **DBMS**, **HCI**, and **System Architecture** — Cebu Technological University (Argao Campus).

---

## Architecture & Technology Stack

| Layer | Technology | Hosting Target |
| :--- | :--- | :--- |
| **Frontend** | React 19 + Vite 8 + React Router 7 | Vercel / Netlify |
| **Backend API** | ASP.NET Core 8.0 (`net8.0`, C#) | Render / Railway (via `BackendApi/Dockerfile`) |
| **Database** | Microsoft SQL Server (27 tables, 3NF) | Azure SQL / Docker SQL Server |
| **Emerging Tech** | Gemini 2.5 Flash AI Assistant (server-side proxy + deterministic DB fallback) + QR Code Tracking Verification | Integrated in Backend & Frontend |

> **Stack Justification**: ASP.NET Core 8.0 + Entity Framework Core 8 + SQL Server provides strong static typing, built-in DataAnnotations validation, parameterized LINQ queries (SQL injection prevention), and PBKDF2-HMAC-SHA256/SHA512 password hashing (`Microsoft.Extensions.Identity.Core`).

---

## Prerequisites
- [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0)
- [Node.js 20+](https://nodejs.org/)
- Microsoft SQL Server (LocalDB, Express, or Docker)

---

## Setup Steps

### 1. Database & Backend (`BackendApi/`)
1. Copy `BackendApi/appsettings.example.json` to `BackendApi/appsettings.local.json` (gitignored) and fill in:
   - `ConnectionStrings:DefaultConnection`
   - `Jwt:SecretKey` (minimum 32 characters)
   - `AdminBootstrap:Secret` (required to register the initial Admin)
   - `Gemini:ApiKey` (optional; AI assistant falls back to local DB search if omitted)
   - `Gmail:SenderEmail` / `Gmail:AppPassword` (for OTP & staff code emails)
2. Apply EF Core migrations (or run `BackendApi/Data/Rentify_DB_Schema.sql` + `BackendApi/Data/seed_data.sql`):
   ```powershell
   dotnet ef database update --project BackendApi/Rentify_Project-api.csproj
   ```
3. Run the API:
   ```powershell
   dotnet run --project BackendApi/Rentify_Project-api.csproj
   ```
   Health check: `GET http://localhost:5285/health`

### 2. Frontend (`frontend/`)
1. Copy `frontend/.env.example` to `frontend/.env.local` (leave `VITE_API_BASE_URL` blank for local Vite proxy to `http://localhost:5285`, or set it to your deployed API URL in production).
2. Install dependencies & run dev server:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

---

## Test Accounts (Dummy / Non-Production Data)
Use these roles to test all workflows during demo:
- **Customer**: Register via `/register` or use seeded customer account (`customer@rentify.test`).
- **Staff**: Apply via `/register` (Staff tab), approve via Admin (`/admin/staff-applications`), or log in as seeded staff (`staff@rentify.test`).
- **Admin**: Bootstrap via `POST /api/Auth/register-admin` with `AdminBootstrap:Secret`, then log in at `/admin/login`.

---

## Verification Commands
```powershell
# Backend tests & vulnerability scan
dotnet test BackendApi.Tests/BackendApi.Tests.csproj -c Release
dotnet list BackendApi/Rentify_Project-api.csproj package --vulnerable --include-transitive

# Frontend lint, unit tests, production build & audit
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend audit
```

---

## Additional Documentation
- [ERD & Data Dictionary](docs/ERD_DATA_DICTIONARY.md)
- [HCI — Personas, User Flows & Usability Test](docs/HCI_PERSONAS_USERFLOWS.md)
- [System Architecture (3-tier & Business Process)](docs/ARCHITECTURE.md)
- [Backup & Restore Procedure](docs/BACKUP_RESTORE.md)
- [Manual / Offline Fallback SOP](docs/MANUAL_FALLBACK.md)
- [Integration Traceability Matrix](docs/TRACEABILITY_MATRIX.md)
