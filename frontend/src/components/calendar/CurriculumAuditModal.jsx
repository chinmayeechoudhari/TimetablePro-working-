import React, { useState, useEffect } from 'react'
import axios from 'axios'
import { API_BASE } from '../../lib/config'

export default function CurriculumAuditModal({ isOpen, onClose, termId }) {
  const [auditData, setAuditData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [filterClass, setFilterClass] = useState('all')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen || !termId) return
    async function fetchAudit() {
      try {
        setLoading(true)
        setError('')
        const res = await axios.get(`${API_BASE}/calendar/terms/${termId}/audit`)
        setAuditData(res.data)
      } catch (err) {
        setError(err.response?.data?.detail || 'Failed to load curriculum audit.')
      } finally {
        setLoading(false)
      }
    }
    fetchAudit()
  }, [isOpen, termId])

  if (!isOpen) return null

  const subjectAudits = auditData?.subject_audits || []
  const classOptions = Array.from(new Set(subjectAudits.map((s) => s.class_name)))
  const filteredAudits = filterClass === 'all' ? subjectAudits : subjectAudits.filter((s) => s.class_name === filterClass)

  const criticalCount = subjectAudits.filter((s) => s.health_status === 'critical_deficit').length
  const minorCount = subjectAudits.filter((s) => s.health_status === 'minor_deficit').length
  const onTrackCount = subjectAudits.filter((s) => s.health_status === 'healthy').length

  const handleExportCSV = () => {
    if (!subjectAudits.length) return
    const headers = ['Class', 'Subject', 'Type', 'Teacher', 'Target Hours', 'Delivered Hours', 'Make-Up Hours', 'Deficit Hours', 'Status', 'Completion %']
    const rows = subjectAudits.map((s) => [
      `"${s.class_name}"`,
      `"${s.subject_name}"`,
      `"${s.subject_type}"`,
      `"${s.teacher_name}"`,
      s.target_hours,
      s.actual_hours,
      s.compensated_hours,
      s.deficit_hours,
      `"${s.health_status}"`,
      `${s.completion_percentage}%`,
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `curriculum_audit_term_${termId}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <>
      <div className="modal-overlay" onClick={onClose}>
        <div
          className="modal-card"
          onClick={(e) => e.stopPropagation()}
          style={{ width: '840px', maxHeight: '90vh' }}
        >
          {/* Header */}
          <div
            style={{
              padding: '22px 28px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: 'linear-gradient(135deg, rgba(79,70,229,0.06), rgba(37,99,235,0.06))',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 20 }}>📊</span>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 750, color: 'var(--text-main, #0f172a)' }}>
                  Curriculum Contact Hours & Accreditation Audit
                </h2>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
                Syllabus delivery pacing analysis calibrated against NBA, NAAC & AICTE contact-hour thresholds.
              </p>
            </div>
            <button
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', fontSize: 22, color: 'var(--text-muted, #64748b)', cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>

          {/* KPI Dashboard */}
          {auditData && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 12,
                padding: '16px 28px',
                background: 'var(--bg-secondary, #f8fafc)',
                borderBottom: '1px solid var(--border-color, #e2e8f0)',
              }}
            >
              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color, #e2e8f0)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Net Teaching Days</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#2563eb', marginTop: 2 }}>
                  {auditData.net_working_days} <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted, #64748b)' }}>/ {auditData.total_calendar_days}d</span>
                </div>
              </div>

              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color, #e2e8f0)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Effective Weeks</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#7c3aed', marginTop: 2 }}>
                  {auditData.effective_teaching_weeks} <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted, #64748b)' }}>wks</span>
                </div>
              </div>

              <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color, #e2e8f0)' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>On Track Courses</div>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#059669', marginTop: 2 }}>
                  {onTrackCount} <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted, #64748b)' }}>/ {subjectAudits.length}</span>
                </div>
              </div>

              <div
                style={{
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: criticalCount > 0 ? '#fef2f2' : '#ecfdf5',
                  border: `1px solid ${criticalCount > 0 ? '#fecaca' : '#a7f3d0'}`,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: criticalCount > 0 ? '#dc2626' : '#059669', textTransform: 'uppercase' }}>
                  Deficit Alerts
                </div>
                <div style={{ fontSize: 22, fontWeight: 800, color: criticalCount > 0 ? '#991b1b' : '#065f46', marginTop: 2 }}>
                  {criticalCount + minorCount} <span style={{ fontSize: 12, fontWeight: 600 }}>subjects</span>
                </div>
              </div>
            </div>
          )}

          {/* Filters & Export Bar */}
          <div
            style={{
              padding: '12px 28px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted, #64748b)' }}>Filter Class:</span>
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--border-color, #cbd5e1)',
                  fontSize: 12.5,
                  background: 'var(--card-bg, #fff)',
                  color: 'var(--text-main, #0f172a)',
                }}
              >
                <option value="all">All Classes ({subjectAudits.length} courses)</option>
                {classOptions.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={handleExportCSV}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 14px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                background: 'var(--bg-secondary, #f8fafc)',
                color: 'var(--text-main, #334155)',
                border: '1px solid var(--border-color, #cbd5e1)',
                cursor: 'pointer',
              }}
            >
              📥 Export CSV Report
            </button>
          </div>

          {/* Table / Content */}
          <div style={{ flex: 1, padding: '20px 28px', overflowY: 'auto' }}>
            {loading ? (
              <div style={{ padding: '60px 0', textAlign: 'center', color: 'var(--text-muted, #64748b)', fontSize: 14 }}>
                Analyzing curriculum contact hours and timetable mappings...
              </div>
            ) : error ? (
              <div style={{ padding: '20px', background: '#fef2f2', color: '#991b1b', borderRadius: 10, fontSize: 13 }}>
                ⚠️ {error}
              </div>
            ) : filteredAudits.length === 0 ? (
              <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--text-muted, #64748b)', fontSize: 14 }}>
                No subjects found for this class.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {filteredAudits.map((sub) => {
                  const isCritical = sub.health_status === 'critical_deficit'
                  const isMinor = sub.health_status === 'minor_deficit'
                  const accent = isCritical ? '#ef4444' : isMinor ? '#f59e0b' : '#10b981'

                  return (
                    <div
                      key={sub.subject_id}
                      style={{
                        padding: '16px',
                        borderRadius: 12,
                        background: 'var(--card-bg, #ffffff)',
                        border: '1px solid var(--border-color, #e2e8f0)',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.02)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <b style={{ fontSize: 14.5, color: 'var(--text-main, #0f172a)' }}>{sub.subject_name}</b>
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: 6,
                                fontSize: 10.5,
                                fontWeight: 700,
                                background: '#eff6ff',
                                color: '#1d4ed8',
                                textTransform: 'uppercase',
                              }}
                            >
                              {sub.subject_type}
                            </span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)', marginTop: 3 }}>
                            Class: <b>{sub.class_name}</b> • Faculty: <b>{sub.teacher_name}</b>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {isCritical ? (
                            <span style={{ fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 8, background: '#fee2e2', color: '#b91c1c' }}>
                              ⚠️ Critical Deficit: -{sub.deficit_hours}h
                            </span>
                          ) : isMinor ? (
                            <span style={{ fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 8, background: '#fef3c7', color: '#b45309' }}>
                              ⚠️ Minor Deficit: -{sub.deficit_hours}h
                            </span>
                          ) : (
                            <span style={{ fontSize: 11, fontWeight: 800, padding: '4px 10px', borderRadius: 8, background: '#ecfdf5', color: '#047857' }}>
                              ✓ Syllabus Compliant
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Progress bar */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-muted, #64748b)', marginBottom: 4 }}>
                          <span>
                            Delivered: <b>{sub.total_delivered}h</b> ({sub.actual_hours}h regular + {sub.compensated_hours}h make-up)
                          </span>
                          <span>
                            Target: <b>{sub.target_hours}h</b> ({sub.completion_percentage}%)
                          </span>
                        </div>
                        <div style={{ width: '100%', height: 7, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${sub.completion_percentage}%`,
                              height: '100%',
                              borderRadius: 999,
                              background: accent,
                              transition: 'width 0.4s ease',
                            }}
                          />
                        </div>
                      </div>

                      {isCritical && (
                        <div style={{ fontSize: 11.5, color: '#b91c1c', background: '#fef2f2', padding: '6px 12px', borderRadius: 8 }}>
                          💡 <b>Accreditation Action:</b> Allocate at least {sub.deficit_hours} compensatory make-up lectures before term end to satisfy curriculum standards.
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
