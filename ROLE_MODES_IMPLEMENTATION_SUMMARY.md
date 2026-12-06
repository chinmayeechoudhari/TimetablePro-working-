# TimetablePro — Implementation Summary for Team Handover

**Branch:** `feature/role-based-modes` (branched from `main` at `653fdf3`)  
**Status:** Built, tested (`npm run build` + `137` backend `pytest` tests passing), and pushed to `origin/feature/role-based-modes`.

---

## 1. Role-Based Workspace Modes (Admin, Teacher, Student)

Implemented a hybrid (**Option C**) role-based access flow right from the **Landing Screen**, keeping the existing orbital visual theme while adding three frosted-glass workspace cards.

### Entry Flow & Passcodes (`LandingScreen.jsx` + `RoleContext.jsx`)
Clicking **Get started →** (or pressing `Enter`) opens the **Workspace Portal** with three role cards:

| Mode | Access / Verification | Default Demo PIN | Default Landing Route |
| :--- | :--- | :--- | :--- |
| **Administrator** | PIN-protected | `1234` | `/` (Dashboard) |
| **Faculty / Teacher** | Select faculty profile + PIN | `1111` | `/timetable` (My Timetable) |
| **Student Portal** | Select Department → Year → Division (no PIN) | *Open Access* | `/timetable` (Class Timetable) |

- Active role and scoped identity (`teacherId`/`teacherName` or `classId`/`department`/`yearOfStudy`/`division`) are stored in `RoleContext` + `sessionStorage`, so browser refreshes keep the current mode.
- A **Switch Mode** button + active role badge in the sidebar footer (`Navbar.jsx`) lets anyone return to the role selector at any time.

---

## 2. Permissions & Scoped Views by Mode

### A. Administrator Mode
- Full access to all 11 routes, `ChatBubble`, solver generation, draft versions, session locking, **Accept & Publish**, **Discard Draft**, and Academic Calendar management.

### B. Teacher Mode
- **Sidebar & Route Guard (`Navbar.jsx`, `App.jsx`):**
  - Visible pages: **My Timetable** (`/timetable`), **My Availability** (`/teacher-availability`), and **Academic Calendar** (`/calendar`).
  - Any attempt to visit Admin-only routes redirects cleanly to `/timetable`.
- **My Timetable (`TimetableGrid.jsx`):**
  - Displays **only published** semester timetable versions (unpublished solver drafts are hidden).
  - Automatically locked to the selected teacher's schedule (class/room/other-teacher view tabs and draft/publish controls are hidden).
  - Supports exporting the teacher's current view.
- **My Availability (`TeacherAvailabilityForm.jsx`):**
  - Locked to the logged-in teacher's profile (no dropdown to view or edit other teachers).
  - Slot availability updates save directly to the backend (`/teacher-availabilities`) so the next Admin solver run picks them up immediately.
- **Academic Calendar (`CalendarPage.jsx`, `UpcomingEventsModal.jsx`):**
  - Read-only view showing only **approved** events (pending/rejected events and all add/edit/approve/delete/import/term controls are hidden).

### C. Student Mode
- **Sidebar & Route Guard (`Navbar.jsx`, `App.jsx`):**
  - Visible pages: **Class Timetable** (`/timetable`) and **Academic Calendar** (`/calendar`).
  - Unauthorized routes redirect to `/timetable`.
- **Class Timetable (`TimetableGrid.jsx`):**
  - Displays **only published** semester timetable versions locked to the student's selected Department, Year, and Division.
  - Shows classroom/lab assignments, makeup badges, and approved holiday/exam indicators, plus **Export current view**.
- **Academic Calendar (`CalendarPage.jsx`, `UpcomingEventsModal.jsx`):**
  - Read-only view showing only **approved** holidays, exam dates, and college events.

---

## 3. Recent Enhancements Included from `main`
These recent UI & workflow improvements are also live in the codebase:
- **Academic Structure (`AcademicStructureV2.jsx`):** Unlocked editing of years and division counts on existing departments; updated department/legacy deletion popups to use the unified `ConfirmModal`.
- **Academic Calendar (`UpcomingEventsModal.jsx`, `CalendarPage.jsx`):** Added ability to edit calendar events **both before and after approval** via `PATCH /calendar/events/{event_id}`, and upgraded event deletion to use `ConfirmModal`.

---

## 4. Files Modified / Added on `feature/role-based-modes`
- `frontend/src/context/RoleContext.jsx` *(new)* — Role session state, `sessionStorage` persistence, and `ROLE_PINS`.
- `frontend/src/components/LandingScreen.jsx` — Orbital welcome screen + 3-card Workspace Portal (Admin, Teacher, Student).
- `frontend/src/components/Navbar.jsx` — Role-filtered sidebar links, active mode badge, and **Switch Mode** button.
- `frontend/src/App.jsx` — `RoleProvider`, `RoleGate` route guards, and role-based landing redirect.
- `frontend/src/components/TimetableGrid.jsx` — Published-only filtering and teacher/class scoping for Teacher & Student modes.
- `frontend/src/components/TeacherAvailabilityForm.jsx` — Scoped to logged-in teacher in Teacher mode with direct solver-ready saves.
- `frontend/src/components/CalendarPage.jsx` — Read-only approved-events mode for Teacher & Student.
- `frontend/src/components/UpcomingEventsModal.jsx` — `readOnly` support hiding approve/edit/delete actions for non-Admin users.

---

## 5. How to Pull & Test Locally
```bash
git fetch origin
git checkout feature/role-based-modes
git pull origin feature/role-based-modes
```
1. Start backend (`uvicorn app.main:app --reload`), Redis, Celery worker, and frontend (`npm run dev`).
2. Open `http://127.0.0.1:5173/` and click **Get started →**.
3. Test all 3 cards:
   - **Admin:** PIN `1234`
   - **Teacher:** Select any faculty + PIN `1111`
   - **Student:** Select Department, Year, and Division (no PIN)
4. Use **Switch Mode** in the bottom-left sidebar to switch between roles.
