import React from 'react'

function toDate(val) {
  return new Date(val + 'T12:00:00')
}

export default function AcademicCircularModal({ isOpen, onClose, term, events = [] }) {
  if (!isOpen || !term) return null

  const todayStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  const termStartStr = toDate(term.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const termEndStr = toDate(term.end_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  // Categorize events
  const holidays = events.filter((e) => e.event_type === 'holiday' || (e.is_closure && e.event_type !== 'vacation' && e.event_type !== 'exam'))
  const exams = events.filter((e) => e.event_type === 'exam')
  const vacations = events.filter((e) => e.event_type === 'vacation')

  const handlePrint = () => {
    window.print()
  }

  return (
    <>
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .circular-printable-area, .circular-printable-area * {
            visibility: visible !important;
          }
          .circular-printable-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            box-shadow: none !important;
            border: none !important;
            padding: 0 !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="modal-overlay" onClick={onClose}>
        <div
          className="modal-card"
          onClick={(e) => e.stopPropagation()}
          style={{ width: '800px', maxHeight: '92vh', overflow: 'hidden' }}
        >
          {/* Header Bar (no-print) */}
          <div
            className="no-print"
            style={{
              padding: '16px 24px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: 'var(--bg-secondary, #f8fafc)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 18 }}>📜</span>
              <b style={{ fontSize: 15, color: 'var(--text-main, #0f172a)' }}>Official Academic Circular Notice</b>
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={handlePrint}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 16px',
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, #2563eb, #3b82f6)',
                  color: '#fff',
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(37,99,235,0.2)',
                }}
              >
                🖨️ Print / Save as PDF
              </button>

              <button
                onClick={onClose}
                style={{ background: 'transparent', border: 'none', fontSize: 20, color: 'var(--text-muted, #64748b)', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* Printable Document Sheet */}
          <div style={{ flex: 1, padding: '32px 36px', overflowY: 'auto', background: '#ffffff', color: '#0f172a' }}>
            <div className="circular-printable-area" style={{ fontFamily: "'Times New Roman', Times, serif", lineHeight: 1.5 }}>
              {/* College Header */}
              <div style={{ textAlign: 'center', borderBottom: '2px solid #0f172a', paddingBottom: 16, marginBottom: 20 }}>
                <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', color: '#475569' }}>
                  Office of the Dean (Academic Programmes)
                </div>
                <h1 style={{ margin: '6px 0 2px', fontSize: 22, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                  COLLEGE OF ENGINEERING & TECHNOLOGY
                </h1>
                <div style={{ fontSize: 13, color: '#334155' }}>
                  Affiliated to State Technical University • Approved by AICTE • Accredited by NAAC (A+ Grade)
                </div>
              </div>

              {/* Reference & Date */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 20, fontWeight: 600 }}>
                <div>Ref. No: CET/ACAD/{term.academic_year.replace('–', '-')}/CIRC-018</div>
                <div>Date: {todayStr}</div>
              </div>

              {/* Circular Title */}
              <div style={{ textAlign: 'center', margin: '20px 0' }}>
                <span
                  style={{
                    display: 'inline-block',
                    fontSize: 15,
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    textDecoration: 'underline',
                    letterSpacing: '0.05em',
                  }}
                >
                  ACADEMIC CALENDAR & ACTIVITY SCHEDULE: {term.academic_year} ({term.term_name.toUpperCase()})
                </span>
              </div>

              <p style={{ fontSize: 13.5, textAlign: 'justify', marginBottom: 16 }}>
                It is hereby notified for information of all faculty members, department heads, and registered students that the
                academic instructional schedule for <b>{term.term_name} ({term.academic_year})</b> will commence on{' '}
                <b>{termStartStr}</b> and conclude on <b>{termEndStr}</b>. Below is the approved schedule of examinations, vacations,
                and institutional holidays:
              </p>

              {/* Examinations Table */}
              {exams.length > 0 && (
                <div style={{ marginBottom: 18 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, textTransform: 'uppercase', marginBottom: 6, color: '#1e293b' }}>
                    I. Examination Schedule
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9' }}>
                        <th style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'left' }}>Examination Activity</th>
                        <th style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'left' }}>Duration / Window</th>
                        <th style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'left' }}>Scope / Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exams.map((ex) => (
                        <tr key={ex.event_id}>
                          <td style={{ border: '1px solid #cbd5e1', padding: '6px 10px', fontWeight: 600 }}>{ex.title}</td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '6px 10px' }}>
                            {ex.start_date === ex.end_date ? ex.start_date : `${ex.start_date} to ${ex.end_date}`}
                          </td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '6px 10px', color: '#475569' }}>
                            {ex.target_scope || 'All Classes'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Vacations & Breaks Table */}
              {vacations.length > 0 && (
                <div style={{ marginBottom: 18 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, textTransform: 'uppercase', marginBottom: 6, color: '#1e293b' }}>
                    II. Vacations & Non-Instructional Leaves
                  </div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                    <thead>
                      <tr style={{ background: '#f1f5f9' }}>
                        <th style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'left' }}>Break / Leave Description</th>
                        <th style={{ border: '1px solid #94a3b8', padding: '6px 10px', textAlign: 'left' }}>Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vacations.map((v) => (
                        <tr key={v.event_id}>
                          <td style={{ border: '1px solid #cbd5e1', padding: '6px 10px', fontWeight: 600 }}>{v.title}</td>
                          <td style={{ border: '1px solid #cbd5e1', padding: '6px 10px' }}>
                            {v.start_date === v.end_date ? v.start_date : `${v.start_date} to ${v.end_date}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Declared Holidays */}
              {holidays.length > 0 && (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, textTransform: 'uppercase', marginBottom: 6, color: '#1e293b' }}>
                    III. Declared Public & Institutional Holidays
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px 20px', fontSize: 12 }}>
                    {holidays.map((h) => (
                      <div key={h.event_id} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dotted #cbd5e1', padding: '3px 0' }}>
                        <span style={{ fontWeight: 600 }}>{h.title}</span>
                        <span style={{ color: '#475569' }}>{h.start_date}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Attendance Note */}
              <div style={{ background: '#f8fafc', borderLeft: '4px solid #0f172a', padding: '10px 14px', fontSize: 12, marginBottom: 30 }}>
                <b>Important Instruction:</b> As per University norms, a minimum of 75% attendance in all theory and practical courses
                is mandatory to appear for the End-Semester Examination. Faculty members are advised to adhere to the contact hours schedule.
              </div>

              {/* Signature Blocks */}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 40, paddingTop: 10 }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Dr. K. S. Sharma</div>
                  <div style={{ fontSize: 12, color: '#475569' }}>Dean (Academic Programmes)</div>
                </div>

                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Dr. M. R. Kulkarni</div>
                  <div style={{ fontSize: 12, color: '#475569' }}>Principal / Director</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
