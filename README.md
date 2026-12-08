# Project Review & Evaluation System

A full-stack MERN academic workflow portal for managing student project team formation, guide supervision, panel allocation, review and viva scheduling, attendance hour tracking, rubric-based marking, and automated DOCX/PDF official letter generation.

---

## Core Capabilities

### Role-Based Multi-Dashboard Access
- **Admin**: Manage academic sessions (`Session` lifecycle), programme catalogs (`Programme`), global faculty directories and designation supervision limits (`DesignationTeamLimit`), student bulk/manual registration, per-programme review settings (`Guide Selection`, `Team Size`, `Reviews & Viva`), review panels, slot generation, attendance oversight, and allocations.
- **Coordinator / Assistant Coordinator**: Switch across assigned panels, define programme total mandatory attendance hours (`Project Attendance`), schedule review and viva slots, form viva panels, configure rubric marking schemes (`MarkingScheme`) for panel and guide evaluators, register external faculty (`Faculty Registration`), manage project submission deadlines/uploads (`MaterialSettings`), send broadcasts, and edit/export official documents (`CoordinatorLetterLiveEditorCK`).
- **Guide**: Review team supervision requests, manage guided teams (`My Teams`), record student attended project hours against coordinator benchmarks (`Team Attendance`), book presentation slots in seniority-queue order, enter guide evaluation marks, review final reports, and inspect announcements.
- **Panel Member (Internal / External)**: Inspect allotted teams (`Assigned Teams`), mark review attendance (`Review Attendance`), view panel review timetables (`Review Schedules`), and enter review/viva evaluation marks (`Mark Teams`).
- **Student**: Review team formation guidelines, form and lock project teams, send guide supervision requests, inspect assigned panel details and review schedules, upload project deliverables/final reports, and read coordinator broadcasts.

### Session & Programme Isolation
- All operational data (`Team`, `Panel`, `TimeTable`, `Mark`, `Attendance`, `FinalReport`, `Config`, `MarkingScheme`, `MaterialSetting`, `InstructionTemplate`) is scoped by `X-Selected-Session` and programme context.
- Legacy `"UG"` programme records normalize cleanly via `updateDB.cjs` and backend session guards.

### Project & Team Attendance Benchmarking
- **Coordinator Benchmark**: Upload mandatory project attendance hours per session and programme (e.g., `30`, `35`, `40`, `45` hours) and monitor cohort averages and 75% viva eligibility status (`CoordinatorProjectAttendance`).
- **Guide Team Attendance**: Enter attended hours per student for each supervised team with real-time percentage computation (`GuideTeamAttendance`).

### UI Architecture & Navigation
- **Dark Midnight Navy & Blue Design System**: Consistent dark slate-navy surfaces (`#0B1120` canvas, `#111B2E` cards, `#162238` panels) with cobalt and sky-blue interactive accents (`#2563EB`, `#60A5FA`), `Plus Jakarta Sans` UI typography, and `JetBrains Mono` (`tabular-nums`) for academic metrics.
- **Resizable & Collapsible Left Sidebar**: Persistent left sidebar navigation ([SidebarContext.js](frontend/src/context/SidebarContext.js) and [Navbar.js](frontend/src/components/Navbar.js)) with desktop collapse/expand toggle, drag-to-resize handle (`220px`–`420px`, persisted in `localStorage`), mobile slide-over drawer, and URL-scoped single-section rendering for multi-part settings (`?section=...`).

---

## Technology Stack

- **Frontend**: React 18, React Router v6, Tailwind CSS v3, Axios, CKEditor 5 Classic, Anime.js
- **Backend**: Node.js, Express, MongoDB + Mongoose ODM, JWT (`jsonwebtoken`), `bcryptjs`, `multer`, `nodemailer`, `docxtemplater`, `pizzip`, `officegen`, `exceljs`
- **Testing**: Playwright E2E (`@playwright/test`), Jest / Supertest

---

## Project Structure

