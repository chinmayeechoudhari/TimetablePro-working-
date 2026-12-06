import React from 'react'

function toDate(value) {
  return new Date(value + 'T12:00:00')
}

export default function DayInspectorDrawer({
  isOpen,
  onClose,
  selectedDate,
  events = [],
  sessions = [],
  makeupSessions = [],
  term,
  onOpenAddEvent,
  onEditEvent,
  onDeleteEvent,
  onOpenMakeUpHub,
  onDeclareWorkingDay,
}) {
  if (!isOpen || !selectedDate) return null

  const d = toDate(selectedDate)
  const weekdayName = d.toLocaleDateString('en-GB', { weekday: 'long' })
  const formattedDate = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

  // Find events on this date
  const dayEvents = events.filter((e) => e.start_date <= selectedDate && e.end_date >= selectedDate)
  const isOverride = dayEvents.some((e) => e.is_working_day_override)
  const isClosure = dayEvents.some((e) => e.is_closure) && !isOverride
  const workingDays = new Set(term?.working_days || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
  const isNormalWorking = workingDays.has(weekdayName)
  const isInstructional = (isNormalWorking || isOverride) && !isClosure

  // Sessions for this date
  const daySessions = sessions.filter((s) => s.date === selectedDate)
  const scheduledSessions = daySessions.filter((s) => s.status === 'scheduled')
  const cancelledSessions = daySessions.filter((s) => s.status === 'cancelled_holiday')
  const dayMakeups = daySessions.filter((s) => s.status === 'makeup_session')

  return (
    <>
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
        @keyframes fadeInDrawer {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .day-drawer-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.4);
          backdrop-filter: blur(4px);
          z-index: 1050;
          display: flex;
          justify-content: flex-end;
          animation: fadeInDrawer 0.2s ease-out;
        }
        .day-drawer-panel {
          width: 440px;
          max-width: 90vw;
          height: 100%;
          background: var(--card-bg, #ffffff);
          color: var(--text-main, #0f172a);
          box-shadow: -10px 0 35px rgba(0, 0, 0, 0.15);
          display: flex;
          flex-direction: column;
          animation: slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1);
          overflow: hidden;
          border-left: 1px solid var(--border-color, #e2e8f0);
        }
      `}</style>

      <div className="day-drawer-backdrop" onClick={onClose}>
        <div className="day-drawer-panel" onClick={(e) => e.stopPropagation()}>
          {/* Header */}
          <div
            style={{
              padding: '22px 24px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: 'linear-gradient(135deg, rgba(37,99,235,0.04) 0%, rgba(109,40,217,0.04) 100%)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#2563eb' }}>
                {weekdayName}
              </div>
              <h2 style={{ margin: '4px 0 8px', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--text-main, #0f172a)' }}>
                {formattedDate}
              </h2>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {isInstructional ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '3px 10px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      background: '#ecfdf5',
                      color: '#059669',
                      border: '1px solid #a7f3d0',
                    }}
                  >
                    ● Instructional Teaching Day
                  </span>
                ) : isClosure ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '3px 10px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      background: '#fef2f2',
                      color: '#dc2626',
                      border: '1px solid #fecaca',
                    }}
                  >
                    ● Non-Instructional / Closure
                  </span>
                ) : (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '3px 10px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      background: '#f8fafc',
                      color: '#64748b',
                      border: '1px solid #e2e8f0',
                    }}
                  >
                    ● Weekend / Non-Working Day
                  </span>
                )}
                {isOverride && (
                  <span
                    style={{
                      padding: '3px 8px',
                      borderRadius: 6,
                      fontSize: 10,
                      fontWeight: 800,
                      background: '#eff6ff',
                      color: '#1d4ed8',
                    }}
                  >
                    Override Active
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted, #64748b)',
                fontSize: 20,
                cursor: 'pointer',
                padding: '4px 8px',
                borderRadius: 8,
              }}
            >
              ✕
            </button>
          </div>

          {/* Quick Actions Bar */}
          <div
            style={{
              padding: '12px 24px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: 'var(--card-bg, #ffffff)',
              display: 'flex',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <button
              onClick={() => onOpenAddEvent(selectedDate)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '6px 12px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 600,
                background: 'linear-gradient(135deg, #2563eb, #3b82f6)',
                color: '#fff',
                border: 'none',
                cursor: 'pointer',
                boxShadow: '0 2px 6px rgba(37,99,235,0.2)',
              }}
            >
              + Add Event
            </button>

            {!isInstructional && (
              <button
                onClick={() => onDeclareWorkingDay(selectedDate)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  background: '#f0fdf4',
                  color: '#15803d',
                  border: '1px solid #bbf7d0',
                  cursor: 'pointer',
                }}
              >
                💼 Declare Working Day
              </button>
            )}

            {cancelledSessions.length > 0 && (
              <button
                onClick={() => onOpenMakeUpHub(selectedDate)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 600,
                  background: '#fffbeb',
                  color: '#b45309',
                  border: '1px solid #fde68a',
                  cursor: 'pointer',
                }}
              >
                🔄 Re-schedule ({cancelledSessions.length})
              </button>
            )}
          </div>

          {/* Drawer Scrollable Content */}
          <div style={{ flex: 1, padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 24 }}>
            {/* Events List */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 750, color: 'var(--text-muted, #64748b)', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 12 }}>
                College Events & Notices ({dayEvents.length})
              </div>

              {dayEvents.length === 0 ? (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: 12,
                    background: 'var(--bg-secondary, #f8fafc)',
                    border: '1px dashed var(--border-color, #cbd5e1)',
                    textAlign: 'center',
                    fontSize: 13,
                    color: 'var(--text-muted, #64748b)',
                  }}
                >
                  No special calendar events recorded for this date.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {dayEvents.map((evt) => {
                    const isHoliday = evt.event_type === 'holiday' || evt.is_closure
                    const isExam = evt.event_type === 'exam'
                    const isVacation = evt.event_type === 'vacation'
                    const accent = isHoliday ? '#ef4444' : isExam ? '#f59e0b' : isVacation ? '#8b5cf6' : '#3b82f6'

                    return (
                      <div
                        key={evt.event_id}
                        style={{
                          padding: '14px',
                          borderRadius: 12,
                          background: 'var(--card-bg, #ffffff)',
                          border: `1px solid var(--border-color, #e2e8f0)`,
                          borderLeft: `4px solid ${accent}`,
                          boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <b style={{ fontSize: 14, color: 'var(--text-main, #0f172a)' }}>{evt.title}</b>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              onClick={() => onEditEvent(evt)}
                              style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 13, color: '#64748b', padding: '2px 4px' }}
                              title="Edit event"
                            >
                              ✏️
                            </button>
                            <button
                              onClick={() => onDeleteEvent(evt.event_id)}
                              style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 13, color: '#ef4444', padding: '2px 4px' }}
                              title="Delete event"
                            >
                              🗑️
                            </button>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 6,
                              background: isHoliday ? '#fee2e2' : isExam ? '#fef3c7' : '#ede9fe',
                              color: accent,
                              textTransform: 'uppercase',
                            }}
                          >
                            {evt.event_type}
                          </span>

                          {evt.target_scope && evt.target_scope !== 'All Institution' && (
                            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: '#e0f2fe', color: '#0369a1', fontWeight: 600 }}>
                              🎯 {evt.target_scope}
                            </span>
                          )}

                          {evt.reserved_rooms && (
                            <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: '#fef3c7', color: '#92400e', fontWeight: 600 }}>
                              📍 {evt.reserved_rooms}
                            </span>
                          )}
                        </div>

                        {evt.notes && (
                          <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)', marginTop: 8, lineHeight: 1.4 }}>
                            {evt.notes}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Make-Up Sessions on this Day */}
            {dayMakeups.length > 0 && (
              <div>
                <div style={{ fontSize: 12, fontWeight: 750, color: '#059669', letterSpacing: '0.04em', textTransform: 'uppercase', marginBottom: 12 }}>
                  Compensatory Make-Up Classes ({dayMakeups.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {dayMakeups.map((s, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 10,
                        background: '#f0fdf4',
                        border: '1px solid #bbf7d0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: '#166534' }}>
                          Period {s.period_number || 'Extra'}: {s.event_titles?.[0] || 'Make-Up Session'}
                        </div>
                        <div style={{ fontSize: 11.5, color: '#15803d', marginTop: 3 }}>
                          Replaces lecture originally lost on {s.original_date}
                        </div>
                      </div>
                      <span style={{ fontSize: 10.5, fontWeight: 800, background: '#22c55e', color: '#fff', padding: '3px 8px', borderRadius: 6 }}>
                        COMPENSATED
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Scheduled Timetable Sessions */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 750, color: 'var(--text-muted, #64748b)', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                  Timetable Classes ({scheduledSessions.length + cancelledSessions.length})
                </div>
                {cancelledSessions.length > 0 && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: '#dc2626' }}>
                    ⚠️ {cancelledSessions.length} Suspended by Closure
                  </span>
                )}
              </div>

              {scheduledSessions.length === 0 && cancelledSessions.length === 0 ? (
                <div
                  style={{
                    padding: '24px',
                    borderRadius: 12,
                    background: 'var(--bg-secondary, #f8fafc)',
                    border: '1px dashed var(--border-color, #cbd5e1)',
                    textAlign: 'center',
                    fontSize: 13,
                    color: 'var(--text-muted, #64748b)',
                  }}
                >
                  No scheduled timetable classes for this day.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {scheduledSessions.map((s, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 10,
                        background: 'var(--card-bg, #ffffff)',
                        border: '1px solid var(--border-color, #e2e8f0)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 6,
                            background: '#eff6ff',
                            color: '#2563eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 12,
                            fontWeight: 800,
                          }}
                        >
                          P{s.period_number}
                        </span>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-main, #0f172a)' }}>
                            Class #{s.class_id} • Subject #{s.subject_id}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted, #64748b)' }}>
                            Teacher #{s.teacher_id} • Room #{s.room_id || 'TBD'}
                          </div>
                        </div>
                      </div>
                      <span style={{ fontSize: 10.5, fontWeight: 700, color: '#059669', background: '#ecfdf5', padding: '2px 8px', borderRadius: 6 }}>
                        Active
                      </span>
                    </div>
                  ))}

                  {cancelledSessions.map((s, idx) => (
                    <div
                      key={`canc-${idx}`}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 10,
                        background: '#fef2f2',
                        border: '1px solid #fecaca',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span
                          style={{
                            width: 26,
                            height: 26,
                            borderRadius: 6,
                            background: '#fee2e2',
                            color: '#dc2626',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 12,
                            fontWeight: 800,
                          }}
                        >
                          P{s.period_number}
                        </span>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#991b1b', textDecoration: 'line-through' }}>
                            Class #{s.class_id} • Subject #{s.subject_id}
                          </div>
                          <div style={{ fontSize: 11, color: '#b91c1c' }}>
                            {s.is_compensated ? 'Compensated by make-up session' : 'Suspended for holiday'}
                          </div>
                        </div>
                      </div>

                      {s.is_compensated ? (
                        <span style={{ fontSize: 10.5, fontWeight: 800, color: '#059669', background: '#ecfdf5', padding: '2px 8px', borderRadius: 6 }}>
                          Resolved
                        </span>
                      ) : (
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: '#dc2626', background: '#fee2e2', padding: '2px 8px', borderRadius: 6 }}>
                          Cancelled
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
