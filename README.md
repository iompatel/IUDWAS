<div align="center">
  <img src="./assets/hero.svg" alt="IU-DWAS — Intelligent University Document and Workflow Automation System" width="100%">
</div>

<p align="center">
  <img alt="Backend" src="https://img.shields.io/badge/Express%204-TypeScript-3178C6?style=for-the-badge&logo=express&logoColor=white">
  <img alt="Frontend" src="https://img.shields.io/badge/React%2018-Vite%206-61DAFB?style=for-the-badge&logo=react&logoColor=black">
  <img alt="Database" src="https://img.shields.io/badge/SQLite-Better--SQLite3%20WAL-003B57?style=for-the-badge&logo=sqlite&logoColor=white">
  <img alt="Tests" src="https://img.shields.io/badge/suites-10%20Jest-10b981?style=for-the-badge&logo=jest&logoColor=white">
</p>

<p align="center">
  <sub>Express · React · TypeScript · SQLite · Tesseract OCR · PDFKit · Playwright</sub>
</p>

<p align="center">
  <b>A university document desk that runs itself.</b><br>
  <sub>Students request certificates, admins approve them, and a durable automation worker does the OCR, validation, notification and certificate generation — with QR-verifiable PDFs and an immutable audit trail for every decision.</sub>
</p>

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 📖 Contents

