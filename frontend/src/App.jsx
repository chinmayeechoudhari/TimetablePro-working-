import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import LandingScreen from './components/LandingScreen'
import StatusDashboard from './components/StatusDashboard.jsx'
import ChatBubble from './components/ChatBubble.jsx'
import { RoleProvider, useRole } from './context/RoleContext.jsx'

// Lazy-load non-dashboard routes to keep initial bundle small and fast
const RoomForm = lazy(() => import('./components/RoomForm.jsx'))
const TimeSlotForm = lazy(() => import('./components/TimeSlotForm.jsx'))
const TeacherAvailabilityForm = lazy(() => import('./components/TeacherAvailabilityForm.jsx'))
const GenerateTimetable = lazy(() => import('./components/GenerateTimetable.jsx'))
const TimetableGrid = lazy(() => import('./components/TimetableGrid.jsx'))
const ConstraintsPage = lazy(() => import('./pages/ConstraintsPage.jsx'))
const AcademicStructure = lazy(() => import('./components/AcademicStructureV2.jsx'))
const AcademicLegacyCleanup = lazy(() => import('./components/AcademicLegacyCleanup.jsx'))
const AcademicSubjects = lazy(() => import('./components/AcademicSubjects.jsx'))
const FacultyAssignments = lazy(() => import('./components/FacultyAssignments.jsx'))
const CalendarPage = lazy(() => import('./components/CalendarPage.jsx'))

import ErrorBoundary from './components/ErrorBoundary.jsx'
import RouteSkeleton from './components/RouteSkeleton.jsx'

function AcademicStructurePage() {
  return (
    <>
      <AcademicStructure />
      <AcademicLegacyCleanup />
    </>
  )
}

function RoleGate({ allowedRoles, children }) {
  const { role } = useRole()
  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/timetable" replace />
  }
  return children
}

function AppShell() {
  const { isAuthenticated, isAdmin, enterRole } = useRole()
  const navigate = useNavigate()

  function handleEnter(roleSession) {
    enterRole(roleSession)
    if (roleSession.role === 'teacher' || roleSession.role === 'student') {
      navigate('/timetable', { replace: true })
    } else {
      navigate('/', { replace: true })
    }
  }

  return (
    <>
      {!isAuthenticated && <LandingScreen onEnter={handleEnter} />}
      <div style={{ display: 'flex', height: '100vh', width: '100%', overflow: 'hidden', background: 'var(--bg-page)', fontFamily: "'Inter','Segoe UI',sans-serif", opacity: isAuthenticated ? 1 : 0, transition: 'opacity .4s ease' }}>
        <Navbar />
        <div className="app-main-scroll" style={{ flex: 1, height: '100vh', overflowY: 'auto', overflowX: 'hidden', background: 'var(--bg-page)' }}>
          <ErrorBoundary>
            <Suspense fallback={<RouteSkeleton />}>
              <Routes>
                <Route path="/" element={<RoleGate allowedRoles={['admin']}><StatusDashboard /></RoleGate>} />
                <Route path="/academic-structure" element={<RoleGate allowedRoles={['admin']}><AcademicStructurePage /></RoleGate>} />
                <Route path="/subjects" element={<RoleGate allowedRoles={['admin']}><AcademicSubjects /></RoleGate>} />
                <Route path="/faculty-assignments" element={<RoleGate allowedRoles={['admin']}><FacultyAssignments /></RoleGate>} />
                <Route path="/rooms" element={<RoleGate allowedRoles={['admin']}><RoomForm /></RoleGate>} />
                <Route path="/timeslots" element={<RoleGate allowedRoles={['admin']}><TimeSlotForm /></RoleGate>} />
                <Route path="/teacher-availability" element={<RoleGate allowedRoles={['admin', 'teacher']}><TeacherAvailabilityForm /></RoleGate>} />
                <Route path="/constraints" element={<RoleGate allowedRoles={['admin']}><ConstraintsPage /></RoleGate>} />
                <Route path="/generate" element={<RoleGate allowedRoles={['admin']}><GenerateTimetable /></RoleGate>} />
                <Route path="/timetable" element={<RoleGate allowedRoles={['admin', 'teacher', 'student']}><TimetableGrid /></RoleGate>} />
                <Route path="/calendar" element={<RoleGate allowedRoles={['admin', 'teacher', 'student']}><CalendarPage /></RoleGate>} />
                <Route path="*" element={<Navigate to={isAdmin ? '/' : '/timetable'} replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </div>
      </div>
      {isAdmin && <ChatBubble />}
    </>
  )
}

export default function App() {
  return (
    <RoleProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </RoleProvider>
  )
}
