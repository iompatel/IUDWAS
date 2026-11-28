# IU-DWAS — Intelligent University Document & Workflow Automation System

A full-stack university document service platform with an **Apple/iOS design system**, role-scoped operations, configurable manual or unattended approval, a durable RPA queue, real PDF/OCR processing, and QR-verifiable certificates.

---

## ✨ What the system does

- **Four roles:** `SUPER_ADMIN`, `DEPT_ADMIN`, `FACULTY`, `STUDENT` with server-enforced RBAC and department/ownership checks.
- **Document services:** students request certificates and official documents, upload supporting evidence, track progress, respond to corrections, and download approved PDFs.
- **Configurable approval workflow:** requests can follow department/faculty review or a production auto-approval policy that only accepts evidence which passed automated validation.
- **Document vault:** multi-version uploads, SHA-256 integrity, real OCR text extraction, confidentiality flags, sharing, and authenticated downloads.
- **Durable automation:** SQLite-backed job queue with idempotency keys, retries, locking, recovery, six bot modules, and a separate worker process.
- **QR certificates:** PDFKit-generated certificates with a public, human-readable verification page and JSON verification API.
- **Operational visibility:** live events, notifications, reports, audit logs, academic master data, leave requests, and protected SQLite backups.

---

## 🏗️ Architecture

| Layer | Technology |
| :--- | :--- |
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS, React Router, Lucide, canvas-confetti |
| Backend | Node.js, Express 4, TypeScript, SQLite (Better-SQLite3, WAL) |
| Auth | HttpOnly access/refresh cookies, bearer-token compatibility, bcryptjs, JWT rotation |
| Documents | Multer, magic-byte validation, PDFKit, qrcode, pdf-parse, Tesseract.js |
| Automation | Durable `automation_jobs` queue + separate worker + optional Playwright Legacy Sync bot |
| Tests | Jest + Supertest (10 suites, 73 tests) |

---

## 🚀 Quick start

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # set secure JWT secrets for production
npm run seed                # create the schema and seed demo data
npm run dev                 # API at http://localhost:3001
```

### 2. Automation worker

Run this in a second terminal. The API only enqueues work; the worker performs OCR, validation, notifications, and certificate generation.

```bash
# from the repository root
npm run worker:dev
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # Vite at http://localhost:5173
```

### Production builds

```bash
npm run build               # backend tsc + frontend tsc/vite
npm run test:backend        # Jest integration suites
```

---

## 🔑 Demo accounts

All seeded accounts use `Password@123` by default (`SEED_DEFAULT_PASSWORD`).

| Role | Email | Scope |
| :--- | :--- | :--- |
| Super Admin | `admin@iudwas.edu` | Full university control plane, users, audit, automation, reports, settings |
| Department Admin | `deptadmin.cs@iudwas.edu` | CS department verification, faculty assignment, students, reports |
| Faculty | `faculty.smith@iudwas.edu` | Assigned approval decisions, leave requests, department documents |
| Student | `student.alex@iudwas.edu` | Own requests, document vault, profile, notifications |

The Login page also provides one-click demo switches for these four accounts.

---

## 🔄 Request lifecycle

```text
SUBMITTED ──► VALIDATING ──► PENDING_DEPT_REVIEW ──► PENDING_APPROVAL ──► APPROVED ──► GENERATING ──► READY
                   │                  │                     │
                   ▼                  ▼                     ▼
             NEEDS_CORRECTION      REJECTED              REJECTED
```

- Requests whose document type has `requires_document = false` skip OCR/VALIDATING and route directly from `SUBMITTED` to the configured approval path.
- With `AUTO_APPROVAL_ENABLED=false`, department verification assigns an active faculty reviewer and only that faculty member (or Super Admin) can decide the faculty stage.
- With `AUTO_APPROVAL_ENABLED=true`, a request that passes every configured validation rule moves from `PENDING_DEPT_REVIEW` to `APPROVED` with system-authored, immutable decision records. A mismatch still routes to correction.
- Certificate generation is queued only after either the manual or automated approval path completes. The PDF and QR verification code are stored in `generated_documents`.

---

## 🤖 Automation model

The worker processes a durable queue, not browser clicks:

- `DOCUMENT_INTAKE` — SHA-256 hashing, real PDF text extraction, rasterized-page OCR, classification.
- `DOCUMENT_VERIFICATION` — field comparison against the student academic record; routes to the configured approval policy or correction.
- `CERTIFICATE_GENERATION` — PDFKit certificate with QR code and verification record.
- `NOTIFICATION` — persisted in-app notifications.
- `ARCHIVE` — closes completed requests while preserving history.
- `LEGACY_SYNC` — optional, environment-configured Playwright adapter for an authorized external portal; disabled unless fully configured.

Jobs use idempotency keys, bounded retries with backoff, priority ordering, and abandoned-job recovery. Document verification defers itself until every intake job for the submission has finished, so multi-attachment requests are always evaluated as a complete set. Manual and automated decisions are separate, explicit audit events.

### Unattended maintenance

The worker also runs a five-minute maintenance tick:

- Recovers abandoned job leases.
- Queues SLA reminders for overdue human tasks.
- Queues leave reminders for department admins when a pending leave starts within two days.
- Auto-archives `READY` requests after `AUTO_ARCHIVE_AFTER_DAYS` (default `7`; set `-1` to disable).
- Writes a heartbeat that `/api/v1/system/health` and the automation dashboard use to report `ONLINE`, `STALE`, or `OFFLINE`.

### Production auto-approval (optional)

Set `AUTO_APPROVAL_ENABLED=true` to approve validated requests without human decisions in any environment, including production. The policy only approves requests when every supporting document passed automated validation, the minimum confidence is met, and the service code is allowed by `AUTO_APPROVAL_DOCUMENT_TYPES` (`*` by default). It records both decisions with a system actor (`NULL`), writes `SYSTEM_AUTO_APPROVAL` to the audit log, and queues certificate generation. Requests with mismatched or missing evidence still go to correction instead of being approved.

### Demo auto-approval (optional)

Set `AUTO_APPROVE_DEMO=true` only for demonstrations. After automated validation passes, the worker simulates the department and faculty decisions with an active Super Admin actor and queues certificate generation. It is disabled by default, writes an audit trail, and is ignored entirely when `NODE_ENV=production`. Use `AUTO_APPROVAL_ENABLED` instead when you need unattended approvals in production.

---

## 🔒 Security highlights

- HttpOnly cookies with refresh-token rotation; bearer tokens still supported for API clients.
- Cookie-authenticated mutations require an allowed `Origin`.
- Strict Zod validation (`.strict()`) for bodies, queries, and params.
- Student document access is limited to owned or explicitly shared documents.
- Only `/uploads/avatars` is public; documents and certificates stream through authenticated ownership-checked endpoints.
- Upload magic-byte inspection rejects executables and spoofed files.
- Rate limiting across auth, public, authenticated, upload, and AI tiers.
- Immutable audit logs record manual and automated decisions, automation runs, downloads, and administrative changes.

---

## 📚 Further documentation

See [`DOCUMENTATION.md`](./DOCUMENTATION.md) for the data dictionary, role matrix, lifecycle details, automation internals, API surface, and verification checklist.
