import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Cog,
  Cpu,
  Monitor,
  Search,
  Server,
  Users,
} from 'lucide-react'

const DEPT_FULL_NAMES = {
  AIDS: 'Artificial Intelligence & Data Science',
  'AI&DS': 'Artificial Intelligence & Data Science',
  CS: 'Computer Science',
  CSE: 'Computer Science & Engineering',
  IT: 'Information Technology',
  ENTC: 'Electronics & Telecommunication',
  ECE: 'Electronics & Communication',
  ME: 'Mechanical Engineering',
  MECH: 'Mechanical Engineering',
  CE: 'Civil Engineering',
  EE: 'Electrical Engineering',
}

function getDeptDisplayName(deptCode) {
  const key = String(deptCode || '').trim().toUpperCase()
  const full = DEPT_FULL_NAMES[key]
  if (full && full.toLowerCase() !== key.toLowerCase()) {
    return `${deptCode} \u2013 ${full}`
  }
  return deptCode || 'General'
}

function DeptIcon({ dept }) {
  const key = String(dept || '').trim().toUpperCase()
  const props = { size: 15, strokeWidth: 2, 'aria-hidden': true }
  if (key.includes('AIDS') || key.includes('CS')) return <Monitor {...props} />
  if (key.includes('IT')) return <Server {...props} />
  if (key.includes('ENTC') || key.includes('EC') || key.includes('EE')) return <Cpu {...props} />
  if (key.includes('ME')) return <Cog {...props} />
  return <BookOpen {...props} />
}

function yearOrdinal(y) {
  if (!y) return ''
  return { 1: '1st Year', 2: '2nd Year', 3: '3rd Year', 4: '4th Year' }[Number(y)] || `${y}th Year`
}

function formatPillLabel(cls) {
  if (cls.year_of_study && cls.division) {
    return `${yearOrdinal(cls.year_of_study)} \u2013 ${cls.division}`
  }
  return cls.class_name
}

