import { useState, useEffect, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { Calendar, Layers } from 'lucide-react'
import { API_BASE } from '../lib/config'
import { ROLE_PINS } from '../context/RoleContext'
import StudentDivisionPicker from './StudentDivisionPicker'

/* ─── Floating Icon Bubble on Orbit with Interactive Cursor Reaction ─── */
function OrbitBubble({ icon, xFactor, yFactor, orbitVar = 'var(--orbit-r2)', delay = 0, duration = '5s', mousePos }) {
  const [visible, setVisible] = useState(false)
  const bubbleRef = useRef(null)
  const [offset, setOffset] = useState({ x: 0, y: 0 })

  useEffect(() => {
    const t = setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(t)
  }, [delay])

  useEffect(() => {
    if (mousePos.x === null || !bubbleRef.current) {
      setOffset({ x: 0, y: 0 })
      return
    }
    const rect = bubbleRef.current.getBoundingClientRect()
    const bubbleX = rect.left + rect.width / 2
    const bubbleY = rect.top + rect.height / 2

    const dx = mousePos.x - bubbleX
    const dy = mousePos.y - bubbleY
    const dist = Math.sqrt(dx * dx + dy * dy)
    const threshold = 220

    if (dist < threshold && dist > 0) {
      const force = Math.pow(1 - dist / threshold, 1.5)
      setOffset({
        x: -(dx / dist) * force * 26,
        y: -(dy / dist) * force * 26,
      })
    } else {
      setOffset({ x: 0, y: 0 })
    }
  }, [mousePos])

  return (
    <div
      ref={bubbleRef}
      className="orbit-bubble-wrapper"
      style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        width: 54,
        height: 54,
        borderRadius: '50%',
        background: 'rgba(255, 255, 255, 0.92)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        boxShadow: '0 8px 28px rgba(100, 130, 220, 0.18), 0 2px 8px rgba(100, 130, 220, 0.12)',
        border: '1.5px solid rgba(255, 255, 255, 0.98)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 4,
        opacity: visible ? 1 : 0,
        transform: `translate(calc(-50% + ${xFactor} * ${orbitVar} + ${offset.x}px), calc(-50% + ${yFactor} * ${orbitVar} + ${offset.y}px)) scale(${visible ? 1 : 0.6})`,
        transition: 'opacity 0.7s ease, transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)',
        cursor: 'pointer',
      }}
    >
      <div style={{
        animation: visible ? `ultra-float ${duration} cubic-bezier(0.42, 0, 0.58, 1) infinite` : 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
      }}>
        {icon}
      </div>
    </div>
  )
}

/* ─── Dot Grid ───────────────────────────────────────────────── */
function DotGrid({ style }) {
  return (
    <div style={{
      position: 'absolute',
      display: 'grid',
      gridTemplateColumns: 'repeat(5, 7px)',
      gap: 6,
      pointerEvents: 'none',
      ...style
    }}>
      {Array.from({ length: 25 }).map((_, i) => (
        <div key={i} style={{ width: 3, height: 3, borderRadius: '50%', background: 'rgba(140, 160, 210, 0.35)' }} />
      ))}
    </div>
  )
}

/* ─── Corner Decorative Wave Lines ───────────────────────────── */
function WaveLines({ style }) {
  return (
    <svg viewBox="0 0 350 250" fill="none" xmlns="http://www.w3.org/2000/svg"
      style={{ position: 'absolute', pointerEvents: 'none', ...style }}>
      <path d="M10 230 Q100 40 220 120 Q280 170 340 50"
        stroke="rgba(160, 185, 240, 0.28)" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M0 190 Q120 20 230 140 Q290 190 350 70"
        stroke="rgba(160, 185, 240, 0.16)" strokeWidth="1" strokeLinecap="round" />
      <path d="M20 250 Q80 70 200 100 Q260 140 330 30"
        stroke="rgba(160, 185, 240, 0.1)" strokeWidth="1" strokeLinecap="round" />
    </svg>
  )
}

/* ─── Icons ──────────────────────────────────────────────────── */
const CalendarIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="4" width="18" height="17" rx="3" stroke="#3B82F6" strokeWidth="1.8"/>
    <path d="M3 9h18" stroke="#3B82F6" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M8 2v4M16 2v4" stroke="#3B82F6" strokeWidth="1.8" strokeLinecap="round"/>
    <rect x="7" y="13" width="2" height="2" rx=".4" fill="#3B82F6"/>
    <rect x="11" y="13" width="2" height="2" rx=".4" fill="#3B82F6"/>
    <rect x="15" y="13" width="2" height="2" rx=".4" fill="#3B82F6"/>
    <rect x="7" y="17" width="2" height="2" rx=".4" fill="#3B82F6"/>
    <rect x="11" y="17" width="2" height="2" rx=".4" fill="#3B82F6"/>
  </svg>
)

const ClockIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="9" stroke="#8B5CF6" strokeWidth="1.8"/>
    <path d="M12 7v5l3 3" stroke="#8B5CF6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

const GridIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="3" width="18" height="18" rx="2.5" stroke="#10B981" strokeWidth="1.8"/>
    <path d="M3 9h18M3 15h18M9 3v18M15 3v18" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round"/>
  </svg>
)

const GradCapIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
    <path d="M12 4L2 9l10 5 10-5-10-5z" stroke="#3B82F6" strokeWidth="1.8" strokeLinejoin="round"/>
    <path d="M6 11.5V17c0 0 2 2.5 6 2.5S18 17 18 17v-5.5" stroke="#3B82F6" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M22 9v5" stroke="#3B82F6" strokeWidth="1.8" strokeLinecap="round"/>
  </svg>
)

const LogoIcon = () => (
  <svg width="26" height="26" viewBox="0 0 32 32" fill="none">
    <rect x="2" y="5" width="26" height="24" rx="3.5" fill="white" fillOpacity="0.25"/>
    <rect x="2" y="5" width="26" height="24" rx="3.5" stroke="white" strokeWidth="1.5"/>
    <path d="M2 12h26" stroke="white" strokeWidth="1.5"/>
    <path d="M10 2v6M22 2v6" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    <rect x="7" y="17" width="4" height="3.5" rx="0.8" fill="white"/>
    <rect x="14" y="17" width="4" height="3.5" rx="0.8" fill="white"/>
    <rect x="21" y="17" width="4" height="3.5" rx="0.8" fill="white"/>
    <rect x="7" y="23" width="4" height="3" rx="0.8" fill="white" fillOpacity="0.7"/>
    <rect x="14" y="23" width="4" height="3" rx="0.8" fill="white" fillOpacity="0.7"/>
  </svg>
)

const AdminBadgeIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
)

const TeacherBadgeIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
)

const StudentBadgeIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
    <path d="M6 12v5c0 2 6 3 6 3s6-1 6-3v-5" />
  </svg>
)

const yearLabel = y => ({ 1: '1st Year', 2: '2nd Year', 3: '3rd Year', 4: '4th Year' }[y] || `${y}th Year`)

function getInitials(name) {
  const cleaned = String(name || '').replace(/^(dr\.?|prof\.?|mr\.?|ms\.?|mrs\.?)\s+/i, '').trim()
  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'FC'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function parseClassFallback(name) {
  const m = String(name || '').match(/^(.+?)\s+(\d+)(?:st|nd|rd|th)\s+Year\s+[-–]\s+(\S+)$/i)
  if (m) return { department: m[1].trim(), year_of_study: parseInt(m[2], 10), division: m[3].trim() }
  return { department: '', year_of_study: null, division: '' }
}

export default function LandingScreen({ onEnter }) {
  const [visible, setVisible] = useState(false)
  const [btnVisible, setBtnVisible] = useState(false)
  const [step, setStep] = useState('welcome') // 'welcome' | 'roles'
  const [exiting, setExiting] = useState(false)
  const [mousePos, setMousePos] = useState({ x: null, y: null })
  const [isCenterHovered, setIsCenterHovered] = useState(false)

  // Role selection & auth state
  const [selectedRole, setSelectedRole] = useState(null) // 'admin' | 'teacher' | 'student' | null
  const [pin, setPin] = useState('')
  const [authError, setAuthError] = useState('')
  const [shakeCard, setShakeCard] = useState(false)

  // Directory data for Teacher & Student selectors
  const [teachers, setTeachers] = useState([])
  const [teacherSearch, setTeacherSearch] = useState('')
  const [selectedTeacherId, setSelectedTeacherId] = useState('')
  const [classes, setClasses] = useState([])
  const [selectedDept, setSelectedDept] = useState('')
  const [selectedYear, setSelectedYear] = useState('')
  const [selectedClassId, setSelectedClassId] = useState('')
  const [loadingDirectory, setLoadingDirectory] = useState(false)

  useEffect(() => {
    const t1 = setTimeout(() => setVisible(true), 150)
    const t2 = setTimeout(() => setBtnVisible(true), 750)
    return () => { clearTimeout(t1); clearTimeout(t2) }
  }, [])

  // Fetch teachers and classes when entering role selection
  useEffect(() => {
    if (step !== 'roles') return
    let alive = true
    setLoadingDirectory(true)
    Promise.allSettled([
      axios.get(`${API_BASE}/teachers`),
      axios.get(`${API_BASE}/classes`),
      axios.get(`${API_BASE}/academic-structure`),
    ]).then(([tRes, cRes, sRes]) => {
      if (!alive) return
      if (tRes.status === 'fulfilled') {
        const list = (tRes.value.data || []).sort((a, b) => a.teacher_name.localeCompare(b.teacher_name))
        setTeachers(list)
        if (list.length > 0 && !selectedTeacherId) setSelectedTeacherId(String(list[0].teacher_id))
      }

      const structMap = new Map()
      if (sRes.status === 'fulfilled') {
        for (const group of sRes.value.data?.groups || []) {
          for (const div of group.divisions || []) {
            structMap.set(Number(div.class_id), {
              department: group.department,
              year_of_study: group.year_of_study,
              division: div.division_name,
            })
          }
        }
      }

      if (cRes.status === 'fulfilled') {
        const rawClasses = cRes.value.data || []
        const enriched = rawClasses.map(c => {
          const meta = structMap.get(Number(c.class_id)) || parseClassFallback(c.class_name)
          return { ...c, ...meta }
        })
        setClasses(enriched)
      }
    }).finally(() => {
      if (alive) setLoadingDirectory(false)
    })
    return () => { alive = false }
  }, [step])

  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Enter' && step === 'welcome') {
        setStep('roles')
      } else if (e.key === 'Escape' && selectedRole) {
        setSelectedRole(null)
        setAuthError('')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, selectedRole])

  // Cascading student options
  const departments = useMemo(() => {
    const set = new Set(classes.map(c => c.department).filter(Boolean))
    return Array.from(set).sort()
  }, [classes])

  const yearsForDept = useMemo(() => {
    const filtered = selectedDept ? classes.filter(c => c.department === selectedDept) : classes
    const set = new Set(filtered.map(c => c.year_of_study).filter(Boolean))
    return Array.from(set).sort((a, b) => a - b)
  }, [classes, selectedDept])

  function handleMouseMove(e) {
    setMousePos({ x: e.clientX, y: e.clientY })
    const centerX = window.innerWidth / 2
    const centerY = window.innerHeight / 2
    const dx = e.clientX - centerX
    const dy = e.clientY - centerY
    setIsCenterHovered(Math.sqrt(dx * dx + dy * dy) < 185)
  }

  function triggerShake(msg) {
    setAuthError(msg)
    setShakeCard(true)
    setTimeout(() => setShakeCard(false), 450)
  }

  function finalizeEnter(sessionPayload) {
    if (exiting) return
    setExiting(true)
    setTimeout(() => onEnter(sessionPayload), 500)
  }

  function handleRoleSubmit(e) {
    e.preventDefault()
    setAuthError('')

    if (selectedRole === 'admin') {
      if (pin.trim() !== ROLE_PINS.admin) {
        return triggerShake('Incorrect Admin PIN. Please try again.')
      }
      finalizeEnter({ role: 'admin', label: 'Administrator' })
      return
    }

    if (selectedRole === 'teacher') {
      if (!selectedTeacherId) {
        return triggerShake('Please select your faculty profile.')
      }
      if (pin.trim() !== ROLE_PINS.teacher) {
        return triggerShake('Incorrect Teacher PIN. Please try again.')
      }
      const teacher = teachers.find(t => String(t.teacher_id) === String(selectedTeacherId))
      finalizeEnter({
        role: 'teacher',
        teacherId: Number(selectedTeacherId),
        teacherName: teacher?.teacher_name || 'Faculty',
        label: teacher?.teacher_name || 'Teacher',
      })
      return
    }

    if (selectedRole === 'student') {
      if (!selectedClassId) {
        return triggerShake('Please select your class / division.')
      }
      const cls = classes.find(c => String(c.class_id) === String(selectedClassId))
      finalizeEnter({
        role: 'student',
        classId: Number(selectedClassId),
        className: cls?.class_name || '',
        department: cls?.department || selectedDept,
        yearOfStudy: cls?.year_of_study || (selectedYear ? Number(selectedYear) : null),
        division: cls?.division || '',
        label: cls?.class_name || `${selectedDept} ${yearLabel(selectedYear)}`,
      })
    }
  }

  function selectCard(roleKey) {
    setSelectedRole(roleKey)
    setPin('')
    setAuthError('')
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap');

        :root {
          --orbit-r1: clamp(170px, 20vw, 220px);
          --orbit-r2: clamp(235px, 28vw, 325px);
          --orbit-r3: clamp(310px, 37vw, 430px);
          --orbit-r4: clamp(390px, 46vw, 540px);
        }

        @keyframes ultra-float {
          0%, 100% { transform: translate3d(0, 0px, 0) scale(1); }
          50% { transform: translate3d(0, -9px, 0) scale(1.04); }
        }

        @keyframes blob-drift {
          0%, 100% { transform: translate(0,0) scale(1); }
          50% { transform: translate(25px, -15px) scale(1.05); }
        }

        @keyframes roleFadeUp {
          from { opacity: 0; transform: translateY(18px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        @keyframes cardShake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-7px); }
          40% { transform: translateX(7px); }
          60% { transform: translateX(-5px); }
          80% { transform: translateX(5px); }
        }

        .orbit-bubble-wrapper:hover {
          box-shadow: 0 12px 36px rgba(59, 130, 246, 0.28), 0 4px 12px rgba(59, 130, 246, 0.18) !important;
          border-color: rgba(255, 255, 255, 1) !important;
        }

        .landing-btn {
          transition: transform 0.18s ease, box-shadow 0.18s ease, background 0.18s ease !important;
        }
        .landing-btn:hover {
          transform: scale(1.05) !important;
          box-shadow: 0 12px 32px rgba(37,99,235,0.4) !important;
          background: #1d4ed8 !important;
        }
        .landing-btn:active {
          transform: scale(0.97) !important;
        }

        .role-portal-wrap {
          position: relative;
          z-index: 10;
          width: 100%;
          max-width: 1080px;
          margin: 0 auto;
          padding: 28px 24px;
          display: flex;
          flex-direction: column;
          align-items: center;
          animation: roleFadeUp 0.45s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        .role-cards-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          align-items: start;
          gap: 22px;
          width: 100%;
          margin-top: 28px;
        }

        @media (max-width: 860px) {
          .role-cards-grid {
            grid-template-columns: 1fr;
            max-width: 440px;
          }
        }

        .role-card {
          position: relative;
          background: rgba(255, 255, 255, 0.88);
          backdrop-filter: blur(22px);
          -webkit-backdrop-filter: blur(22px);
          border-radius: 26px;
          border: 1.5px solid rgba(255, 255, 255, 0.96);
          box-shadow: 0 18px 44px rgba(30, 58, 138, 0.1), 0 2px 10px rgba(30, 58, 138, 0.05);
          padding: 30px 24px 26px;
          display: flex;
          flex-direction: column;
          cursor: pointer;
          transition: transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.24s ease, border-color 0.24s ease, background 0.24s ease;
          overflow: hidden;
          text-align: center;
        }

        .role-card:hover {
          transform: translateY(-6px);
          background: rgba(255, 255, 255, 0.96);
          box-shadow: 0 24px 52px rgba(37, 99, 235, 0.16), 0 4px 12px rgba(37, 99, 235, 0.08);
        }

        .role-card.active {
          background: #ffffff;
          transform: translateY(-4px);
          box-shadow: 0 26px 60px rgba(37, 99, 235, 0.22), 0 0 0 2px var(--role-accent);
          border-color: var(--role-accent);
        }

        .role-card.student-card.active {
          overflow: visible;
          z-index: 25;
          box-shadow: 0 26px 60px rgba(5, 150, 105, 0.18), 0 0 0 2px var(--role-accent);
        }

        .role-card.shake {
          animation: cardShake 0.42s ease;
        }

        .role-card-accent-bar {
          position: absolute;
          top: 0;
          left: 0;
          right: 0;
          height: 4px;
          border-radius: 22px 22px 0 0;
          background: var(--role-gradient);
        }

        .role-icon-select-wrap {
          position: relative;
          display: flex;
          align-items: center;
          margin-top: 5px;
        }

        .role-icon-select-icon {
          position: absolute;
          left: 11px;
          color: #475569;
          pointer-events: none;
          display: flex;
        }

        .role-icon-select-wrap .role-select {
          padding-left: 34px;
          background: #ffffff;
        }

        .role-avatar-wrap {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          margin-bottom: 14px;
        }

        .role-avatar-ring {
          width: 92px;
          height: 92px;
          border-radius: 50%;
          padding: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--role-soft-bg);
          border: 1.5px solid var(--role-soft-border);
          box-shadow: 0 10px 26px -6px var(--role-shadow);
          transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.25s ease;
        }

        .role-card:hover .role-avatar-ring,
        .role-card.active .role-avatar-ring {
          transform: scale(1.07);
          box-shadow: 0 14px 32px -4px var(--role-shadow);
        }

        .role-avatar-circle {
          width: 100%;
          height: 100%;
          border-radius: 50%;
          background: var(--role-gradient);
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.35);
        }

        .role-avatar-circle svg {
          width: 30px;
          height: 30px;
        }

        .role-cta-pill {
          margin-top: 18px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          align-self: center;
          padding: 8px 18px;
          border-radius: 999px;
          font-size: 12.5px;
          font-weight: 700;
          color: var(--role-accent);
          background: var(--role-soft-bg);
          border: 1px solid var(--role-soft-border);
          transition: background 0.18s ease, color 0.18s ease, transform 0.18s ease;
        }

        .role-card:hover .role-cta-pill {
          background: var(--role-gradient);
          color: #ffffff;
          border-color: transparent;
        }

        .role-pill {
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.03em;
          padding: 4px 11px;
          border-radius: 999px;
          background: var(--role-soft-bg);
          color: var(--role-accent);
          border: 1px solid var(--role-soft-border);
        }

        .role-form-panel {
          margin-top: 18px;
          padding-top: 16px;
          border-top: 1px solid #e2e8f0;
          display: flex;
          flex-direction: column;
          gap: 11px;
          text-align: left;
          animation: roleFadeUp 0.25s ease forwards;
        }

        .role-input, .role-select {
          display: block;
          width: 100%;
          box-sizing: border-box;
          border: 1.5px solid #dbe2ea;
          border-radius: 10px;
          padding: 9px 12px;
          font-size: 13px;
          font-weight: 500;
          color: #0f172a;
          background: #f8fafc;
          outline: none;
          transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
          font-family: inherit;
        }

        .role-input:focus, .role-select:focus {
          border-color: var(--role-accent);
          background: #ffffff;
          box-shadow: 0 0 0 3px var(--role-soft-bg);
        }

        .role-passcode-box {
          padding: 14px 16px;
          border-radius: 14px;
          background: var(--role-soft-bg);
          border: 1.5px solid var(--role-soft-border);
          display: flex;
          flex-direction: column;
          gap: 9px;
        }

        .role-passcode-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .role-passcode-title {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: var(--role-accent);
        }

        .role-passcode-hint {
          font-size: 11px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 999px;
          background: #ffffff;
          color: var(--role-accent);
          border: 1px solid var(--role-soft-border);
        }

        .role-pin-input {
          display: block;
          width: 100%;
          box-sizing: border-box;
          border: 2px solid var(--role-accent);
          border-radius: 11px;
          padding: 12px 14px;
          font-size: 17px;
          font-weight: 800;
          letter-spacing: 0.25em;
          text-align: center;
          color: #0f172a;
          background: #ffffff;
          outline: none;
          box-shadow: 0 4px 14px -4px var(--role-shadow);
          transition: box-shadow 0.15s ease, transform 0.12s ease;
          font-family: inherit;
        }

        .role-pin-input::placeholder {
          font-size: 13px;
          font-weight: 600;
          letter-spacing: 0.04em;
          color: #94a3b8;
        }

        .role-pin-input:focus {
          box-shadow: 0 0 0 4px var(--role-soft-bg), 0 6px 18px -4px var(--role-shadow);
        }

        .role-submit-btn {
          width: 100%;
          border: none;
          border-radius: 11px;
          padding: 11px 16px;
          background: var(--role-gradient);
          color: #ffffff;
          font-size: 13.5px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 8px 20px -4px var(--role-shadow);
          transition: transform 0.15s ease, filter 0.15s ease;
          font-family: inherit;
        }

        .role-submit-btn:hover {
          transform: translateY(-1px);
          filter: brightness(1.06);
        }

        .role-submit-btn:active {
          transform: translateY(0);
        }

        .teacher-picker-wrap {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }

        .teacher-search-box {
          position: relative;
          display: flex;
          align-items: center;
        }

        .teacher-search-icon {
          position: absolute;
          left: 10px;
          color: #94a3b8;
          pointer-events: none;
          display: flex;
        }

        .teacher-search-input {
          width: 100%;
          box-sizing: border-box;
          border: 1.5px solid #dbe2ea;
          border-radius: 10px;
          padding: 8px 28px 8px 31px;
          font-size: 12.5px;
          font-weight: 500;
          color: #0f172a;
          background: #f8fafc;
          outline: none;
          font-family: inherit;
          transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
        }

        .teacher-search-input:focus {
          border-color: #7c3aed;
          background: #ffffff;
          box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.1);
        }

        .teacher-search-clear {
          position: absolute;
          right: 8px;
          border: none;
          background: transparent;
          color: #94a3b8;
          font-size: 12px;
          cursor: pointer;
          padding: 2px 4px;
        }

        .teacher-list-scroll {
          max-height: 162px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 4px;
          border-radius: 12px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
        }

        .teacher-list-scroll::-webkit-scrollbar {
          width: 5px;
        }
        .teacher-list-scroll::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 999px;
        }

        .teacher-item-btn {
          width: 100%;
          border: 1px solid transparent;
          border-radius: 9px;
          padding: 6px 9px;
          background: #ffffff;
          display: flex;
          align-items: center;
          gap: 9px;
          cursor: pointer;
          text-align: left;
          font-family: inherit;
          transition: background 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
        }

        .teacher-item-btn:hover {
          background: #f5f3ff;
          border-color: #ddd6fe;
        }

        .teacher-item-btn.selected {
          background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 100%);
          border-color: #7c3aed;
          box-shadow: 0 2px 8px rgba(124, 58, 237, 0.14);
        }

        .teacher-item-avatar {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          background: linear-gradient(135deg, #ede9fe, #ddd6fe);
          color: #6d28d9;
          font-size: 11px;
          font-weight: 800;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .teacher-item-btn.selected .teacher-item-avatar {
          background: linear-gradient(135deg, #6d28d9, #8b5cf6);
          color: #ffffff;
        }

        .teacher-item-name {
          flex: 1;
          font-size: 12.5px;
          font-weight: 600;
          color: #1e293b;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .teacher-item-btn.selected .teacher-item-name {
          color: #4c1d95;
          font-weight: 700;
        }

        /* ── Centered Role Entry Modal ── */
        .role-modal-overlay {
          position: fixed;
          inset: 0;
          z-index: 10050;
          background: rgba(15, 23, 42, 0.32);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          animation: roleFadeUp 0.2s ease forwards;
        }

        .role-modal-box {
          position: relative;
          width: 100%;
          max-width: 520px;
          max-height: 90vh;
          overflow-y: auto;
          background: #ffffff;
          border-radius: 26px;
          border: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 0 30px 70px -15px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.8);
          padding: 28px 28px 26px;
          animation: roleFadeUp 0.24s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }

        .role-modal-box.wide {
          max-width: 620px;
        }

        .role-modal-box.shake {
          animation: cardShake 0.42s ease;
        }

        .role-modal-close {
          position: absolute;
          top: 16px;
          right: 16px;
          width: 34px;
          height: 34px;
          border-radius: 10px;
          border: 1px solid #e2e8f0;
          background: #f8fafc;
          color: #64748b;
          font-size: 16px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.15s ease;
        }

        .role-modal-close:hover {
          background: #e2e8f0;
          color: #0f172a;
        }

        .teacher-modal-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
          max-height: 220px;
          overflow-y: auto;
          padding: 6px;
          border-radius: 14px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
        }

        @media (max-width: 560px) {
          .teacher-modal-grid {
            grid-template-columns: 1fr;
          }
        }

        .teacher-modal-grid::-webkit-scrollbar {
          width: 6px;
        }
        .teacher-modal-grid::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 999px;
        }
      `}</style>

      <div
        onClick={() => { if (step === 'welcome') setStep('roles') }}
        onMouseMove={handleMouseMove}
        style={{
          position: 'fixed',
          inset: 0,
          fontFamily: "'Inter', 'Segoe UI', sans-serif",
          opacity: exiting ? 0 : 1,
          transition: 'opacity 0.55s ease',
          zIndex: 9999,
          overflowY: step === 'roles' ? 'auto' : 'hidden',
          overflowX: 'hidden',
          userSelect: 'none',
          cursor: 'default',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Gradient Background */}
        <div style={{
          position: 'fixed', inset: 0,
          background: 'linear-gradient(135deg, #d8e6fd 0%, #e8f0fe 30%, #f4f7ff 60%, #eaf0fe 100%)',
          zIndex: 0,
        }} />

        {/* Soft Blue Cloud Blobs */}
        <div style={{
          position: 'fixed', top: '-10%', right: '-5%',
          width: '45vw', height: '45vw', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(175, 205, 255, 0.55) 0%, transparent 70%)',
          animation: 'blob-drift 14s ease-in-out infinite',
          filter: 'blur(4px)', zIndex: 0, pointerEvents: 'none',
        }} />

        <div style={{
          position: 'fixed', bottom: '-8%', left: '-6%',
          width: '40vw', height: '40vw', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(160, 195, 255, 0.45) 0%, transparent 70%)',
          animation: 'blob-drift 18s ease-in-out infinite reverse',
          filter: 'blur(4px)', zIndex: 0, pointerEvents: 'none',
        }} />

        {/* Corner Decorative Waves */}
        <WaveLines style={{ left: '-1%', top: '5%', width: 340, opacity: visible ? 0.85 : 0, transition: 'opacity 1s ease 0.4s' }} />
        <WaveLines style={{ right: '-1%', bottom: '4%', width: 320, opacity: visible ? 0.85 : 0, transition: 'opacity 1s ease 0.6s', transform: 'rotate(180deg)' }} />

        {/* Dot Grids */}
        <DotGrid style={{ left: '3%', top: '35%', opacity: visible ? 1 : 0, transition: 'opacity 1s ease 0.5s', zIndex: 1 }} />
        <DotGrid style={{ right: '3%', top: '40%', opacity: visible ? 1 : 0, transition: 'opacity 1s ease 0.7s', zIndex: 1 }} />

        {/* Scattered Accent Dots */}
        {[
          { top: '25%', left: '15%', color: 'rgba(59, 130, 246, 0.5)', size: 7 },
          { top: '36%', right: '15%', color: 'rgba(139, 92, 246, 0.45)', size: 6 },
          { bottom: '26%', right: '17%', color: 'rgba(139, 92, 246, 0.4)', size: 9 },
          { bottom: '33%', left: '13%', color: 'rgba(16, 185, 129, 0.55)', size: 7 },
        ].map((d, i) => (
          <div key={i} style={{
            position: 'fixed', borderRadius: '50%',
            width: d.size, height: d.size, background: d.color,
            top: d.top, left: d.left, right: d.right, bottom: d.bottom,
            zIndex: 1, pointerEvents: 'none',
          }} />
        ))}

        {/* ── CONCENTRIC ORBIT RINGS (subtle backdrop in roles step) ── */}
        <div style={{
          position: 'fixed', inset: 0, pointerEvents: 'none',
          opacity: step === 'roles' ? 0.45 : 1,
          transition: 'opacity 0.5s ease',
          zIndex: 1,
        }}>
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            width: 'calc(2 * var(--orbit-r1))', height: 'calc(2 * var(--orbit-r1))',
            borderRadius: '50%', border: '1.5px solid rgba(185, 205, 245, 0.45)',
            transform: 'translate(-50%, -50%)',
            opacity: visible ? 1 : 0, transition: 'opacity 1s ease 0.2s',
          }} />
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            width: 'calc(2 * var(--orbit-r2))', height: 'calc(2 * var(--orbit-r2))',
            borderRadius: '50%', border: '1.5px solid rgba(180, 205, 245, 0.65)',
            transform: 'translate(-50%, -50%)',
            opacity: visible ? 1 : 0, transition: 'opacity 1s ease 0.3s',
          }} />
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            width: 'calc(2 * var(--orbit-r3))', height: 'calc(2 * var(--orbit-r3))',
            borderRadius: '50%', border: '1.5px solid rgba(185, 205, 245, 0.45)',
            transform: 'translate(-50%, -50%)',
            opacity: visible ? 1 : 0, transition: 'opacity 1s ease 0.4s',
          }} />
          <div style={{
            position: 'absolute', top: '50%', left: '50%',
            width: 'calc(2 * var(--orbit-r4))', height: 'calc(2 * var(--orbit-r4))',
            borderRadius: '50%', border: '1.2px solid rgba(190, 210, 245, 0.3)',
            transform: 'translate(-50%, -50%)',
            opacity: visible ? 1 : 0, transition: 'opacity 1s ease 0.5s',
          }} />
        </div>

        {/* ── STEP 1: ORBITAL WELCOME HERO ── */}
        {step === 'welcome' && (
          <>
            <OrbitBubble icon={<CalendarIcon />} orbitVar="var(--orbit-r2)" xFactor={-0.906} yFactor={-0.423} delay={500} duration="4.6s" mousePos={mousePos} />
            <OrbitBubble icon={<ClockIcon />} orbitVar="var(--orbit-r3)" xFactor={0.883} yFactor={-0.469} delay={700} duration="5.2s" mousePos={mousePos} />
            <OrbitBubble icon={<GridIcon />} orbitVar="var(--orbit-r2)" xFactor={-0.866} yFactor={0.500} delay={900} duration="4.9s" mousePos={mousePos} />
            <OrbitBubble icon={<GradCapIcon />} orbitVar="var(--orbit-r3)" xFactor={0.766} yFactor={0.643} delay={1100} duration="5.5s" mousePos={mousePos} />

            <div style={{
              position: 'absolute', top: '50%', left: '50%',
              width: 'clamp(250px, 29vw, 325px)',
              height: 'clamp(250px, 29vw, 325px)',
              borderRadius: '50%',
              transform: `translate(-50%, -50%) scale(${!visible ? 0.85 : isCenterHovered ? 1.07 : 1})`,
              background: isCenterHovered
                ? 'radial-gradient(circle at 35% 35%, #ffffff 0%, #f4f8ff 100%)'
                : 'radial-gradient(circle at 35% 35%, #ffffff 0%, #f8faff 100%)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              boxShadow: isCenterHovered
                ? '0 22px 64px rgba(100, 130, 230, 0.25), 0 4px 16px rgba(100, 130, 230, 0.14), inset 0 1.5px 0 #ffffff'
                : '0 12px 48px rgba(100, 130, 220, 0.16), 0 2px 10px rgba(100, 130, 220, 0.08), inset 0 1.5px 0 rgba(255, 255, 255, 0.9)',
              border: isCenterHovered ? '1.5px solid rgba(255, 255, 255, 1)' : '1.5px solid rgba(255, 255, 255, 0.95)',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 10,
              zIndex: 3,
              opacity: visible ? 1 : 0,
              transition: 'opacity 0.8s ease 0.2s, transform 0.65s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.65s cubic-bezier(0.16, 1, 0.3, 1)',
              pointerEvents: 'none',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 12,
                  background: 'linear-gradient(135deg, #1d4ed8 0%, #2563eb 60%, #3b82f6 100%)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 6px 18px rgba(37,99,235,0.38)', flexShrink: 0,
                }}>
                  <LogoIcon />
                </div>

                <div style={{ display: 'flex', alignItems: 'baseline', gap: 1 }}>
                  <span style={{ fontSize: 'clamp(24px, 3.4vw, 36px)', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.04em', lineHeight: 1 }}>
                    Timetable
                  </span>
                  <span style={{
                    fontSize: 'clamp(24px, 3.4vw, 36px)', fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1,
                    background: 'linear-gradient(135deg, #2563eb, #3b82f6)',
                    WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text',
                  }}>
                    Pro
                  </span>
                </div>
              </div>

              <p style={{
                margin: 0, fontSize: 'clamp(8.5px, 0.95vw, 10.5px)', fontWeight: 600,
                color: '#64748b', letterSpacing: '0.18em', textTransform: 'uppercase',
              }}>
                Schedule Smarter, Not Harder
              </p>

              <button
                className="landing-btn"
                onClick={e => { e.stopPropagation(); setStep('roles') }}
                style={{
                  marginTop: 6, padding: '11px 28px', borderRadius: 999,
                  border: 'none', background: '#2563eb',
                  color: '#ffffff', fontSize: 13.5, fontWeight: 700,
                  cursor: 'pointer', letterSpacing: '0.02em',
                  boxShadow: '0 6px 20px rgba(37,99,235,0.3)',
                  pointerEvents: 'auto',
                  opacity: btnVisible ? 1 : 0,
                  transform: `scale(${btnVisible ? 1 : 0.85})`,
                  transition: 'opacity 0.6s ease, transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
              >
                Get started →
              </button>

              <p style={{
                margin: 0, fontSize: 10, color: '#94a3b8', letterSpacing: '0.04em',
                opacity: btnVisible ? 1 : 0, transition: 'opacity 0.6s ease 0.3s',
              }}>
                or press Enter to choose your mode
              </p>
            </div>
          </>
        )}

        {/* ── STEP 2: ROLE SELECTION PORTAL (Option C with Option A Visuals) ── */}
        {step === 'roles' && (
          <div className="role-portal-wrap" onClick={e => e.stopPropagation()}>
            {/* Top Brand + Back */}
            <div style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}>
              <button
                type="button"
                onClick={() => { setStep('welcome'); setSelectedRole(null); setAuthError('') }}
                style={{
                  background: 'rgba(255,255,255,0.85)',
                  border: '1px solid rgba(203,213,225,0.8)',
                  borderRadius: 999,
                  padding: '7px 14px',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: '#334155',
                  cursor: 'pointer',
                  backdropFilter: 'blur(12px)',
                }}
              >
                ← Back
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{
                  width: 30, height: 30, borderRadius: 8,
                  background: 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(37,99,235,0.28)',
                }}>
                  <LogoIcon />
                </div>
                <span style={{ fontSize: 17, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.03em' }}>
                  Timetable<span style={{ color: '#2563eb' }}>Pro</span>
                </span>
              </div>

              <div style={{ width: 72 }} />
            </div>

            <div style={{ textAlign: 'center', maxWidth: 620 }}>
              <div style={{
                display: 'inline-block',
                padding: '4px 12px',
                borderRadius: 999,
                background: 'rgba(37, 99, 235, 0.1)',
                border: '1px solid rgba(37, 99, 235, 0.2)',
                color: '#1d4ed8',
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                marginBottom: 10,
              }}>
                Workspace Portal
              </div>
              <h1 style={{
                margin: 0,
                fontSize: 'clamp(26px, 3.6vw, 36px)',
                fontWeight: 850,
                color: '#0f172a',
                letterSpacing: '-0.035em',
                lineHeight: 1.15,
              }}>
                Choose how you want to enter
              </h1>
              <p style={{
                margin: '8px 0 0',
                fontSize: 14,
                color: '#475569',
                lineHeight: 1.5,
              }}>
                Select your role below to open your tailored scheduling workspace.
              </p>
            </div>

            {/* 3 Symmetrical Circular Profile Cards */}
            <div className="role-cards-grid">
              {/* 1. ADMIN CARD */}
              <div
                className={`role-card ${selectedRole === 'admin' ? 'active' : ''}`}
                onClick={() => selectCard('admin')}
                style={{
                  '--role-accent': '#2563eb',
                  '--role-gradient': 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)',
                  '--role-soft-bg': 'rgba(37, 99, 235, 0.1)',
                  '--role-soft-border': 'rgba(37, 99, 235, 0.22)',
                  '--role-shadow': 'rgba(37, 99, 235, 0.45)',
                }}
              >
                <div className="role-card-accent-bar" />
                <div className="role-avatar-wrap">
                  <div className="role-avatar-ring">
                    <div className="role-avatar-circle"><AdminBadgeIcon /></div>
                  </div>
                  <span className="role-pill">PIN Protected</span>
                </div>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  Administrator
                </h2>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b', lineHeight: 1.55, flex: 1 }}>
                  Full control over departments, subjects, constraints, calendar approvals, CP-SAT generation, and publishing.
                </p>
                <div className="role-cta-pill">
                  Select Administrator →
                </div>
              </div>

              {/* 2. TEACHER CARD */}
              <div
                className={`role-card ${selectedRole === 'teacher' ? 'active' : ''}`}
                onClick={() => selectCard('teacher')}
                style={{
                  '--role-accent': '#7c3aed',
                  '--role-gradient': 'linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)',
                  '--role-soft-bg': 'rgba(124, 58, 237, 0.1)',
                  '--role-soft-border': 'rgba(124, 58, 237, 0.22)',
                  '--role-shadow': 'rgba(124, 58, 237, 0.45)',
                }}
              >
                <div className="role-card-accent-bar" />
                <div className="role-avatar-wrap">
                  <div className="role-avatar-ring">
                    <div className="role-avatar-circle"><TeacherBadgeIcon /></div>
                  </div>
                  <span className="role-pill">Profile + PIN</span>
                </div>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  Faculty / Teacher
                </h2>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b', lineHeight: 1.55, flex: 1 }}>
                  View your published teaching schedule, update your slot availability directly for the solver, and check calendar dates.
                </p>
                <div className="role-cta-pill">
                  Select Faculty →
                </div>
              </div>

              {/* 3. STUDENT CARD */}
              <div
                className={`role-card ${selectedRole === 'student' ? 'active' : ''}`}
                onClick={() => selectCard('student')}
                style={{
                  '--role-accent': '#059669',
                  '--role-gradient': 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                  '--role-soft-bg': 'rgba(5, 150, 105, 0.1)',
                  '--role-soft-border': 'rgba(5, 150, 105, 0.22)',
                  '--role-shadow': 'rgba(5, 150, 105, 0.45)',
                }}
              >
                <div className="role-card-accent-bar" />
                <div className="role-avatar-wrap">
                  <div className="role-avatar-ring">
                    <div className="role-avatar-circle"><StudentBadgeIcon /></div>
                  </div>
                  <span className="role-pill">Open Access</span>
                </div>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  Student Portal
                </h2>
                <p style={{ margin: '6px 0 0', fontSize: 13, color: '#64748b', lineHeight: 1.55, flex: 1 }}>
                  Browse your division's published timetable, classroom &amp; lab locations, makeup lectures, and approved holidays.
                </p>
                <div className="role-cta-pill">
                  Select Student →
                </div>
              </div>
            </div>

            {/* ── Centered Modal for Selected Role ── */}
            {selectedRole && (() => {
              const roleTheme = selectedRole === 'admin'
                ? {
                    title: 'Administrator Sign In',
                    subtitle: 'Enter your administrator passcode to unlock full scheduling controls.',
                    icon: <AdminBadgeIcon />,
                    accent: '#2563eb',
                    gradient: 'linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)',
                    softBg: 'rgba(37, 99, 235, 0.1)',
                    softBorder: 'rgba(37, 99, 235, 0.22)',
                    shadow: 'rgba(37, 99, 235, 0.45)',
                  }
                : selectedRole === 'teacher'
                  ? {
                      title: 'Faculty / Teacher Sign In',
                      subtitle: 'Choose your faculty profile and enter your passcode to continue.',
                      icon: <TeacherBadgeIcon />,
                      accent: '#7c3aed',
                      gradient: 'linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)',
                      softBg: 'rgba(124, 58, 237, 0.1)',
                      softBorder: 'rgba(124, 58, 237, 0.22)',
                      shadow: 'rgba(124, 58, 237, 0.45)',
                    }
                  : {
                      title: 'Student Portal',
                      subtitle: 'Select your Department, Year, and Division to view your published timetable.',
                      icon: <StudentBadgeIcon />,
                      accent: '#059669',
                      gradient: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                      softBg: 'rgba(5, 150, 105, 0.1)',
                      softBorder: 'rgba(5, 150, 105, 0.22)',
                      shadow: 'rgba(5, 150, 105, 0.45)',
                    }

              return createPortal(
                <div
                  className="role-modal-overlay"
                  onClick={() => { setSelectedRole(null); setAuthError('') }}
                >
                  <div
                    className={`role-modal-box ${selectedRole === 'teacher' ? 'wide' : ''} ${shakeCard ? 'shake' : ''}`}
                    onClick={e => e.stopPropagation()}
                    style={{
                      '--role-accent': roleTheme.accent,
                      '--role-gradient': roleTheme.gradient,
                      '--role-soft-bg': roleTheme.softBg,
                      '--role-soft-border': roleTheme.softBorder,
                      '--role-shadow': roleTheme.shadow,
                    }}
                  >
                    <div className="role-card-accent-bar" />
                    <button
                      type="button"
                      className="role-modal-close"
                      onClick={() => { setSelectedRole(null); setAuthError('') }}
                      aria-label="Close modal"
                    >
                      ✕
                    </button>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: 18 }}>
                      <div className="role-avatar-ring" style={{ width: 78, height: 78 }}>
                        <div className="role-avatar-circle">{roleTheme.icon}</div>
                      </div>
                      <h2 style={{ margin: '12px 0 0', fontSize: 21, fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                        {roleTheme.title}
                      </h2>
                      <p style={{ margin: '5px 0 0', fontSize: 13, color: '#64748b', maxWidth: 420 }}>
                        {roleTheme.subtitle}
                      </p>
                    </div>

                    <form onSubmit={handleRoleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      {selectedRole === 'admin' && (
                        <div className="role-passcode-box">
                          <div className="role-passcode-header">
                            <span className="role-passcode-title">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="3" y="11" width="18" height="11" rx="2" />
                                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                              </svg>
                              Admin Passcode
                            </span>
                            <span className="role-passcode-hint">
                              Demo PIN: {ROLE_PINS.admin}
                            </span>
                          </div>
                          <input
                            type="password"
                            inputMode="numeric"
                            className="role-pin-input"
                            placeholder="••••  Enter 4-digit PIN"
                            value={pin}
                            onChange={e => { setPin(e.target.value); setAuthError('') }}
                            autoFocus
                          />
                        </div>
                      )}

                      {selectedRole === 'teacher' && (
                        <>
                          <div className="teacher-picker-wrap">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <span style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                                Select Faculty Profile
                              </span>
                              <span style={{ fontSize: 11, fontWeight: 650, color: '#7c3aed' }}>
                                {teachers.length} faculty members
                              </span>
                            </div>

                            <div className="teacher-search-box">
                              <span className="teacher-search-icon">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="11" cy="11" r="8" />
                                  <path d="m21 21-4.3-4.3" />
                                </svg>
                              </span>
                              <input
                                type="text"
                                className="teacher-search-input"
                                placeholder="Search professor by name..."
                                value={teacherSearch}
                                onChange={e => setTeacherSearch(e.target.value)}
                                autoFocus
                              />
                              {teacherSearch && (
                                <button
                                  type="button"
                                  className="teacher-search-clear"
                                  onClick={() => setTeacherSearch('')}
                                  title="Clear search"
                                >
                                  ✕
                                </button>
                              )}
                            </div>

                            <div className="teacher-modal-grid">
                              {loadingDirectory ? (
                                <div style={{ gridColumn: '1 / -1', padding: '18px 8px', textAlign: 'center', fontSize: 12.5, color: '#64748b' }}>
                                  Loading faculty...
                                </div>
                              ) : (() => {
                                const q = teacherSearch.trim().toLowerCase()
                                const filtered = q
                                  ? teachers.filter(t => t.teacher_name.toLowerCase().includes(q))
                                  : teachers
                                if (filtered.length === 0) {
                                  return (
                                    <div style={{ gridColumn: '1 / -1', padding: '18px 8px', textAlign: 'center', fontSize: 12.5, color: '#64748b' }}>
                                      No faculty matched &ldquo;{teacherSearch}&rdquo;
                                    </div>
                                  )
                                }
                                return filtered.map(t => {
                                  const isSelected = String(t.teacher_id) === String(selectedTeacherId)
                                  return (
                                    <button
                                      key={t.teacher_id}
                                      type="button"
                                      className={`teacher-item-btn ${isSelected ? 'selected' : ''}`}
                                      onClick={() => { setSelectedTeacherId(String(t.teacher_id)); setAuthError('') }}
                                    >
                                      <span className="teacher-item-avatar">{getInitials(t.teacher_name)}</span>
                                      <span className="teacher-item-name">{t.teacher_name}</span>
                                      {isSelected && (
                                        <span style={{ color: '#7c3aed', fontSize: 13, fontWeight: 800 }}>✓</span>
                                      )}
                                    </button>
                                  )
                                })
                              })()}
                            </div>
                          </div>

                          <div className="role-passcode-box">
                            <div className="role-passcode-header">
                              <span className="role-passcode-title">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                  <rect x="3" y="11" width="18" height="11" rx="2" />
                                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                                </svg>
                                Teacher Passcode
                              </span>
                              <span className="role-passcode-hint">
                                Demo PIN: {ROLE_PINS.teacher}
                              </span>
                            </div>
                            <input
                              type="password"
                              inputMode="numeric"
                              className="role-pin-input"
                              placeholder="••••  Enter 4-digit PIN"
                              value={pin}
                              onChange={e => { setPin(e.target.value); setAuthError('') }}
                            />
                          </div>
                        </>
                      )}

                      {selectedRole === 'student' && (
                        <>
                          {departments.length > 0 && (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                              <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                                Department
                                <div className="role-icon-select-wrap">
                                  <span className="role-icon-select-icon">
                                    <Layers size={15} strokeWidth={2} aria-hidden="true" />
                                  </span>
                                  <select
                                    className="role-select"
                                    value={selectedDept}
                                    onChange={e => {
                                      const nextDept = e.target.value
                                      setSelectedDept(nextDept)
                                      setSelectedYear('')
                                      setSelectedClassId('')
                                      setAuthError('')
                                    }}
                                  >
                                    <option value="">Select Department</option>
                                    {departments.map(d => <option key={d} value={d}>{d}</option>)}
                                  </select>
                                </div>
                              </label>
                              <label style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                                Year
                                <div className="role-icon-select-wrap">
                                  <span className="role-icon-select-icon">
                                    <Calendar size={15} strokeWidth={2} aria-hidden="true" />
                                  </span>
                                  <select
                                    className="role-select"
                                    value={selectedYear}
                                    onChange={e => {
                                      const nextYear = e.target.value
                                      setSelectedYear(nextYear)
                                      setSelectedClassId('')
                                      setAuthError('')
                                    }}
                                  >
                                    <option value="">Select Year</option>
                                    {yearsForDept.map(y => <option key={y} value={y}>{yearLabel(y)}</option>)}
                                  </select>
                                </div>
                              </label>
                            </div>
                          )}

                          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: '#334155' }}>
                              Division / Class
                            </span>
                            <StudentDivisionPicker
                              classes={classes}
                              selectedDept={selectedDept}
                              selectedYear={selectedYear}
                              selectedClassId={selectedClassId}
                              loading={loadingDirectory}
                              onSelectClass={chosen => {
                                setSelectedClassId(String(chosen.class_id))
                                if (chosen.department) setSelectedDept(chosen.department)
                                if (chosen.year_of_study) setSelectedYear(String(chosen.year_of_study))
                                setAuthError('')
                              }}
                              onClear={() => {
                                setSelectedClassId('')
                                setSelectedDept('')
                                setSelectedYear('')
                                setAuthError('')
                              }}
                            />
                          </div>
                        </>
                      )}

                      {authError && (
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: '#dc2626', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 9, padding: '8px 12px' }}>
                          {authError}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                        <button
                          type="button"
                          onClick={() => { setSelectedRole(null); setAuthError('') }}
                          style={{
                            padding: '11px 18px',
                            borderRadius: 11,
                            border: '1.5px solid #e2e8f0',
                            background: '#ffffff',
                            color: '#475569',
                            fontSize: 13.5,
                            fontWeight: 650,
                            cursor: 'pointer',
                            fontFamily: 'inherit',
                          }}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="role-submit-btn" style={{ flex: 1 }}>
                          {selectedRole === 'admin'
                            ? 'Enter Admin Mode →'
                            : selectedRole === 'teacher'
                              ? 'Enter Teacher Mode →'
                              : 'View Class Timetable →'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>,
                document.body
              )
            })()}
          </div>
        )}
      </div>
    </>
  )
}