```text
Project-review-system/
├── backend/
│   ├── config/                # Database connection (db.js)
│   ├── controllers/           # Route handlers (admin, auth, guide, panel, student, etc.)
│   ├── guides/                # Template placeholder reference guides (DOCX/DOC)
│   ├── middleware/            # Auth, sessionProtection, authorize guards
│   ├── models/                # Mongoose schemas (User, Session, Programme, Team, Panel, Attendance, Mark, etc.)
│   ├── routes/                # Express routers mounted in server.js
│   ├── scripts/               # Seed, role, and maintenance CLI scripts
│   ├── test/                  # Backend integration tests
│   ├── uploads/templates/     # DOCX templates for official letters & claim forms
│   ├── .env.example           # Backend environment template
│   └── server.js              # Express entry point (default port 3626)
├── frontend/
│   ├── public/                # Static assets & HTML shell
│   ├── src/
│   │   ├── components/        # Role dashboards, settings, attendance, marking, schedules & UI primitives
│   │   ├── context/           # SidebarContext (open/close & adjustable sidebar width state)
│   │   ├── pages/             # Top-level page wrappers
│   │   ├── styles/            # Legacy form/module stylesheets
│   │   └── utils/             # Toast notification system (toast.js)
│   ├── tailwind.config.js
│   └── package.json
├── seed/                      # Sample CSV templates
├── tests/e2e/                 # Playwright end-to-end test specs & CSV fixtures
├── playwright.config.js
├── updateDB.cjs               # Database migration & default programme config helper
└── package.json               # Root orchestration & E2E scripts
```

---

## Setup & Local Development

### Prerequisites
- Node.js (v18+ recommended)
- MongoDB (local instance or MongoDB Atlas URI)

### 1. Install Dependencies
```bash
npm install
cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure Backend Environment
Copy `backend/.env.example` to `backend/.env` and populate your values:

```env
PORT=3626
MONGO_URI=mongodb://localhost:27017/project-review-system
JWT_SECRET=your-secret-key-here-change-in-production
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_USER=
SMTP_PASS=
SMTP_SECURE=true
ALLOWED_ORIGINS=http://localhost:3000,http://localhost:3001,http://localhost:3002
```

> **Note**: Optional frontend override `REACT_APP_SERVER_API_KEY` defaults to `http://localhost:3626`.

### 3. Run Servers
From the repository root:

```bash
# Terminal 1 — Backend API (port 3626)
npm run be

# Terminal 2 — React Frontend (port 3000)
npm run fe
```

Production frontend build check:
```bash
cd frontend
npm run build
```

---

## Available Scripts

### Root (`package.json`)
- `npm run be` — Start backend development server (`nodemon server.js`)
- `npm run fe` — Start React frontend dev server (`http://localhost:3000`)
- `npm run seed` — Run `backend/scripts/seedUsers.js`
- `npm run seed:clean` — Reset and seed clean sample data (`backend/scripts/resetAndSeedCleanData.js`)
- `npm run update` — Run `updateDB.cjs` config/index migration
- `npm run test:e2e` — Execute Playwright E2E suite headed
- `npm run test:sessions` — Run session lifecycle Playwright E2E spec

### Backend (`backend/package.json`)
- `npm start` / `npm run dev` — Run Express server on `PORT` (`3626`)
- `npm run setup-docs` / `npm run check-docs` — Set up or inspect DOCX template health
- `npm run setup-faculty` / `npm run set-primary-roles` / `npm run cleanup-roles` — Faculty multi-role utilities

---

## Further Documentation
- [Frontend Overview](frontend/README.md) — Frontend layout context, styling tokens, and component directories.
- [Faculty Multi-Role System](FACULTY_ROLES_UPDATE_SUMMARY.md) — Role-switching architecture across Guide, Coordinator, and Panel Member dashboards.
- [Document Template Guides](backend/guides/COMPLETE_PREPARATION_GUIDE.md) — Placeholder specifications for internal/external claim forms and chairman letters.
