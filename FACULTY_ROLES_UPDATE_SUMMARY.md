# Faculty Role Architecture & Navigation Summary

## Overview

Faculty accounts support multiple roles across academic sessions and programmes (such as **Guide**, **Panel Member**, **Coordinator**, and **Assistant Coordinator**). Rather than binding a single fixed workspace per login, faculty users sign in and select their active session, programme, role, and panel assignment on demand.

## Authentication & Role Selection Flow

1. **Login (`Login.js`)**: Authenticates credentials via JWT and routes faculty users to `/role-selection`.
2. **Multi-Step Role Selector (`RoleSelection.js`)**:
   - **Step 1 — Session Selection**: Choose the active academic review session.
   - **Step 2 — Role & Programme Selection**: Choose a role (`guide`, `panel`, `coordinator`, or `assistant_coordinator`) within the assigned programme.
   - **Step 3 — Multi-Panel Selection**: When a faculty user or coordinator belongs to multiple panels in the session, select the target panel context before entering the dashboard. *(A legacy `FacultyDashboard.js` component also remains as a fallback route.)*
3. **In-Session Role Switching (`Navbar.js`)**:
   - The collapsible and drag-resizable **Left Sidebar** renders a **Switch Role** control that routes back to `/role-selection` so faculty can change sessions, programmes, or roles without signing out.

## Frontend Role Modules

- **Role Selection & Navigation**:
  - `RoleSelection.js` — Session, role/programme, and panel selection workflow
  - `Navbar.js` + `SidebarContext.js` — Persistent collapsible/resizable left sidebar with role-scoped menus and **Switch Role**
- **Guide Workspace (`components/guide/`)**:
  - `GuideDashboardHome.js` — **Guide Dashboard** home overview (team formation & guide selection windows)
  - `GuideMyTeams.js` — Supervised student project teams
  - `GuideTeamAttendance.js` — Weekly project hour logging & attendance status
  - `GuideRequestManagementForGuide.js` — Accept/decline incoming student team guide requests
  - `GuideReview.js` & `GuideMarking.js` — Team review evaluation and marking
  - `GuideAnnouncements.js` & `FinalReports.js` — Announcements and final document uploads
- **Panel Member Workspace (`components/panel/`)**:
  - `PanelDashboard.js` — Panel evaluation overview
  - `PanelAssignedTeams.js` — Assigned teams for viva/review evaluation
  - `PanelReviewSchedules.js` — Scheduled review dates, venues, and timeslots
  - `PanelMarking.js` — Panel rubric scoring
  - `GuideUploadAttendance.js` — Attendance capture during panel sessions
- **Coordinator & Assistant Coordinator Workspace (`components/coordinator/`)**:
  - `CoordinatorDashboard.js` — Programme & session overview
  - `CoordinatorProjectAttendance.js` — Project attendance oversight and coordinator benchmarks
  - `CoordinatorAssignedTeams.js` — Team and guide assignment management
  - `CoordinatorReviewSchedule.js` — Review schedule configuration
  - `CoordinatorVivaPanelFormation.js` — Viva panel creation and member allocation
  - `CoordinatorMarkingScheme.js` — Review criteria and marking scheme setup
  - `MaterialsTab.js` — Coordinator review materials & instruction resources
  - `CoordinatorLetterLiveEditorCK.js` — Live CKEditor document/letter generation
  - `CoordinatorRegistration.js` — **Faculty Registration** workflow in the left sidebar
  - `CoordinatorInstructionTemplate.js` — Instruction templates for project phases

## Backend Maintenance & Role Scripts

Run from `backend/` (`backend/package.json`):

| Script | Command | Purpose |
| :--- | :--- | :--- |
| `npm run setup-faculty` | `node scripts/setupFacultyMembers.js` | Initialize faculty accounts and baseline assignments |
| `npm run set-primary-roles` | `node scripts/setPrimaryRoles.js` | Assign primary roles across faculty profiles |
| `npm run update-faculty-roles` | `node scripts/updateFacultyRoles.js` | Synchronize updated faculty role assignments |
| `npm run cleanup-roles` | `node scripts/cleanupFacultyRoles.js` | Audit and clean redundant role entries |
| `npm run create-faculty` | `node scripts/createTestFaculty.js` | Provision test faculty accounts for development |
