import React, { useState, useMemo } from 'react'
import axios from 'axios'
import { API_BASE } from '../../lib/config'

export default function RescheduleHubModal({
  isOpen,
  onClose,
  termId,
  sessions = [],
  makeupSessions = [],
  onReload,
}) {
  const [filterMode, setFilterMode] = useState('pending') // 'pending' | 'resolved' | 'all'
  const [processingId, setProcessingId] = useState(null)
  const [customDates, setCustomDates] = useState({})
  const [successMessage, setSuccessMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const cancelledSessions = useMemo(() => {
    return sessions.filter((s) => s.status === 'cancelled_holiday')
  }, [sessions])

  const filteredList = useMemo(() => {
    if (filterMode === 'pending') {
      return cancelledSessions.filter((s) => !s.is_compensated)
    }
    if (filterMode === 'resolved') {
      return cancelledSessions.filter((s) => s.is_compensated)
    }
    return cancelledSessions
  }, [cancelledSessions, filterMode])

  const stats = useMemo(() => {
    const total = cancelledSessions.length
    const resolved = cancelledSessions.filter((s) => s.is_compensated).length
    const pending = total - resolved
    return { total, resolved, pending }
  }, [cancelledSessions])

  if (!isOpen) return null

  const handleApproveMakeUp = async (session, targetDate) => {
    if (!targetDate) {
      setErrorMessage('Please select a valid replacement date.')
      return
    }
    try {
      setProcessingId(`${session.date}-${session.class_id}-${session.period_number}`)
      setErrorMessage('')
      await axios.post(`${API_BASE}/calendar/terms/${termId}/makeup-sessions`, {
        original_date: session.date,
        makeup_date: targetDate,
        class_id: session.class_id,
        subject_id: session.subject_id,
        teacher_id: session.teacher_id,
        room_id: session.room_id || null,
        period_number: session.period_number,
        reason: `Make-up for holiday closure on ${session.date}`,
      })
      setSuccessMessage(`Compensatory lecture successfully scheduled on ${targetDate}!`)
      setTimeout(() => setSuccessMessage(''), 3500)
      if (onReload) onReload()
    } catch (err) {
      setErrorMessage(err.response?.data?.detail || 'Failed to book make-up session.')
    } finally {
      setProcessingId(null)
    }
  }

  const handleBatchResolve = async () => {
    const pendingWithSuggestion = cancelledSessions.filter((s) => !s.is_compensated && s.suggested_replacement_date)
    if (pendingWithSuggestion.length === 0) {
      setErrorMessage('No pending sessions with recommended dates found.')
      return
    }
    try {
      setProcessingId('batch')
      setErrorMessage('')
      for (const s of pendingWithSuggestion) {
        await axios.post(`${API_BASE}/calendar/terms/${termId}/makeup-sessions`, {
          original_date: s.date,
          makeup_date: s.suggested_replacement_date,
          class_id: s.class_id,
          subject_id: s.subject_id,
          teacher_id: s.teacher_id,
          room_id: s.room_id || null,
          period_number: s.period_number,
          reason: `Auto-compensated for holiday on ${s.date}`,
        })
      }
      setSuccessMessage(`Successfully resolved ${pendingWithSuggestion.length} make-up lectures!`)
      setTimeout(() => setSuccessMessage(''), 4000)
      if (onReload) onReload()
    } catch (err) {
      setErrorMessage(err.response?.data?.detail || 'Failed during batch scheduling.')
    } finally {
      setProcessingId(null)
    }
  }

  return (
    <>
      <style>{`
        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.45);
          backdrop-filter: blur(5px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1100;
          padding: 16px;
        }
        .modal-card {
          width: 760px;
          max-width: 95vw;
          max-height: 85vh;
          background: var(--card-bg, #ffffff);
          border-radius: 18px;
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
          border: 1px solid var(--border-color, #e2e8f0);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
      `}</style>

      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-card" onClick={(e) => e.stopPropagation()}>
          {/* Header */}
          <div
            style={{
              padding: '22px 28px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: 'linear-gradient(135deg, rgba(37,99,235,0.06), rgba(16,185,129,0.06))',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 20 }}>🔄</span>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 750, color: 'var(--text-main, #0f172a)' }}>
                  Make-Up & Reschedule Resolution Hub
                </h2>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
                Review lecture sessions suspended by declared holidays and allocate compensatory teaching hours.
              </p>
            </div>
            <button
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', fontSize: 22, color: 'var(--text-muted, #64748b)', cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>

          {/* Metric Bar */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 12,
              padding: '16px 28px',
              background: 'var(--bg-secondary, #f8fafc)',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
            }}
          >
            <div style={{ padding: '10px 14px', borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#dc2626', textTransform: 'uppercase' }}>Cancelled Sessions</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#991b1b', marginTop: 2 }}>{stats.total}</div>
            </div>

            <div style={{ padding: '10px 14px', borderRadius: 10, background: '#fffbeb', border: '1px solid #fde68a' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#d97706', textTransform: 'uppercase' }}>Pending Make-Up</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#b45309', marginTop: 2 }}>{stats.pending}</div>
            </div>

            <div style={{ padding: '10px 14px', borderRadius: 10, background: '#ecfdf5', border: '1px solid #a7f3d0' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>Compensated</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#065f46', marginTop: 2 }}>{stats.resolved}</div>
            </div>
          </div>

          {/* Controls & Filter Bar */}
          <div
            style={{
              padding: '12px 28px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                { id: 'pending', label: `Pending Action (${stats.pending})` },
                { id: 'resolved', label: `Resolved (${stats.resolved})` },
                { id: 'all', label: `All (${stats.total})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilterMode(tab.id)}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    fontSize: 12,
                    fontWeight: 700,
                    border: '1px solid',
                    borderColor: filterMode === tab.id ? '#2563eb' : 'var(--border-color, #cbd5e1)',
                    background: filterMode === tab.id ? '#eff6ff' : 'transparent',
                    color: filterMode === tab.id ? '#1d4ed8' : 'var(--text-muted, #64748b)',
                    cursor: 'pointer',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {stats.pending > 0 && (
              <button
                onClick={handleBatchResolve}
                disabled={processingId === 'batch'}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 14px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, #059669, #10b981)',
                  color: '#fff',
                  border: 'none',
                  cursor: processingId === 'batch' ? 'not-allowed' : 'pointer',
                  boxShadow: '0 2px 6px rgba(16,185,129,0.25)',
                }}
              >
                ⚡ Auto-Resolve with Recommendations
              </button>
            )}
          </div>

          {/* Feedback banners */}
          {successMessage && (
            <div style={{ padding: '10px 28px', background: '#ecfdf5', color: '#065f46', fontSize: 13, fontWeight: 600 }}>
              ✓ {successMessage}
            </div>
          )}
          {errorMessage && (
            <div style={{ padding: '10px 28px', background: '#fef2f2', color: '#991b1b', fontSize: 13, fontWeight: 600 }}>
              ⚠️ {errorMessage}
            </div>
          )}

          {/* List of Sessions */}
          <div style={{ flex: 1, padding: '20px 28px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {filteredList.length === 0 ? (
              <div
                style={{
                  padding: '40px 20px',
                  textAlign: 'center',
                  color: 'var(--text-muted, #64748b)',
                  background: 'var(--bg-secondary, #f8fafc)',
                  borderRadius: 14,
                  border: '1px dashed var(--border-color, #cbd5e1)',
                }}
              >
                <div style={{ fontSize: 28, marginBottom: 8 }}>🎉</div>
                <b style={{ fontSize: 15, color: 'var(--text-main, #0f172a)' }}>No sessions in this category</b>
                <p style={{ margin: '4px 0 0', fontSize: 13 }}>All lecture compensations are up to date.</p>
              </div>
            ) : (
              filteredList.map((s, idx) => {
                const itemKey = `${s.date}-${s.class_id}-${s.period_number}`
                const isBusy = processingId === itemKey
                const recommendedDate = s.suggested_replacement_date
                const targetDate = customDates[itemKey] || recommendedDate || ''

                return (
                  <div
                    key={idx}
                    style={{
                      padding: '16px',
                      borderRadius: 12,
                      background: 'var(--card-bg, #ffffff)',
                      border: '1px solid var(--border-color, #e2e8f0)',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.02)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 800,
                              background: '#fee2e2',
                              color: '#dc2626',
                            }}
                          >
                            Period {s.period_number}
                          </span>
                          <b style={{ fontSize: 14, color: 'var(--text-main, #0f172a)' }}>
                            Class #{s.class_id} • Subject #{s.subject_id}
                          </b>
                          {s.is_compensated && (
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: 6,
                                fontSize: 11,
                                fontWeight: 800,
                                background: '#ecfdf5',
                                color: '#059669',
                              }}
                            >
                              ✓ COMPENSATED
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)', marginTop: 4 }}>
                          Cancelled on: <b>{s.date} ({s.weekday})</b> • Cause: {s.event_titles?.join(', ') || 'Institution Closure'}
                        </div>
                      </div>

                      {!s.is_compensated && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <input
                            type="date"
                            value={targetDate}
                            onChange={(e) =>
                              setCustomDates((prev) => ({
                                ...prev,
                                [itemKey]: e.target.value,
                              }))
                            }
                            style={{
                              padding: '6px 10px',
                              borderRadius: 8,
                              border: '1px solid var(--border-color, #cbd5e1)',
                              fontSize: 12,
                              background: 'var(--card-bg, #fff)',
                              color: 'var(--text-main, #0f172a)',
                            }}
                          />
                          <button
                            onClick={() => handleApproveMakeUp(s, targetDate)}
                            disabled={isBusy || !targetDate}
                            style={{
                              padding: '6px 14px',
                              borderRadius: 8,
                              fontSize: 12,
                              fontWeight: 700,
                              background: 'linear-gradient(135deg, #2563eb, #3b82f6)',
                              color: '#fff',
                              border: 'none',
                              cursor: isBusy || !targetDate ? 'not-allowed' : 'pointer',
                              opacity: !targetDate ? 0.6 : 1,
                            }}
                          >
                            {isBusy ? 'Saving...' : 'Book Make-Up'}
                          </button>
                        </div>
                      )}
                    </div>

                    {!s.is_compensated && recommendedDate && (
                      <div
                        style={{
                          fontSize: 12,
                          color: '#15803d',
                          background: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          padding: '6px 12px',
                          borderRadius: 8,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <span>💡</span>
                        <span>
                          Recommended compensation date: <b>{recommendedDate}</b> (No conflict detected for this class)
                        </span>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    </>
  )
}