- [What it does](#-what-it-does)
- [Architecture](#-architecture)
- [Request lifecycle](#-request-lifecycle)
- [Automation model](#-automation-model)
- [Quick start](#-quick-start)
- [Demo accounts](#-demo-accounts)
- [API surface](#-api-surface)
- [Security](#-security)
- [Project layout](#-project-layout)
- [Limitations](#-limitations)
- [License](#-license)

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## ✨ What it does

<table>
  <tr>
    <td valign="top" width="50%">

**For students**
- Request certificates and official documents
- Upload supporting evidence with resubmission support
- Track status live and respond to correction requests
- Download approved, QR-stamped PDFs
- Personal document vault with versions and integrity hashes

    </td>
    <td valign="top" width="50%">

**For staff**
- Department verification and faculty approval queues
- Leave requests and academic master data
- Reports, analytics and activity feeds
- Six automation bots with a live operations dashboard
- Protected SQLite backups

    </td>
  </tr>
</table>

### Four roles, enforced server-side

| Role | Scope |
|:--|:--|
| `SUPER_ADMIN` | University-wide control plane, users, audit, automation, reports, settings |
| `DEPT_ADMIN` | Own department: verification, faculty assignment, students, reports |
| `FACULTY` | Assigned approval decisions, leave requests, department documents |
| `STUDENT` | Own requests, own vault, own profile, own notifications |

Every route re-checks role **and** department/ownership — the UI never decides authorisation.

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 🏗️ Architecture

```mermaid
flowchart LR
    S[Student] --> FE[React 18 + Vite<br/>Apple-style UI]
    A[Staff] --> FE
    FE -->|HttpOnly cookies| API[Express 4 API<br/>Zod-validated]
    API --> DB[(SQLite<br/>WAL mode)]
    API --> Q[[automation_jobs<br/>durable queue]]
    W[Separate worker] --> Q
    W --> OCR[Tesseract OCR<br/>pdf-parse]
    W --> PDF[PDFKit + QR]
    W --> NOTIF[Notifications]
    CSV[Public verification] --> API
```

| Layer | Technology |
|:--|:--|
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS, React Router, Lucide, canvas-confetti |
| Backend | Node.js, Express 4, TypeScript, Better-SQLite3 (WAL) |
| Auth | HttpOnly access + refresh cookies, bearer compatibility, bcryptjs, JWT rotation |
| Documents | Multer, magic-byte validation, PDFKit, qrcode, pdf-parse, Tesseract.js |
| Automation | `automation_jobs` queue + separate worker + optional Playwright legacy sync |
| Tests | Jest + Supertest (10 suites) |

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 🔄 Request lifecycle

```text
SUBMITTED ──► VALIDATING ──► PENDING_DEPT_REVIEW ──► PENDING_APPROVAL ──► APPROVED ──► GENERATING ──► READY
                   │                  │                     │
                   ▼                  ▼                     ▼
             NEEDS_CORRECTION      REJECTED              REJECTED
```

- Document types with `requires_document = false` skip OCR and go straight to the configured approval path.
- With `AUTO_APPROVAL_ENABLED=false`, department verification assigns an active faculty reviewer; only that reviewer (or a Super Admin) can decide the faculty stage.
- With `AUTO_APPROVAL_ENABLED=true`, a request that passes every validation rule moves from `PENDING_DEPT_REVIEW` to `APPROVED` with system-authored, immutable decision records. A mismatch still routes to correction.
- Certificate generation is queued only after approval completes. The PDF and QR verification record are stored together.

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 🤖 Automation model

The worker drains a durable queue — nothing happens because someone clicked.

| Job | What it does |
|:--|:--|
| `DOCUMENT_INTAKE` | SHA-256 hashing, PDF text extraction, page rasterisation, OCR, classification |
| `DOCUMENT_VERIFICATION` | Field comparison against the student's academic record, then routes to the approval policy |
| `CERTIFICATE_GENERATION` | PDFKit certificate with QR code and verification record |
| `NOTIFICATION` | Persisted in-app notifications |
| `ARCHIVE` | Closes completed requests while preserving history |
| `LEGACY_SYNC` | Optional Playwright adapter for an authorised external portal, disabled unless fully configured |

Jobs use idempotency keys, bounded retries with backoff, priority ordering, and abandoned-lease recovery. Verification defers itself until every intake job for a submission has finished, so multi-attachment requests are evaluated as a complete set.

**Maintenance tick (every five minutes):** recovers abandoned leases, queues SLA reminders, queues leave reminders, auto-archives `READY` requests after `AUTO_ARCHIVE_AFTER_DAYS` (default 7, `-1` disables), and writes the heartbeat behind `/api/v1/system/health`.

### Approval policies

| Flag | Behaviour |
|:--|:--|
| `AUTO_APPROVAL_ENABLED=true` | Production-safe unattended approval. Only requests whose evidence fully validated, whose confidence clears the threshold, and whose type is listed in `AUTO_APPROVAL_DOCUMENT_TYPES` can be approved. Records both decisions with a system actor and writes `SYSTEM_AUTO_APPROVAL` to the audit log. |
| `AUTO_APPROVE_DEMO=true` | Demos only. Simulates department and faculty decisions with an active Super Admin actor. Ignored entirely when `NODE_ENV=production`. |

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 🚀 Quick start

### 1 · Backend

```bash
cd backend
npm install
cp .env.example .env      # set real JWT secrets before exposing anything
npm run seed              # schema + seed data
npm run dev               # API on http://localhost:3001
```

### 2 · Automation worker

Separate process — the API only enqueues.

```bash
npm run worker:dev        # from the repository root
```

### 3 · Frontend

```bash
cd frontend
npm install
npm run dev               # Vite on http://localhost:5173
```

### Production

```bash
npm run build             # backend tsc + frontend tsc/vite
npm run test:backend      # Jest integration suites
```

<sub>Root scripts: `dev:backend`, `dev:frontend`, `build`, `seed`, `worker:dev`, `worker:once`, `worker:start`, `test:backend`, `test:automation`.</sub>

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 🔑 Demo accounts

Seeded accounts share one password, read from `SEED_DEFAULT_PASSWORD` in `.env.example`. Change it before any non-local use.

| Role | Email | Scope |
|:--|:--|:--|
| Super Admin | `admin@iudwas.edu` | Full control plane |
| Department Admin | `deptadmin.cs@iudwas.edu` | CS department |
| Faculty | `faculty.smith@iudwas.edu` | Assigned approvals |
| Student | `student.alex@iudwas.edu` | Own requests and vault |

> [!WARNING]
> Seed data is for local development. Rotate `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SEED_DEFAULT_PASSWORD` and disable demo auto-approval before deploying anywhere real.

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 🔌 API surface

All routes are mounted under `/api/v1`.

| Group | Routes |
|:--|:--|
| Auth | `auth.routes` — login, refresh, logout, session |
| Users | `users.routes`, `roles` — CRUD, role assignment |
| Academic | `academic.routes`, `departments.routes`, `categories.routes` |
| Requests | `requests.routes` — submit, track, respond to corrections |
| Documents | `documents.routes` — upload, versions, share, download |
| Certificates | `certificates.routes` — generate, public verify |
| Automation | `automation.routes` — queue state, worker control |
| Reporting | `reports.routes`, `analytics.routes` |
| Operations | `system.routes`, `notifications.routes`, `live.routes`, `audit.routes` |
| AI | `ai.routes` — assistant over case-safe context |
| Admin | `admin.routes`, `role-portals.routes`, `workflows.routes` |

Public verification lives at the certificate verification route and returns a human-readable page plus JSON.

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 🔐 Security

- HttpOnly cookies with refresh-token rotation; bearer tokens still supported for API clients.
- Cookie-authenticated mutations require an allowed `Origin`.
- Strict Zod validation (`.strict()`) on bodies, queries and params.
- Student document access limited to owned or explicitly shared documents.
- Only `/uploads/avatars` is public; documents and certificates stream through authenticated, ownership-checked endpoints.
- Upload magic-byte inspection rejects executables and spoofed file types.
- Rate limiting across auth, public, authenticated, upload and AI tiers.
- Immutable audit logs record manual and automated decisions, automation runs, downloads and administrative changes.
- Uploaded evidence, certificates and the SQLite database stay out of version control.

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## 🗂️ Project layout

```text
IUDWAS/
├── backend/
│   ├── src/
│   │   ├── routes/        # 19 Express route modules
│   │   ├── automation/    # engine, six bots, OCR, browser adapter
│   │   ├── middleware/    # auth, RBAC, rate limits, validation
│   │   ├── services/      # domain logic
│   │   └── db/            # schema, seed, migrations
│   └── tests/             # Jest + Supertest suites
├── frontend/
│   └── src/               # React 18 + Vite application
├── docs/                  # reports and supporting material
├── scripts/               # operational helpers
└── package.json           # root task runner
```

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
</div>

## ⚠️ Limitations

- **Single-node SQLite.** Excellent for a university deployment, but concurrent write throughput is bounded. Move to PostgreSQL before horizontal scaling.
- **OCR quality depends on scan quality.** Handwritten or skewed scans lower confidence and will route to correction rather than auto-approve.
- **`LEGACY_SYNC` is opt-in and environment-gated.** It ships as an adapter, not a promise — only enable it against a portal you are authorised to drive.
- **Not a legal certificate authority.** QR verification proves the PDF was issued by this system and unmodified since; it does not replace an official registrar signature.

## 📄 License

MIT — see [LICENSE](./LICENSE), matching the `license` field in `package.json`.

Third-party dependencies keep their own licenses; nothing here relicenses them.

<br>

<div align="center">
  <img src="./assets/divider.svg" alt="" width="100%">
  <sub>MIT licensed · see <a href="./LICENSE">LICENSE</a>.</sub>
</div>
