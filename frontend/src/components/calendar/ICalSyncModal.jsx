import React, { useState } from 'react'
import { API_BASE } from '../../lib/config'

export default function ICalSyncModal({ isOpen, onClose, termId, termName, academicYear }) {
  const [filterType, setFilterType] = useState('all') // 'all' | 'holidays' | 'exams' | 'closures'
  const [copied, setCopied] = useState(false)

  if (!isOpen) return null

  const downloadUrl = `${API_BASE}/calendar/terms/${termId}/export.ics?filter=${filterType}`
  const fullWebcalUrl = downloadUrl.startsWith('http')
    ? downloadUrl
    : `${window.location.origin}${downloadUrl}`

  const handleCopyLink = () => {
    navigator.clipboard.writeText(fullWebcalUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <>
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ width: '620px' }}>
          {/* Header */}
          <div
            style={{
              padding: '22px 28px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: 'linear-gradient(135deg, rgba(37,99,235,0.06), rgba(59,130,246,0.06))',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 20 }}>📅</span>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 750, color: 'var(--text-main, #0f172a)' }}>
                  Sync & Subscribe to Calendar
                </h2>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted, #64748b)' }}>
                Keep your personal Google Calendar, Apple Calendar, or Outlook updated in real time.
              </p>
            </div>
            <button
              onClick={onClose}
              style={{ background: 'transparent', border: 'none', fontSize: 22, color: 'var(--text-muted, #64748b)', cursor: 'pointer' }}
            >
              ✕
            </button>
          </div>

          <div style={{ padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Filter Scope Selection */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted, #64748b)', textTransform: 'uppercase', marginBottom: 8 }}>
                1. Select Export Scope
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {[
                  { id: 'all', label: 'All Calendar Events', icon: '🎓' },
                  { id: 'holidays', label: 'Holidays & Closures', icon: '🏖️' },
                  { id: 'exams', label: 'Examinations Only', icon: '📝' },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setFilterType(item.id)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid',
                      borderColor: filterType === item.id ? '#2563eb' : 'var(--border-color, #cbd5e1)',
                      background: filterType === item.id ? '#eff6ff' : 'var(--card-bg, #ffffff)',
                      color: filterType === item.id ? '#1d4ed8' : 'var(--text-main, #0f172a)',
                      fontSize: 12.5,
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span>{item.icon}</span>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Live Subscription URL */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted, #64748b)', textTransform: 'uppercase', marginBottom: 8 }}>
                2. Live Calendar Feed URL
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type="text"
                  readOnly
                  value={fullWebcalUrl}
                  style={{
                    flex: 1,
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1px solid var(--border-color, #cbd5e1)',
                    background: 'var(--bg-secondary, #f8fafc)',
                    color: 'var(--text-main, #0f172a)',
                    fontSize: 12.5,
                    fontFamily: 'monospace',
                  }}
                />
                <button
                  onClick={handleCopyLink}
                  style={{
                    padding: '10px 16px',
                    borderRadius: 10,
                    background: copied ? '#059669' : '#2563eb',
                    color: '#fff',
                    border: 'none',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {copied ? '✓ Copied!' : 'Copy Feed Link'}
                </button>
              </div>
            </div>

            {/* Download .ICS File Action */}
            <div
              style={{
                padding: '14px 18px',
                borderRadius: 12,
                background: 'var(--bg-secondary, #f8fafc)',
                border: '1px solid var(--border-color, #e2e8f0)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <b style={{ fontSize: 13, color: 'var(--text-main, #0f172a)' }}>Download Standard .iCS File</b>
                <div style={{ fontSize: 12, color: 'var(--text-muted, #64748b)', marginTop: 2 }}>
                  Import once into any calendar application without continuous webcal sync.
                </div>
              </div>
              <a
                href={downloadUrl}
                download
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 16px',
                  borderRadius: 8,
                  background: 'var(--card-bg, #ffffff)',
                  border: '1px solid var(--border-color, #cbd5e1)',
                  color: 'var(--text-main, #0f172a)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  textDecoration: 'none',
                  cursor: 'pointer',
                }}
              >
                📥 Download .ics
              </a>
            </div>

            {/* Quick Setup Instructions */}
            <div style={{ background: '#f8fafc', padding: '14px 18px', borderRadius: 12, fontSize: 12, color: 'var(--text-muted, #64748b)', lineHeight: 1.5 }}>
              <b style={{ color: 'var(--text-main, #0f172a)', display: 'block', marginBottom: 4 }}>How to subscribe:</b>
              • <b>Google Calendar:</b> Click "+" next to <i>Other calendars</i> → <i>From URL</i> → Paste the copied link.<br />
              • <b>Apple Calendar (Mac/iOS):</b> Select <i>File</i> → <i>New Calendar Subscription</i> → Paste link.<br />
              • <b>Outlook:</b> Click <i>Add Calendar</i> → <i>Subscribe from web</i>.
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
