import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Zap } from 'lucide-react'

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatCompactRange(week) {
  if (!week?.monday || !week?.sunday) return ''
  const sameMonth =
    week.monday.getMonth() === week.sunday.getMonth() &&
    week.monday.getFullYear() === week.sunday.getFullYear()
  if (sameMonth) {
    const m = week.monday.toLocaleDateString('en-GB', { month: 'short' })
    return `${week.monday.getDate()}–${week.sunday.getDate()} ${m}`
  }
  const s = week.monday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const e = week.sunday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `${s} – ${e}`
}

export default function SemesterWeekPicker({
  weeks = [],
  selectedWeekIdx = 0,
  todayWeekIdx = -1,
  weekStats = [],
  dateIndicators = {},
  onSelectWeek,
}) {
  const [open, setOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => {
    const w = weeks[selectedWeekIdx] || weeks[0]
    const d = w?.monday || new Date()
    return { year: d.getFullYear(), month: d.getMonth() }
  })

  const rootRef = useRef(null)
  const triggerRef = useRef(null)

  const currentWeek = weeks[selectedWeekIdx] || weeks[0]
  const currentStat = weekStats[selectedWeekIdx] || {}
  const todayKey = useMemo(() => toDateKey(new Date()), [])

  const weekIdxByMonday = useMemo(() => {
    const map = new Map()
    weeks.forEach((w, idx) => map.set(w.mondayKey, idx))
    return map
  }, [weeks])

  // Unique months spanned by the semester for 1-click month switching
  const termMonths = useMemo(() => {
    if (!weeks.length) return []
    const first = weeks[0].monday
    const last = weeks[weeks.length - 1].sunday
    const list = []
    let cur = new Date(first.getFullYear(), first.getMonth(), 1, 12)
    const end = new Date(last.getFullYear(), last.getMonth(), 1, 12)
    while (cur <= end) {
      list.push({
        year: cur.getFullYear(),
        month: cur.getMonth(),
        key: `${cur.getFullYear()}-${cur.getMonth()}`,
        shortLabel: cur.toLocaleDateString('en-US', { month: 'short' }),
      })
      cur = new Date(cur.getFullYear(), cur.getMonth() + 1, 1, 12)
    }
    return list
  }, [weeks])

  // Build Monday-aligned week rows for the active viewMonth
  const calendarRows = useMemo(() => {
    const firstOfMonth = new Date(viewMonth.year, viewMonth.month, 1, 12)
    const lastOfMonth = new Date(viewMonth.year, viewMonth.month + 1, 0, 12)
    const startOffset = (firstOfMonth.getDay() + 6) % 7 // Monday = 0
    const cur = new Date(firstOfMonth)
    cur.setDate(cur.getDate() - startOffset)

    const rows = []
    while (cur <= lastOfMonth || rows.length < 5) {
      const monday = new Date(cur)
      const mondayKey = toDateKey(monday)
      const weekIdx = weekIdxByMonday.has(mondayKey) ? weekIdxByMonday.get(mondayKey) : -1
      const days = []
      for (let i = 0; i < 7; i++) {
        const dt = new Date(monday)
        dt.setDate(dt.getDate() + i)
        days.push({
          date: dt,
          key: toDateKey(dt),
          dayNum: dt.getDate(),
          inMonth: dt.getMonth() === viewMonth.month,
        })
      }
      rows.push({
        mondayKey,
        weekIdx,
        weekNumber: weekIdx >= 0 ? weeks[weekIdx].index : null,
        days,
      })
      cur.setDate(cur.getDate() + 7)
      if (cur > lastOfMonth && rows.length >= 5) break
    }
    return rows
  }, [viewMonth, weekIdxByMonday, weeks])

  const monthIdxInTerm = useMemo(
    () => termMonths.findIndex((m) => m.year === viewMonth.year && m.month === viewMonth.month),
    [termMonths, viewMonth]
  )

  function handleToggle() {
    if (open) {
      setOpen(false)
      return
    }
    const activeMon = weeks[selectedWeekIdx]?.monday || weeks[0]?.monday
    if (activeMon) {
      setViewMonth({ year: activeMon.getFullYear(), month: activeMon.getMonth() })
    }
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect()
      const spaceBelow = window.innerHeight - rect.bottom
      setOpenUpward(spaceBelow < 360 && rect.top > spaceBelow)
    }
    setOpen(true)
  }

  function stepMonth(delta) {
    if (termMonths.length > 0 && monthIdxInTerm >= 0) {
      const next = termMonths[monthIdxInTerm + delta]
      if (next) setViewMonth({ year: next.year, month: next.month })
      return
    }
    const d = new Date(viewMonth.year, viewMonth.month + delta, 1, 12)
    setViewMonth({ year: d.getFullYear(), month: d.getMonth() })
  }

  useEffect(() => {
    if (!open) return
    function handlePointerDown(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault()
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

  if (!weeks.length) return null

  const monthTitle = new Date(viewMonth.year, viewMonth.month, 1, 12).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div ref={rootRef} className="swp-root">
      <style>{`
        .swp-root {
          position: relative;
          display: inline-flex;
          align-items: center;
          max-width: 100%;
        }

        .swp-stepper {
          display: inline-flex;
          align-items: stretch;
          background: var(--bg-card, #ffffff);
          border: 1px solid var(--border-color, #dfe6f1);
          border-radius: 12px;
          box-shadow: 0 2px 6px rgba(20, 35, 70, 0.04);
          overflow: hidden;
          max-width: 100%;
        }

        .swp-step-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          border: none;
          background: transparent;
          color: var(--text-muted, #475569);
          cursor: pointer;
          transition: background-color 140ms ease-out, color 140ms ease-out, transform 120ms ease-out;
          flex-shrink: 0;
        }

        @media (hover: hover) and (pointer: fine) {
          .swp-step-btn:hover:not(:disabled) {
            background: var(--sidebar-hover-bg, #f1f5ff);
            color: var(--nav-active-text, #1d4ed8);
          }
        }

        .swp-step-btn:active:not(:disabled) {
          transform: scale(0.93);
        }

        .swp-step-btn:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }

        .swp-step-btn:focus-visible,
        .swp-trigger:focus-visible,
        .swp-cal-week:focus-visible,
        .swp-month-pill:focus-visible,
        .swp-month-nav:focus-visible {
          outline: 2px solid #2563eb;
          outline-offset: -2px;
        }

        .swp-divider {
          width: 1px;
          background: var(--border-color, #e2e8f0);
          flex-shrink: 0;
        }

        .swp-trigger {
          display: inline-flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          min-height: 36px;
          padding: 5px 12px;
          border: none;
          background: transparent;
          color: var(--text-main, #15213d);
          font-family: inherit;
          font-size: 13px;
          cursor: pointer;
          text-align: left;
          min-width: 0;
          transition: background-color 140ms ease-out;
        }

        @media (hover: hover) and (pointer: fine) {
          .swp-trigger:hover {
            background: var(--sidebar-hover-bg, #f8faff);
          }
        }

        .swp-trigger[data-open="true"] {
          background: var(--nav-active-bg, #eff6ff);
        }

        .swp-trigger-main {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          min-width: 0;
          flex-wrap: wrap;
        }

        .swp-week-title {
          font-weight: 800;
          color: var(--text-main, #15213d);
          letter-spacing: -0.01em;
          white-space: nowrap;
        }

        .swp-week-dot {
          color: var(--text-muted, #94a3b8);
          font-weight: 700;
        }

        .swp-week-range {
          font-weight: 600;
          font-size: 12.5px;
          color: var(--text-muted, #64748b);
          white-space: nowrap;
        }

        .swp-badge {
          display: inline-flex;
          align-items: center;
          gap: 3px;
          padding: 2px 7px;
          border-radius: 999px;
          font-size: 10.5px;
          font-weight: 750;
          white-space: nowrap;
          line-height: 1.3;
        }

        .swp-badge-current {
          background: #eff6ff;
          color: #1d4ed8;
          border: 1px solid #bfdbfe;
        }

        .swp-badge-makeup {
          background: #fef3c7;
          color: #b45309;
          border: 1px solid #fde68a;
        }

        html[data-theme="dark"] .swp-badge-current {
          background: rgba(37, 99, 235, 0.2);
          color: #93c5fd;
          border-color: rgba(59, 130, 246, 0.35);
        }

        html[data-theme="dark"] .swp-badge-makeup {
          background: rgba(217, 119, 6, 0.2);
          color: #fcd34d;
          border-color: rgba(245, 158, 11, 0.35);
        }

        /* ── Mini Month Calendar Popover ── */
        .swp-popover {
          position: absolute;
          left: 0;
          width: max(100%, 340px);
          max-width: calc(100vw - 32px);
          z-index: 95;
          background: var(--bg-card, #ffffff);
          border: 1px solid var(--border-color, #dfe6f1);
          border-radius: 16px;
          box-shadow: 0 22px 48px -12px rgba(15, 23, 42, 0.2),
                      0 6px 18px -4px rgba(15, 23, 42, 0.08);
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          animation: swpEnter 170ms cubic-bezier(0.23, 1, 0.32, 1) forwards;
        }

        .swp-popover.down {
          top: calc(100% + 8px);
          transform-origin: top left;
        }

        .swp-popover.up {
          bottom: calc(100% + 8px);
          transform-origin: bottom left;
        }

        @keyframes swpEnter {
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
          .swp-popover {
            animation: swpFade 120ms ease-out forwards;
          }
          @keyframes swpFade {
            from { opacity: 0; }
            to { opacity: 1; }
          }
        }

        .swp-cal-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .swp-cal-month-title {
          font-size: 13.5px;
          font-weight: 800;
          color: var(--text-main, #15213d);
          letter-spacing: -0.015em;
        }

        .swp-month-nav {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: 1px solid var(--border-color, #e2e8f0);
          background: var(--bg-card, #ffffff);
          color: var(--text-muted, #475569);
          cursor: pointer;
          transition: background-color 140ms ease-out, color 140ms ease-out, transform 120ms ease-out;
        }

        @media (hover: hover) and (pointer: fine) {
          .swp-month-nav:hover:not(:disabled) {
            background: var(--sidebar-hover-bg, #eff6ff);
            color: var(--nav-active-text, #1d4ed8);
            border-color: #bfdbfe;
          }
        }

        .swp-month-nav:active:not(:disabled) {
          transform: scale(0.94);
        }

        .swp-month-nav:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }

        .swp-month-strip {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-wrap: wrap;
        }

        .swp-month-pill {
          flex: 1 0 auto;
          padding: 4px 8px;
          border-radius: 8px;
          border: 1px solid transparent;
          background: var(--status-card-bg, #f8fafc);
          color: var(--text-muted, #64748b);
          font-family: inherit;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          text-align: center;
          transition: background-color 130ms ease-out, color 130ms ease-out, border-color 130ms ease-out, transform 100ms ease-out;
        }

        @media (hover: hover) and (pointer: fine) {
          .swp-month-pill:hover:not(.is-active) {
            background: var(--sidebar-hover-bg, #f1f5ff);
            color: var(--nav-active-text, #1d4ed8);
          }
        }

        .swp-month-pill.is-active {
          background: #eff6ff;
          border-color: #93c5fd;
          color: #1d4ed8;
          font-weight: 800;
        }

        html[data-theme="dark"] .swp-month-pill.is-active {
          background: rgba(37, 99, 235, 0.24);
          border-color: rgba(96, 165, 250, 0.45);
          color: #93c5fd;
        }

        .swp-cal-weekdays {
          display: grid;
          grid-template-columns: 30px repeat(7, minmax(0, 1fr));
          gap: 2px;
          padding: 2px 2px 0;
        }

        .swp-cal-wd {
          text-align: center;
          font-size: 10px;
          font-weight: 800;
          color: var(--text-muted, #94a3b8);
          letter-spacing: 0.04em;
        }

        .swp-cal-rows {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }

        .swp-cal-week {
          width: 100%;
          display: grid;
          grid-template-columns: 30px repeat(7, minmax(0, 1fr));
          align-items: center;
          gap: 2px;
          padding: 3px 2px;
          border: 1px solid transparent;
          border-radius: 10px;
          background: transparent;
          font-family: inherit;
          cursor: pointer;
          transition: background-color 130ms ease-out, border-color 130ms ease-out, transform 100ms ease-out;
        }

        .swp-cal-week:disabled {
          cursor: default;
          opacity: 0.4;
        }

        @media (hover: hover) and (pointer: fine) {
          .swp-cal-week:not(:disabled):not(.is-selected):hover {
            background: var(--sidebar-hover-bg, #f1f5ff);
            border-color: var(--border-color, #dbeafe);
          }
        }

        .swp-cal-week:not(:disabled):active {
          transform: scale(0.99);
        }

        .swp-cal-week.is-selected {
          background: linear-gradient(135deg, #eff6ff, #dbeafe);
          border-color: #93c5fd;
        }

        html[data-theme="dark"] .swp-cal-week.is-selected {
          background: rgba(37, 99, 235, 0.24);
          border-color: rgba(96, 165, 250, 0.5);
        }

        .swp-wk-tag {
          font-size: 9.5px;
          font-weight: 800;
          color: var(--text-muted, #94a3b8);
          text-align: center;
        }

        .swp-cal-week.is-selected .swp-wk-tag {
          color: #1d4ed8;
        }

        html[data-theme="dark"] .swp-cal-week.is-selected .swp-wk-tag {
          color: #93c5fd;
        }

        .swp-day-cell {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 29px;
          border-radius: 7px;
          font-size: 12px;
          font-weight: 600;
          color: var(--text-main, #1e293b);
        }

        .swp-day-cell.is-muted {
          color: var(--text-muted, #94a3b8);
          opacity: 0.55;
        }

        .swp-cal-week.is-selected .swp-day-cell {
          color: #1e3a8a;
          font-weight: 700;
        }

        html[data-theme="dark"] .swp-cal-week.is-selected .swp-day-cell {
          color: #eff6ff;
        }

        .swp-day-cell.is-today {
          box-shadow: inset 0 0 0 1.5px #2563eb;
          color: #1d4ed8;
          font-weight: 800;
        }

        html[data-theme="dark"] .swp-day-cell.is-today {
          box-shadow: inset 0 0 0 1.5px #60a5fa;
          color: #93c5fd;
        }

        .swp-day-dot {
          width: 4px;
          height: 4px;
          border-radius: 50%;
          position: absolute;
          bottom: 2px;
        }

        .swp-day-dot.holiday { background: #ef4444; }
        .swp-day-dot.exam { background: #f59e0b; }
        .swp-day-dot.makeup { background: #10b981; }

        .swp-cal-foot {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding-top: 8px;
          border-top: 1px solid var(--border-color, #eef1f6);
          font-size: 10.5px;
          color: var(--text-muted, #64748b);
        }

        .swp-legend {
          display: inline-flex;
          align-items: center;
          gap: 9px;
        }

        .swp-legend-item {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-weight: 600;
        }

        .swp-legend-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
        }

        .swp-pop-jump {
          border: none;
          background: var(--nav-active-bg, #eff6ff);
          color: var(--nav-active-text, #1d4ed8);
          font-family: inherit;
          font-size: 11px;
          font-weight: 750;
          padding: 4px 9px;
          border-radius: 999px;
          cursor: pointer;
          transition: filter 140ms ease-out, transform 120ms ease-out;
        }

        .swp-pop-jump:active {
          transform: scale(0.96);
        }
      `}</style>

      <div className="swp-stepper" role="group" aria-label="Semester week navigation">
        <button
          type="button"
          className="swp-step-btn"
          disabled={selectedWeekIdx <= 0}
          onClick={() => onSelectWeek?.(Math.max(0, selectedWeekIdx - 1))}
          aria-label="Previous semester week"
          title="Previous week"
        >
          <ChevronLeft size={15} strokeWidth={2.3} aria-hidden="true" />
        </button>

        <div className="swp-divider" />

        <button
          ref={triggerRef}
          type="button"
          className="swp-trigger"
          data-open={open ? 'true' : 'false'}
          aria-expanded={open}
          aria-label={`Select semester week, currently ${currentWeek?.label || ''}`}
          onClick={handleToggle}
        >
          <span className="swp-trigger-main">
            <Calendar size={14} strokeWidth={2.1} color="#2563eb" aria-hidden="true" style={{ flexShrink: 0 }} />
            <span className="swp-week-title">Week {currentWeek.index}</span>
            <span className="swp-week-dot">·</span>
            <span className="swp-week-range">{formatCompactRange(currentWeek)}</span>
            {todayWeekIdx === selectedWeekIdx && (
              <span className="swp-badge swp-badge-current">Current</span>
            )}
            {currentStat.makeupsCount > 0 && (
              <span className="swp-badge swp-badge-makeup">
                <Zap size={10} strokeWidth={2.4} aria-hidden="true" />
                {currentStat.makeupsCount}
              </span>
            )}
          </span>
          <ChevronDown
            size={14}
            strokeWidth={2.2}
            aria-hidden="true"
            style={{
              flexShrink: 0,
              color: 'var(--text-muted, #64748b)',
              transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 170ms cubic-bezier(0.23, 1, 0.32, 1)',
            }}
          />
        </button>

        <div className="swp-divider" />

        <button
          type="button"
          className="swp-step-btn"
          disabled={selectedWeekIdx >= weeks.length - 1}
          onClick={() => onSelectWeek?.(Math.min(weeks.length - 1, selectedWeekIdx + 1))}
          aria-label="Next semester week"
          title="Next week"
        >
          <ChevronRight size={15} strokeWidth={2.3} aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div
          className={`swp-popover ${openUpward ? 'up' : 'down'}`}
          role="dialog"
          aria-label="Select week from calendar"
        >
          <div className="swp-cal-head">
            <button
              type="button"
              className="swp-month-nav"
              disabled={termMonths.length > 0 && monthIdxInTerm <= 0}
              onClick={() => stepMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft size={14} strokeWidth={2.3} aria-hidden="true" />
            </button>

            <span className="swp-cal-month-title">{monthTitle}</span>

            <button
              type="button"
              className="swp-month-nav"
              disabled={termMonths.length > 0 && monthIdxInTerm >= termMonths.length - 1}
              onClick={() => stepMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight size={14} strokeWidth={2.3} aria-hidden="true" />
            </button>
          </div>

          {termMonths.length > 1 && (
            <div className="swp-month-strip">
              {termMonths.map((m) => {
                const isActive = m.year === viewMonth.year && m.month === viewMonth.month
                return (
                  <button
                    key={m.key}
                    type="button"
                    className={`swp-month-pill ${isActive ? 'is-active' : ''}`}
                    onClick={() => setViewMonth({ year: m.year, month: m.month })}
                  >
                    {m.shortLabel}
                  </button>
                )
              })}
            </div>
          )}

          <div>
            <div className="swp-cal-weekdays" aria-hidden="true">
              <span className="swp-cal-wd">WK</span>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <span key={i} className="swp-cal-wd">{d}</span>
              ))}
            </div>

            <div className="swp-cal-rows">
              {calendarRows.map((row) => {
                const isSelected = row.weekIdx >= 0 && row.weekIdx === selectedWeekIdx
                const isValid = row.weekIdx >= 0
                return (
                  <button
                    key={row.mondayKey}
                    type="button"
                    className={`swp-cal-week ${isSelected ? 'is-selected' : ''}`}
                    disabled={!isValid}
                    aria-pressed={isSelected}
                    aria-label={isValid ? weeks[row.weekIdx].label : 'Outside term'}
                    onClick={() => {
                      if (!isValid) return
                      onSelectWeek?.(row.weekIdx)
                      setOpen(false)
                      triggerRef.current?.focus()
                    }}
                  >
                    <span className="swp-wk-tag">{row.weekNumber ? `W${row.weekNumber}` : '—'}</span>
                    {row.days.map((day) => {
                      const indicator = dateIndicators[day.key]
                      const isToday = day.key === todayKey
                      return (
                        <span
                          key={day.key}
                          className={`swp-day-cell ${!day.inMonth ? 'is-muted' : ''} ${isToday ? 'is-today' : ''}`}
                        >
                          {day.dayNum}
                          {indicator && <span className={`swp-day-dot ${indicator}`} aria-hidden="true" />}
                        </span>
                      )
                    })}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="swp-cal-foot">
            <span className="swp-legend">
              <span className="swp-legend-item">
                <span className="swp-legend-dot" style={{ background: '#ef4444' }} />
                Holiday
              </span>
              <span className="swp-legend-item">
                <span className="swp-legend-dot" style={{ background: '#f59e0b' }} />
                Exam
              </span>
              <span className="swp-legend-item">
                <span className="swp-legend-dot" style={{ background: '#10b981' }} />
                Makeup
              </span>
            </span>

            {todayWeekIdx >= 0 && selectedWeekIdx !== todayWeekIdx && (
              <button
                type="button"
                className="swp-pop-jump"
                onClick={() => {
                  onSelectWeek?.(todayWeekIdx)
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
              >
                Today
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
