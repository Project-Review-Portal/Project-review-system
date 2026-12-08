# Project Review System — Frontend

React 18 client application for the Academic Project Review & Viva Management Portal, styled with a Dark Midnight Navy & Cobalt Blue design system and backed by a collapsible, drag-resizable left sidebar navigation.

## Stack & Key Libraries

- **React** `18.2.0` (`react-router-dom` `^6.2.2`)
- **Styling**: Tailwind CSS `^3.2.7` + custom CSS variables & utility classes in `src/index.css`
- **HTTP Client**: Axios (`REACT_APP_SERVER_API_KEY`, defaults to `http://localhost:3626`)
- **Animations**: Anime.js `^4.5.0` & React Bits–inspired UI primitives (`src/components/ui/`)
- **Rich Text Editing**: CKEditor 5 (`@ckeditor/ckeditor5-react`, `@ckeditor/ckeditor5-build-classic`)
- **Icons**: Lucide React (`lucide-react`) & Heroicons (`@heroicons/react`)

## Visual Theme & Layout Architecture

- **Midnight Navy & Blue Palette** (`src/index.css`):
  - Canvas `#0B1120`, elevated cards `#111B2E`, recessed surfaces `#162238`
  - Cobalt Blue `#2563EB` & Sky Blue `#60A5FA` primary accents
  - Typography: `Plus Jakarta Sans` UI body & `JetBrains Mono` (`tabular-nums`) for scores/metrics
- **Collapsible & Drag-Resizable Left Sidebar** (`src/context/SidebarContext.js`, `src/components/Navbar.js`):
  - Desktop sidebar can be opened/closed cleanly and resized smoothly between `220px` and `420px` (persisted in `localStorage`)
  - Responsive mobile slide-over drawer
  - Includes Admin **Global Management** links (`?section=faculty` and `?section=programmes`) directly in the left navigation
  - Includes a **Switch Role** button routing back to `/role-selection` for multi-role faculty
- **Isolated Sub-Section Navigation**:
  - Top-to-bottom expandable subsections and isolated `?section=` routing across `AdminSettings.js`, `GlobalManagement.js`, and `MaterialsTab.js` so only the active section is rendered

## Directory Structure

```text
frontend/src/
├── components/
│   ├── admin/           # Admin dashboard, Global Management, Settings, Panels, Student Management
│   ├── coordinator/     # Coordinator Dashboard, Attendance, Viva Panel Formation, Faculty Registration, Letters
│   │   └── materials/   # Session & review material uploads (MaterialsTab)
│   ├── guide/           # Guide Dashboard, My Teams, Team Attendance, Requests, Marking, Final Reports
│   ├── panel/           # Panel Dashboard, Assigned Teams, Review Schedules, Panel Marking
│   ├── student/         # Student Dashboard, Team Invites, Guide Requests, Attendance, Final Reports
│   ├── ui/              # Shared themed UI primitives
│   ├── Login.js         # Authentication screen
│   ├── Navbar.js        # Persistent collapsible/resizable left sidebar
│   ├── RoleSelection.js # Session -> Role & Programme -> Panel multi-step selector
│   └── ...
├── context/
│   └── SidebarContext.js
├── pages/
│   └── GuideDashboard.js
├── styles/
└── utils/
    └── toast.js
```

## Environment Configuration

Create `frontend/.env` when overriding the backend URL:

```env
REACT_APP_SERVER_API_KEY=http://localhost:3626
```

## Available Scripts

Run from `frontend/` (or use the root scripts `npm run fe` / `npm run test:e2e`):

| Script | Command | Description |
| :--- | :--- | :--- |
| `npm start` | `react-scripts start` | Starts the development server on `http://localhost:3000` |
| `npm run build` | `react-scripts build` | Builds the optimized production bundle into `frontend/build/` |
| `npm test` | `react-scripts test` | Launches the interactive test runner |