export default function StudentDivisionPicker({
  classes = [],
  selectedDept = '',
  selectedYear = '',
  selectedClassId = '',
  loading = false,
  onSelectClass,
  onClear,
}) {
  const [open, setOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const [query, setQuery] = useState('')
  const [stagedClassId, setStagedClassId] = useState(selectedClassId)
  const [expandedDepts, setExpandedDepts] = useState(() => new Set())

  const containerRef = useRef(null)
  const triggerRef = useRef(null)
  const searchInputRef = useRef(null)

  const selectedClass = useMemo(
    () => classes.find((c) => String(c.class_id) === String(selectedClassId)) || null,
    [classes, selectedClassId]
  )

  // Group classes by department (respecting selectedDept and selectedYear when set, unless searching)
  const groupedDepts = useMemo(() => {
    const q = query.trim().toLowerCase()
    const map = new Map()

    for (const cls of classes) {
      const dept = cls.department || 'General'
      const displayName = getDeptDisplayName(dept)
      const pillLabel = formatPillLabel(cls)

      // When not typing a search query, honor Department/Year filters if chosen
      if (!q) {
        if (selectedDept && dept !== selectedDept) continue
        if (selectedYear && String(cls.year_of_study || '') !== String(selectedYear)) continue
      } else {
        const matches =
          dept.toLowerCase().includes(q) ||
          displayName.toLowerCase().includes(q) ||
          pillLabel.toLowerCase().includes(q) ||
          (cls.class_name || '').toLowerCase().includes(q)
        if (!matches) continue
      }

      if (!map.has(dept)) {
        map.set(dept, { dept, displayName, items: [] })
      }
      map.get(dept).items.push(cls)
    }

    const groups = Array.from(map.values()).sort((a, b) => a.dept.localeCompare(b.dept))
    for (const g of groups) {
      g.items.sort((a, b) => {
        const yDiff = (a.year_of_study || 99) - (b.year_of_study || 99)
        if (yDiff !== 0) return yDiff
        return String(a.division || a.class_name || '').localeCompare(
          String(b.division || b.class_name || '')
        )
      })
    }
    return groups
  }, [classes, query, selectedDept, selectedYear])

  // Initialize staged state & positioning inside event handler rather than an effect
  function handleToggleOpen() {
    if (open) {
      setOpen(false)
      return
    }
    setStagedClassId(selectedClassId)
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      setOpenUpward(spaceBelow < 340 && rect.top > spaceBelow)
    }
    const activeCls = classes.find((c) => String(c.class_id) === String(selectedClassId))
    const initialDept = selectedDept || activeCls?.department || groupedDepts[0]?.dept
    if (initialDept) {
      setExpandedDepts(new Set([initialDept]))
    }
    setOpen(true)
  }

  // Focus search input when popover opens
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      searchInputRef.current?.focus()
    }, 30)
    return () => clearTimeout(timer)
  }, [open])

  // Outside click & Escape handling
  useEffect(() => {
    if (!open) return
    function handlePointerDown(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function toggleDept(dept) {
    setExpandedDepts((prev) => {
      const next = new Set(prev)
      if (next.has(dept)) next.delete(dept)
      else next.add(dept)
      return next
    })
  }

  function handleConfirm() {
    if (stagedClassId) {
      const chosen = classes.find((c) => String(c.class_id) === String(stagedClassId))
      if (chosen) onSelectClass?.(chosen)
    }
    setOpen(false)
    triggerRef.current?.focus()
  }

  function handleClearClick() {
    setStagedClassId('')
    setQuery('')
    onClear?.()
  }

  const triggerText = loading
    ? 'Loading divisions...'
    : selectedClass
      ? `${selectedClass.department ? `${selectedClass.department} \u00b7 ` : ''}${formatPillLabel(selectedClass)}`
      : 'Select Division / Class'

  return (
    <div ref={containerRef} className="sdp-root">
      <style>{`
        .sdp-root {
          position: relative;
          width: 100%;
        }

        .sdp-trigger {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 10px 12px;
          border-radius: 11px;
          border: 1.5px solid #dbe2ea;
          background: #ffffff;
          color: #0f172a;
          font-family: inherit;
          font-size: 13px;
          font-weight: 500;
          cursor: pointer;
          text-align: left;
          transition: border-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
                      box-shadow 150ms cubic-bezier(0.23, 1, 0.32, 1),
                      transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }

        @media (hover: hover) and (pointer: fine) {
          .sdp-trigger:hover:not(:disabled) {
            border-color: #10b981;
          }
        }

        .sdp-trigger:active:not(:disabled) {
          transform: scale(0.99);
        }

        .sdp-trigger[data-open="true"] {
          border-color: #059669;
          box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.14);
        }

        .sdp-trigger:focus-visible {
          outline: 2px solid #059669;
          outline-offset: 2px;
        }

        .sdp-trigger:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .sdp-trigger-left {
          display: flex;
          align-items: center;
          gap: 9px;
          min-width: 0;
        }

        .sdp-trigger-label {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .sdp-trigger-label.is-placeholder {
          color: #64748b;
        }

        .sdp-trigger-label.is-selected {
          color: #0f172a;
          font-weight: 600;
        }

        .sdp-popover {
          position: absolute;
          right: 0;
          width: min(460px, calc(100vw - 44px));
          z-index: 80;
          background: #ffffff;
          border-radius: 16px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 24px 56px -10px rgba(15, 23, 42, 0.2),
                      0 8px 20px -6px rgba(15, 23, 42, 0.08);
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          animation: sdpEnter 180ms cubic-bezier(0.23, 1, 0.32, 1) forwards;
        }

        .sdp-popover.down {
          top: calc(100% + 8px);
          transform-origin: top right;
        }

        .sdp-popover.up {
          bottom: calc(100% + 8px);
          transform-origin: bottom right;
        }

        @keyframes sdpEnter {
          from {
            opacity: 0;
            transform: scale(0.95) translateY(-4px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .sdp-popover {
            animation: sdpFade 120ms ease-out forwards;
          }
          @keyframes sdpFade {
            from { opacity: 0; }
            to { opacity: 1; }
          }
        }

        @media (max-width: 540px) {
          .sdp-popover {
            left: 0;
            right: 0;
            width: 100%;
          }
          .sdp-popover.down { transform-origin: top center; }
          .sdp-popover.up { transform-origin: bottom center; }
        }

        .sdp-search-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }

        .sdp-search-icon {
          position: absolute;
          left: 11px;
          color: #64748b;
          pointer-events: none;
          display: flex;
        }

        .sdp-search-input {
          width: 100%;
          box-sizing: border-box;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          background: #f8fafc;
          padding: 9px 12px 9px 34px;
          font-size: 13px;
          font-family: inherit;
          color: #0f172a;
          outline: none;
          transition: border-color 150ms ease-out, background-color 150ms ease-out;
        }

        @media (max-width: 640px) {
          .sdp-search-input {
            font-size: 16px;
          }
        }

        .sdp-search-input:focus {
          background: #ffffff;
          border-color: #059669;
          box-shadow: 0 0 0 3px rgba(5, 150, 105, 0.12);
        }

        .sdp-list {
          max-height: 268px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding-right: 4px;
        }

        .sdp-list::-webkit-scrollbar {
          width: 5px;
        }
        .sdp-list::-webkit-scrollbar-track {
          background: transparent;
        }
        .sdp-list::-webkit-scrollbar-thumb {
          background: rgba(5, 150, 105, 0.35);
          border-radius: 999px;
        }

        .sdp-dept-group {
          border-radius: 10px;
          overflow: hidden;
        }

        .sdp-dept-header {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 10px;
          border: none;
          border-radius: 9px;
          background: #f8fafc;
          color: #0f172a;
          font-family: inherit;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          text-align: left;
          transition: background-color 140ms ease-out, transform 120ms ease-out;
        }

        @media (hover: hover) and (pointer: fine) {
          .sdp-dept-header:hover {
            background: #f1f5f9;
          }
        }

        .sdp-dept-header[data-expanded="true"] {
          background: #ecfdf5;
          color: #065f46;
        }

        .sdp-dept-header:active {
          transform: scale(0.99);
        }

        .sdp-dept-header:focus-visible {
          outline: 2px solid #059669;
          outline-offset: 1px;
        }

        .sdp-dept-title {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
        }

        .sdp-dept-title span {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .sdp-pills-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
          gap: 7px;
          padding: 9px 4px 4px;
        }

        .sdp-pill {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          padding: 6px 9px;
          border-radius: 999px;
          border: 1px solid #dbe2ea;
          background: #ffffff;
          color: #334155;
          font-family: inherit;
          font-size: 11.5px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
          transition: border-color 140ms ease-out,
                      background-color 140ms ease-out,
                      color 140ms ease-out,
                      transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
        }

        @media (hover: hover) and (pointer: fine) {
          .sdp-pill:hover:not(.is-selected) {
            border-color: #10b981;
            background: #f0fdf4;
            color: #065f46;
          }
        }

        .sdp-pill:active {
          transform: scale(0.96);
        }

        .sdp-pill:focus-visible {
          outline: 2px solid #059669;
          outline-offset: 1px;
        }

        .sdp-pill.is-selected {
          background: #059669;
          border-color: #059669;
          color: #ffffff;
          font-weight: 700;
          box-shadow: 0 4px 12px rgba(5, 150, 105, 0.28);
        }

        .sdp-footer {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 10px;
          padding-top: 8px;
          border-top: 1px solid #f1f5f9;
        }

        .sdp-btn-clear {
          border: none;
          background: transparent;
          color: #475569;
          font-family: inherit;
          font-size: 12.5px;
          font-weight: 600;
          padding: 7px 12px;
          border-radius: 8px;
          cursor: pointer;
          transition: background-color 140ms ease-out, transform 120ms ease-out;
        }

        @media (hover: hover) and (pointer: fine) {
          .sdp-btn-clear:hover {
            background: #f1f5f9;
            color: #0f172a;
          }
        }

        .sdp-btn-clear:active {
          transform: scale(0.97);
        }

        .sdp-btn-select {
          border: none;
          background: #059669;
          color: #ffffff;
          font-family: inherit;
          font-size: 12.5px;
          font-weight: 700;
          padding: 8px 20px;
          border-radius: 9px;
          cursor: pointer;
          box-shadow: 0 4px 12px rgba(5, 150, 105, 0.28);
          transition: filter 140ms ease-out, transform 120ms ease-out;
        }

        @media (hover: hover) and (pointer: fine) {
          .sdp-btn-select:hover:not(:disabled) {
            filter: brightness(1.06);
          }
        }

        .sdp-btn-select:active:not(:disabled) {
          transform: scale(0.97);
        }

        .sdp-btn-select:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
      `}</style>

      <button
        ref={triggerRef}
        type="button"
        className="sdp-trigger"
        data-open={open ? 'true' : 'false'}
        aria-expanded={open}
        disabled={loading}
        onClick={handleToggleOpen}
      >
        <span className="sdp-trigger-left">
          <Users size={16} strokeWidth={2} color="#475569" aria-hidden="true" style={{ flexShrink: 0 }} />
          <span className={`sdp-trigger-label ${selectedClass ? 'is-selected' : 'is-placeholder'}`}>
            {triggerText}
          </span>
        </span>
        <ChevronDown
          size={16}
          strokeWidth={2}
          color="#475569"
          aria-hidden="true"
          style={{
            flexShrink: 0,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 180ms cubic-bezier(0.23, 1, 0.32, 1)',
          }}
        />
      </button>

      {open && (
        <div className={`sdp-popover ${openUpward ? 'up' : 'down'}`} role="dialog" aria-label="Select division or class">
          <div className="sdp-search-wrap">
            <span className="sdp-search-icon">
              <Search size={15} strokeWidth={2} aria-hidden="true" />
            </span>
            <input
              ref={searchInputRef}
              type="text"
              className="sdp-search-input"
              placeholder="Search division or class..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="sdp-list">
            {groupedDepts.length === 0 ? (
              <div style={{ padding: '18px 10px', textAlign: 'center', fontSize: 12.5, color: '#64748b' }}>
                No matching divisions found.
              </div>
            ) : (
              groupedDepts.map((group) => {
                const isExpanded = Boolean(query.trim()) || expandedDepts.has(group.dept)
                return (
                  <div key={group.dept} className="sdp-dept-group">
                    <button
                      type="button"
                      className="sdp-dept-header"
                      data-expanded={isExpanded ? 'true' : 'false'}
                      aria-expanded={isExpanded}
                      onClick={() => toggleDept(group.dept)}
                    >
                      <span className="sdp-dept-title">
                        <DeptIcon dept={group.dept} />
                        <span>{group.displayName}</span>
                      </span>
                      {isExpanded ? (
                        <ChevronUp size={15} strokeWidth={2.2} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={15} strokeWidth={2.2} aria-hidden="true" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="sdp-pills-grid">
                        {group.items.map((cls) => {
                          const isSelected = String(stagedClassId) === String(cls.class_id)
                          return (
                            <button
                              key={cls.class_id}
                              type="button"
                              className={`sdp-pill ${isSelected ? 'is-selected' : ''}`}
                              aria-pressed={isSelected}
                              onClick={() => setStagedClassId(String(cls.class_id))}
                            >
                              <span>{formatPillLabel(cls)}</span>
                              {isSelected && <Check size={13} strokeWidth={2.8} aria-hidden="true" />}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>

          <div className="sdp-footer">
            <button type="button" className="sdp-btn-clear" onClick={handleClearClick}>
              Clear
            </button>
            <button
              type="button"
              className="sdp-btn-select"
              disabled={!stagedClassId}
              onClick={handleConfirm}
            >
              Select
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
