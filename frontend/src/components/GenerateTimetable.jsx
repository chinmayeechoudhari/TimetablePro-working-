import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { useNavigate } from 'react-router-dom'

import { API_BASE } from '../lib/config'
const BASE = API_BASE

function Icon({ name, size = 20, stroke = 1.9 }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: stroke,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  }

  const paths = {
    bolt: (
      <>
        <path d="M13 3 5 13.5h5.5L11 21l8-11h-5.5L13 3Z" />
      </>
    ),
    listChecks: (
      <>
        <path d="m3.5 6 1.6 1.6L8.5 4" />
        <path d="M12 6h8.5" />
        <path d="m3.5 13 1.6 1.6L8.5 11" />
        <path d="M12 13h8.5" />
        <path d="m3.5 20 1.6 1.6 3.4-3.6" />
        <path d="M12 20h8.5" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3.2" />
        <path d="M19.4 13a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V19a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H4a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H10a1.6 1.6 0 0 0 1-1.5V4a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V10a1.6 1.6 0 0 0 1.5 1H20a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z" />
      </>
    ),
    check: (
      <>
        <path d="m5 12 4 4L19 6" />
      </>
    ),
    checkCircle: (
      <>
        <circle cx="12" cy="12" r="9.2" />
        <path d="m8 12.3 2.6 2.6L16.2 9" />
      </>
    ),
    alertTriangle: (
      <>
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
        <path d="M10.3 3.9 2.6 17.5A1.6 1.6 0 0 0 4 20h16a1.6 1.6 0 0 0 1.4-2.5L13.7 3.9a1.6 1.6 0 0 0-2.8 0Z" />
      </>
    ),
    xCircle: (
      <>
        <circle cx="12" cy="12" r="9.2" />
        <path d="m9 9 6 6" />
        <path d="m15 9-6 6" />
      </>
    ),
    refresh: (
      <>
        <path d="M3 12a9 9 0 0 1 15.3-6.4L21 8" />
        <path d="M21 4v4h-4" />
        <path d="M21 12a9 9 0 0 1-15.3 6.4L3 16" />
        <path d="M3 20v-4h4" />
      </>
    ),
    grid: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),
    arrowRight: (
      <>
        <path d="M4 12h16" />
        <path d="m13 5 7 7-7 7" />
      </>
    ),
  }

  return <svg {...common}>{paths[name]}</svg>
}

function parseChecklistItem(msg, kind) {
  const savedValidMatch = msg.match(/^Saved constraint (\d+) is valid/i)
  if (savedValidMatch) {
    return {
      isSavedConstraintValid: true,
      constraintId: savedValidMatch[1],
      title: `Constraint #${savedValidMatch[1]}`,
      detail: 'Validated and ready to apply.',
      category: 'Constraints',
      route: '/constraints',
      routeLabel: 'Manage',
    }
  }

  const savedInvalidMatch = msg.match(/^Saved constraint (\d+) is invalid:/i)
  if (savedInvalidMatch) {
    const cid = savedInvalidMatch[1]
    const isEnvelopeError =
      msg.includes('Extra inputs are not permitted') || msg.includes('Field required')
    return {
      title: `Saved Constraint #${cid}`,
      detail: isEnvelopeError
        ? `Constraint #${cid} has a scope/schema mismatch for weekly generation. Remove or recreate it in Constraints.`
        : msg,
      rawDetail: isEnvelopeError ? msg : null,
      category: 'Constraints',
      route: '/constraints',
      routeLabel: 'Fix in Constraints',
    }
  }

  if (msg.startsWith('Academic structure OK:')) {
    return {
      title: 'Academic Structure',
      detail: msg.replace(/^Academic structure OK:\s*/i, ''),
      category: 'Structure',
    }
  }
  if (msg.includes('No academic structure')) {
    return {
      title: 'Academic Structure',
      detail: msg,
      category: 'Structure',
      route: '/academic-structure',
      routeLabel: 'Configure',
    }
  }
  if (msg.includes('configured subject') || msg.includes('Missing subject copies')) {
    return {
      title: 'Division Curriculum',
      detail: msg,
      category: 'Subjects',
      route: '/subjects',
      routeLabel: 'Open Subjects',
    }
  }
  if (msg.includes('teaching assignment') || msg.includes('teacher assignment')) {
    return {
      title: 'Division Faculty Coverage',
      detail: msg,
      category: 'Faculty',
      route: '/faculty-assignments',
      routeLabel: 'Assign Faculty',
    }
  }
  if (msg.startsWith('Slot capacity OK:') || msg.includes('timeslots')) {
    return {
      title: 'Weekly Slot Capacity',
      detail: msg.replace(/^Slot capacity OK:\s*/i, ''),
      category: 'Schedule Grid',
      route: '/timeslots',
      routeLabel: 'View Slots',
    }
  }
  if (
    msg.includes('subjects have at least one teacher') ||
    msg.includes('subjects have no teacher')
  ) {
    return {
      title: 'Subject-Faculty Mapping',
      detail: msg,
      category: 'Faculty',
      route: '/faculty-assignments',
      routeLabel: 'Fix Assignments',
    }
  }
  if (msg.startsWith('Lab matching OK:') || msg.includes('lab room')) {
    return {
      title: 'Lab Room Capacity',
      detail: msg.replace(/^Lab matching OK:\s*/i, ''),
      category: 'Infrastructure',
      route: '/rooms',
      routeLabel: 'View Rooms',
    }
  }
  if (
    msg.includes('teachers have at least one subject') ||
    msg.includes('teachers have no subjects')
  ) {
    return {
      title: 'Faculty Workload Allocation',
      detail: msg,
      category: 'Faculty',
      route: '/faculty-assignments',
      routeLabel: 'Assign Subjects',
    }
  }
  if (msg.includes('No rooms found')) {
    return {
      title: 'Classrooms & Labs',
      detail: msg,
      category: 'Infrastructure',
      route: '/rooms',
      routeLabel: 'Add Rooms',
    }
  }
  if (msg.includes('No subjects found')) {
    return {
      title: 'Curriculum Subjects',
      detail: msg,
      category: 'Subjects',
      route: '/subjects',
      routeLabel: 'Add Subjects',
    }
  }
  if (msg.includes('No saved user constraints')) {
    return {
      title: 'Saved Constraints',
      detail: msg,
      category: 'Constraints',
    }
  }

  return {
    title: kind === 'issue' ? 'Blocking Issue' : kind === 'warning' ? 'Advisory Notice' : 'Preflight Check',
    detail: msg,
    category: 'System',
  }
}

export default function GenerateTimetable() {
  const [taskId, setTaskId]             = useState(null)
  const [status, setStatus]             = useState(null)
  const [result, setResult]             = useState(null)
  const [error, setError]               = useState(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [elapsed, setElapsed]           = useState(0)
  const [validation, setValidation]     = useState(null)   // preflight result
  const [validating, setValidating]     = useState(false)  // loading state
  const [diagnosis, setDiagnosis]       = useState(null)   // post-failure diagnosis
  const [draftVersion, setDraftVersion] = useState(null)   // newly created semester draft
  const [draftError, setDraftError]     = useState(null)   // draft creation error
  const [isCreatingDraft, setIsCreatingDraft] = useState(false)
  const intervalRef                     = useRef(null)
  const timerRef                        = useRef(null)
  const navigate                        = useNavigate()

  // Run preflight check on mount and after each generation attempt
  async function runValidation() {
    setValidating(true)
    try {
      const res = await axios.get(`${BASE}/validate`)
      setValidation(res.data)
    } catch {
      setValidation(null)
    } finally {
      setValidating(false)
    }
  }

  useEffect(() => {
    runValidation()
    const handleUpdate = () => runValidation()
    window.addEventListener('availabilityUpdated', handleUpdate)
    return () => window.removeEventListener('availabilityUpdated', handleUpdate)
  }, [])

  async function startGenerate() {
    setError(null); setResult(null); setStatus(null)
    setElapsed(0); setDiagnosis(null)
    setDraftVersion(null); setDraftError(null)
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null }
    if (timerRef.current)    { clearInterval(timerRef.current);    timerRef.current = null }
    setIsGenerating(true)
    timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000)
    try {
      const res = await axios.post(`${BASE}/generate`)
      if (res.data?.status === 'error') {
        setError(res.data?.message || 'Failed to start generation')
        setIsGenerating(false)
        clearInterval(timerRef.current)
        return
      }
      setTaskId(res.data?.task_id || null)
      setStatus(res.data?.status || 'running')
      // Immediately trigger first poll
      if (res.data?.task_id) {
        pollStatus(res.data.task_id)
      }
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Failed to start generation')
      setIsGenerating(false)
      clearInterval(timerRef.current)
    }
  }

  async function createSemesterDraft() {
    setIsCreatingDraft(true)
    setDraftVersion(null)
    setDraftError(null)
    try {
      // Fetch the active term so we know which term_id to use
      const termsRes = await axios.get(`${BASE}/calendar/terms`)
      const activeTerm = (termsRes.data || []).find(t => t.status === 'active') || (termsRes.data || [])[0]
      if (!activeTerm) {
        setDraftError('No active semester found — create one in Academic Calendar first.')
        return
      }

      // Check if there are approved closure events (holidays)
      const eventsRes = await axios.get(`${BASE}/calendar/terms/${activeTerm.term_id}/events`).catch(() => ({ data: [] }))
      const hasClosures = (eventsRes.data || []).some(e => e.is_closure && e.approval_status === 'approved')

      let draftRes
      if (hasClosures) {
        // Run full date-aware CP-SAT makeup optimizer expanding from the freshly solved weekly template
        draftRes = await axios.post(
          `${BASE}/semester/terms/${activeTerm.term_id}/optimize`,
          { rebuild_from_weekly: true, include_sessions: false },
          { timeout: 180000 }
        )
      } else {
        draftRes = await axios.post(`${BASE}/semester/terms/${activeTerm.term_id}/versions/draft`, null, {
          params: { notes: 'Auto-created after solver re-run' }
        })
      }
      setDraftVersion(draftRes.data)
    } catch (err) {
      const detail = err?.response?.data?.detail
      setDraftError(typeof detail === 'string' ? detail : (err?.message || 'Could not create semester draft.'))
    } finally {
      setIsCreatingDraft(false)
    }
  }

  async function pollStatus(id) {
    try {
      const res = await axios.get(`${BASE}/generate/status/${id}`)
      const s = res.data?.status
      setStatus(s)
      if (s === 'done' || s === 'error') {
        const r = res.data?.result ?? null
        setResult(r)
        if (s === 'error' || r?.status === 'error') {
          setError(res.data?.message || r?.message || 'Generation error')
        }
        if (r?.status === 'no_solution' && r?.diagnosis) {
          setDiagnosis(r.diagnosis)
        }
        clearInterval(intervalRef.current); intervalRef.current = null
        clearInterval(timerRef.current);    timerRef.current = null
        setIsGenerating(false)
        // Automatically expand the new weekly template into a semester draft
        if (s === 'done' && r?.status === 'success') {
          createSemesterDraft()
        }
      }
    } catch (err) {
      setError(err?.response?.data?.detail || err?.message || 'Failed to fetch status')
      clearInterval(intervalRef.current); intervalRef.current = null
      clearInterval(timerRef.current);    timerRef.current = null
      setIsGenerating(false)
    }
  }

  useEffect(() => {
    if (!taskId) return
    intervalRef.current = setInterval(() => pollStatus(taskId), 800)
    return () => {
      clearInterval(intervalRef.current)
      clearInterval(timerRef.current)
    }
  }, [taskId])

  const showRunning  = isGenerating && status !== 'done'
  const solverFailed = status === 'done' && result?.status === 'no_solution'
  const solverOk     = status === 'done' && result?.status === 'success'

  // Generate button is disabled while generating OR if validation has issues
  const canGenerate  = !isGenerating && (validation?.ready !== false)

  const parsedIssues = (validation?.issues || []).map(msg => ({
    kind: 'issue',
    msg,
    ...parseChecklistItem(msg, 'issue'),
  }))
  const parsedWarnings = (validation?.warnings || []).map(msg => ({
    kind: 'warning',
    msg,
    ...parseChecklistItem(msg, 'warning'),
  }))
  const parsedPassed = (validation?.passed || []).map(msg => ({
    kind: 'passed',
    msg,
    ...parseChecklistItem(msg, 'passed'),
  }))

  const validSavedConstraints = parsedPassed.filter(item => item.isSavedConstraintValid)
  const corePassedChecks = parsedPassed.filter(item => !item.isSavedConstraintValid)
  const alertChecks = [...parsedIssues, ...parsedWarnings]
  const totalCheckCount =
    parsedIssues.length + parsedWarnings.length + parsedPassed.length

  return (
    <div className="generate-page">

      {/* ambient background tint */}
      <div className="ambient-bg" aria-hidden="true">
        <span className="ambient-blob ambient-blob-a" />
        <span className="ambient-blob ambient-blob-b" />
        <span className="ambient-blob ambient-blob-c" />
      </div>

      <div className="generate-content">

        {/* =========================================================
            HERO
        ========================================================= */}

        <section className="generate-hero">

          <div className="generate-watermark" aria-hidden="true">
            <svg viewBox="0 0 620 220" fill="none">
              <circle cx="120" cy="70" r="9" stroke="currentColor" strokeWidth="2" />
              <circle cx="235" cy="135" r="9" stroke="currentColor" strokeWidth="2" />
              <circle cx="350" cy="55" r="9" stroke="currentColor" strokeWidth="2" />
              <circle cx="465" cy="140" r="9" stroke="currentColor" strokeWidth="2" />
              <circle cx="560" cy="75" r="9" stroke="currentColor" strokeWidth="2" />
              <path d="M128 74 227 131" stroke="currentColor" strokeWidth="2" />
              <path d="M243 130 342 60" stroke="currentColor" strokeWidth="2" />
              <path d="M358 60 457 135" stroke="currentColor" strokeWidth="2" />
              <path d="M473 136 552 79" stroke="currentColor" strokeWidth="2" />
              <path d="M126 66 344 52" stroke="currentColor" strokeWidth="2" />
            </svg>
          </div>

          <div className="hero-left">

            <div className="hero-icon">
              <Icon name="bolt" size={32} stroke={1.7} />
            </div>

            <div>
              <div className="eyebrow">ACADEMIC SCHEDULING</div>

              <h1>Generate Timetable</h1>

              <div className="hero-subtitle">CP-SAT Solver</div>

              <p>Run the constraint solver to generate a conflict-free timetable for every class.</p>
            </div>

          </div>

        </section>


        {/* =========================================================
            SOLVER OVERVIEW CHIPS
        ========================================================= */}

        <section className="solver-chip-row">
          <div className="solver-chip">
            <Icon name="settings" size={16} />
            <span>Algorithm</span>
            <strong>CP-SAT (OR-Tools)</strong>
          </div>
          <div className="solver-chip">
            <Icon name="grid" size={16} />
            <span>Constraints</span>
            <strong>S1 max · S2 no-consec · S3 spread</strong>
          </div>
          <div className="solver-chip">
            <Icon name="refresh" size={16} />
            <span>Timeout</span>
            <strong>60s max</strong>
          </div>
          <div className="solver-chip">
            <Icon name="checkCircle" size={16} />
            <span>Output</span>
            <strong>Saved automatically</strong>
          </div>
        </section>


        {/* =========================================================
            CHECKLIST
        ========================================================= */}

        <section className="directory-card checklist-card">

          <div className="directory-header">
            <div className="directory-title-block">
              <div className="directory-eyebrow">BEFORE YOU GENERATE</div>

              <div className="directory-title-row">
                <div className="directory-main-icon">
                  <Icon name="listChecks" size={22} />
                </div>

                <div>
                  <h2>Pre-Generation Checklist</h2>
                  <p>System readiness checks verified before running the CP-SAT solver.</p>
                </div>
              </div>
            </div>

            <div className="checklist-header-actions">
              {validation && (
                <div className="checklist-kpi-strip" aria-label="Check counts">
                  <span className="kpi-pill kpi-pass">
                    <span className="kpi-dot" />
                    {parsedPassed.length} Passed
                  </span>
                  {parsedWarnings.length > 0 && (
                    <span className="kpi-pill kpi-warn">
                      <span className="kpi-dot" />
                      {parsedWarnings.length} Warning{parsedWarnings.length > 1 ? 's' : ''}
                    </span>
                  )}
                  {parsedIssues.length > 0 && (
                    <span className="kpi-pill kpi-issue">
                      <span className="kpi-dot" />
                      {parsedIssues.length} Blocking
                    </span>
                  )}
                </div>
              )}

              <button
                type="button"
                className="refresh-button"
                onClick={runValidation}
                disabled={validating}
              >
                <Icon name="refresh" size={14} />
                {validating ? 'Checking…' : 'Refresh'}
              </button>
            </div>
          </div>

          {validating && !validation && (
            <div className="checklist-loading">
              <span className="checklist-loading-spinner" />
              Running preflight checks...
            </div>
          )}

          {validation && (
            <div className="checklist-body">
              <div className={`checklist-summary ${validation.ready ? 'summary-ready' : 'summary-blocked'}`}>
                <div className="checklist-summary-left">
                  <div className="summary-icon-badge">
                    <Icon name={validation.ready ? 'checkCircle' : 'xCircle'} size={18} />
                  </div>
                  <div>
                    <div className="summary-tag">
                      {validation.ready ? 'PREFLIGHT PASSED · READY TO SOLVE' : 'ACTION REQUIRED · SOLVER BLOCKED'}
                    </div>
                    <div className="summary-title">{validation.summary}</div>
                  </div>
                </div>

                <div className="summary-fraction">
                  <strong>{parsedPassed.length}</strong>
                  <span>/ {totalCheckCount} checks verified</span>
                </div>
              </div>

              <div className="checklist-grid">
                {alertChecks.map((item, i) => (
                  <div
                    key={`alert-${i}`}
                    className={`check-card check-card-span check-card-${item.kind}`}
                    style={{ animationDelay: `${i * 25}ms` }}
                  >
                    <div className={`check-badge check-badge-${item.kind}`}>
                      <Icon name={item.kind === 'issue' ? 'xCircle' : 'alertTriangle'} size={16} />
                    </div>

                    <div className="check-card-main">
                      <div className="check-card-top">
                        <span className="check-category">{item.category}</span>
                        <span className={`check-status-pill pill-${item.kind}`}>
                          {item.kind === 'issue' ? 'Blocking' : 'Warning'}
                        </span>
                      </div>
                      <div className="check-title">{item.title}</div>
                      <div className="check-detail">{item.detail}</div>

                      {item.rawDetail && (
                        <details className="check-raw-details">
                          <summary>Technical validation details</summary>
                          <pre>{item.rawDetail}</pre>
                        </details>
                      )}
                    </div>

                    {item.route && (
                      <button
                        type="button"
                        className="check-fix-button"
                        onClick={() => navigate(item.route)}
                      >
                        {item.routeLabel || 'Fix'}
                        <Icon name="arrowRight" size={13} />
                      </button>
                    )}
                  </div>
                ))}

                {corePassedChecks.map((item, i) => {
                  const isOddTrailing =
                    corePassedChecks.length % 2 === 1 && i === corePassedChecks.length - 1
                  return (
                  <div
                    key={`core-${i}`}
                    className={`check-card check-card-passed ${isOddTrailing ? 'check-card-span' : ''}`}
                    style={{ animationDelay: `${(alertChecks.length + i) * 24}ms` }}
                  >
                    <div className="check-badge check-badge-passed">
                      <Icon name="check" size={15} stroke={2.4} />
                    </div>

                    <div className="check-card-main">
                      <div className="check-card-top">
                        <span className="check-category">{item.category}</span>
                        <span className="check-status-pill pill-passed">Verified</span>
                      </div>
                      <div className="check-title">{item.title}</div>
                      <div className="check-detail">{item.detail}</div>
                    </div>
                  </div>
                  )
                })}

                {validSavedConstraints.length > 0 && (
                  <div
                    className="check-card check-card-span check-card-constraints"
                    style={{
                      animationDelay: `${(alertChecks.length + corePassedChecks.length) * 24}ms`,
                    }}
                  >
                    <div className="check-badge check-badge-passed">
                      <Icon name="checkCircle" size={16} />
                    </div>

                    <div className="check-card-main">
                      <div className="check-card-top">
                        <span className="check-category">Custom Rule Library</span>
                        <span className="check-status-pill pill-passed">
                          {validSavedConstraints.length} Rule{validSavedConstraints.length > 1 ? 's' : ''} Active
                        </span>
                      </div>
                      <div className="check-title">Saved Constraints Validated</div>
                      <div className="check-detail">
                        All enabled user-defined rules passed schema and entity resolution checks for solver compilation.
                      </div>

                      <div className="constraint-chip-list">
                        {validSavedConstraints.map(rule => (
                          <button
                            key={rule.constraintId}
                            type="button"
                            className="constraint-valid-chip"
                            onClick={() => navigate('/constraints')}
                            title={rule.msg}
                          >
                            <Icon name="check" size={12} stroke={2.5} />
                            <span>Constraint #{rule.constraintId}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="check-manage-button"
                      onClick={() => navigate('/constraints')}
                    >
                      Manage
                      <Icon name="arrowRight" size={13} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

        </section>


        {/* =========================================================
            GENERATE ACTION
        ========================================================= */}

        <section className="action-card">

          <button
            type="button"
            className={`generate-button ${showRunning ? 'is-running' : ''} ${!canGenerate && !showRunning ? 'is-disabled' : ''}`}
            onClick={startGenerate}
            disabled={!canGenerate}
            title={validation?.ready === false ? validation.summary : ''}
          >
            <span className="generate-button-glow" />

            {showRunning ? (
              <>
                <span className="button-spinner" />
                Generating… {elapsed}s
              </>
            ) : (
              <>
                <Icon name="bolt" size={26} stroke={2} />
                Generate Timetable
              </>
            )}
          </button>

          {showRunning && (
            <div className="progress-track">
              <span className="progress-fill" />
            </div>
          )}

          {validation?.ready === false && !isGenerating && (
            <div className="blocked-hint">
              <Icon name="alertTriangle" size={13} />
              Fix the issues in the checklist above before generating
            </div>
          )}

          {showRunning && (
            <div className="running-note">
              <span className="running-dot" />
              Solving constraints — checking every second
            </div>
          )}

          {solverOk && (
            <div className="result-panel result-success">
              <div className="result-icon">
                <Icon name="checkCircle" size={26} />
              </div>
              <div className="result-text">
                <strong>Timetable generated successfully</strong>
                <span>
                  {result?.entries_saved
                    ? `${result.entries_saved} slots assigned`
                    : 'Solver completed'} in {elapsed}s
                </span>
              </div>
            </div>
          )}

          {/* Semester draft status after successful generation */}
          {solverOk && isCreatingDraft && (
            <div className="result-panel" style={{ background: 'rgba(99,102,241,0.08)', border: '1.5px solid #6366f1', marginTop: 10 }}>
              <div className="result-icon" style={{ color: '#6366f1' }}>
                <span style={{ width: 22, height: 22, border: '3px solid #6366f1', borderTopColor: 'transparent', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite' }} />
              </div>
              <div className="result-text">
                <strong style={{ color: '#6366f1' }}>Creating semester draft…</strong>
                <span>Expanding weekly template across all dated sessions</span>
              </div>
            </div>
          )}

          {draftVersion && (
            <div className="result-panel" style={{ background: 'rgba(16,185,129,0.08)', border: '1.5px solid #10b981', marginTop: 10 }}>
              <div className="result-icon" style={{ color: '#10b981' }}>
                <Icon name="checkCircle" size={22} />
              </div>
              <div className="result-text">
                <strong style={{ color: '#065f46' }}>Semester Draft v{draftVersion.version_number} created</strong>
                <span style={{ color: '#047857' }}>
                  {draftVersion.session_count ?? draftVersion.sessions?.length ?? ''} dated sessions saved
                  {draftVersion.calendar_reschedule_report?.replacements_found ? ` (${draftVersion.calendar_reschedule_report.replacements_found} makeup session(s) scheduled for holidays)` : ''}
                  &nbsp;·&nbsp; Go to <strong>Weekly Timetable</strong> to review &amp; publish
                </span>
              </div>
            </div>
          )}

          {draftError && (
            <div className="result-panel result-fail" style={{ marginTop: 10 }}>
              <div className="result-icon"><Icon name="alertTriangle" size={22} /></div>
              <div className="result-text">
                <strong>Semester draft not created</strong>
                <span>{draftError}</span>
              </div>
            </div>
          )}

          {solverOk && (
            <button
              type="button"
              className="view-timetable-button"
              onClick={() => navigate('/timetable')}
            >
              <Icon name="grid" size={17} />
              View Timetable
              <Icon name="arrowRight" size={16} />
            </button>
          )}

          {solverFailed && (
            <div className="result-panel result-failed">
              <div className="result-icon result-icon-red">
                <Icon name="xCircle" size={26} />
              </div>
              <div className="result-text">
                <strong>No solution found</strong>
                {diagnosis ? (
                  <span>{diagnosis.summary}</span>
                ) : (
                  <span>Constraints may be too tight. Use the checklist above to diagnose.</span>
                )}
              </div>
            </div>
          )}

          {solverFailed && diagnosis && (
            <div className="diagnosis-rows">
              {diagnosis.issues.map((msg, i) => (
                <div key={`i-${i}`} className="checklist-row row-issue" style={{ animationDelay: `${i * 45}ms` }}>
                  <Icon name="xCircle" size={15} />
                  <span>{msg}</span>
                </div>
              ))}
              {diagnosis.warnings.map((msg, i) => (
                <div key={`w-${i}`} className="checklist-row row-warning" style={{ animationDelay: `${(diagnosis.issues.length + i) * 45}ms` }}>
                  <Icon name="alertTriangle" size={15} />
                  <span>{msg}</span>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="result-panel result-failed">
              <div className="result-icon result-icon-red">
                <Icon name="xCircle" size={26} />
              </div>
              <div className="result-text">
                <strong>Generation failed</strong>
                <span>{error}</span>
              </div>
            </div>
          )}

        </section>

      </div>

      {/* =========================================================
          PAGE STYLES
      ========================================================= */}

      <style>{`

        .generate-page {
          position: relative;
          width: 100%;
          min-height: 100%;
          box-sizing: border-box;
          padding: 8px 4px 60px;
          color: #13203a;
          font-family: Inter, ui-sans-serif, system-ui, -apple-system,
            BlinkMacSystemFont, "Segoe UI", sans-serif;
          overflow: hidden;
        }

        /* =========================
           AMBIENT BACKGROUND TINT
        ========================= */

        .ambient-bg {
          position: absolute;
          inset: -10% -10% -10% -10%;
          z-index: 0;
          pointer-events: none;
          overflow: hidden;
        }

        .ambient-blob {
          position: absolute;
          border-radius: 50%;
          filter: blur(80px);
          opacity: 0.28;
        }

        .ambient-blob-a {
          top: -80px;
          left: -60px;
          width: 420px;
          height: 420px;
          background: radial-gradient(circle, #93c5fd, transparent 70%);
          animation: driftA 16s ease-in-out infinite;
        }

        .ambient-blob-b {
          top: 120px;
          right: -100px;
          width: 460px;
          height: 460px;
          background: radial-gradient(circle, #c4b5fd, transparent 70%);
          animation: driftB 20s ease-in-out infinite;
        }

        .ambient-blob-c {
          bottom: -140px;
          left: 30%;
          width: 500px;
          height: 500px;
          background: radial-gradient(circle, #a7c4ff, transparent 70%);
          animation: driftC 24s ease-in-out infinite;
        }

        @keyframes driftA {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(40px, 30px) scale(1.08); }
        }

        @keyframes driftB {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(-30px, 40px) scale(1.05); }
        }

        @keyframes driftC {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(20px, -30px) scale(1.1); }
        }

        .generate-content {
          position: relative;
          z-index: 1;
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        /* =========================
           HERO
        ========================= */

        .generate-hero {
          position: relative;
          overflow: hidden;
          display: flex;
          align-items: center;
          min-height: 150px;
          padding: 26px 30px;
          border: 1px solid #dfe7f4;
          border-radius: 24px;
          background: linear-gradient(135deg, #ffffff 0%, #f8faff 58%, #f2f5ff 100%);
          box-shadow: 0 12px 36px rgba(28, 52, 96, 0.06);
        }

        .hero-left {
          position: relative;
          z-index: 2;
          display: flex;
          align-items: center;
          gap: 20px;
        }

        .hero-icon {
          width: 64px;
          height: 64px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          color: #2563eb;
          border: 1px solid #cbdcff;
          border-radius: 18px;
          background: linear-gradient(145deg, #eff5ff, #e0eaff);
          box-shadow: 0 10px 24px rgba(37, 99, 235, 0.1);
          animation: iconFloat 3.2s ease-in-out infinite;
        }

        @keyframes iconFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }

        .eyebrow {
          margin-bottom: 5px;
          color: #3564bb;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.16em;
        }

        .generate-hero h1 {
          margin: 0;
          color: #101b35;
          font-size: 30px;
          line-height: 1.08;
          letter-spacing: -0.035em;
          font-weight: 800;
        }

        .hero-subtitle {
          margin-top: 6px;
          color: #4a5d84;
          font-size: 15px;
          line-height: 1.3;
          font-weight: 650;
        }

        .generate-hero p {
          margin: 6px 0 0;
          color: #71809d;
          font-size: 13px;
          line-height: 1.5;
          max-width: 460px;
        }

        .generate-watermark {
          position: absolute;
          z-index: 1;
          right: 55px;
          bottom: -10px;
          width: min(42%, 560px);
          color: #8fa8e7;
          opacity: 0.11;
          pointer-events: none;
        }

        .generate-watermark svg {
          display: block;
          width: 100%;
          height: auto;
        }

        /* =========================
           SOLVER CHIP ROW
        ========================= */

        .solver-chip-row {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }

        .solver-chip {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding: 12px 14px;
          border-radius: 13px;
          border: 1px solid #e2e8f0;
          background: rgba(255,255,255,0.85);
          backdrop-filter: blur(4px);
          box-shadow: 0 6px 18px rgba(30, 48, 87, 0.04);
          color: #2563eb;
        }

        .solver-chip span {
          color: #94a3b8;
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.07em;
          text-transform: uppercase;
        }

        .solver-chip strong {
          color: #1f2c48;
          font-size: 11.5px;
          font-weight: 750;
          line-height: 1.3;
        }

        /* =========================
           DIRECTORY / CHECKLIST CARD
        ========================= */

        .directory-card {
          overflow: hidden;
          border: 1px solid #dfe6f1;
          border-radius: 20px;
          background: rgba(255,255,255,0.92);
          backdrop-filter: blur(6px);
          box-shadow: 0 10px 30px rgba(28, 48, 90, 0.06);
        }

        .directory-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 22px 24px;
          flex-wrap: wrap;
          border-bottom: 1px solid #e7ecf3;
        }

        .directory-eyebrow {
          margin-bottom: 7px;
          color: #7483a0;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.16em;
        }

        .directory-title-row {
          display: flex;
          align-items: center;
          gap: 13px;
        }

        .directory-main-icon {
          width: 46px;
          height: 46px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          color: #2563eb;
          border-radius: 14px;
          background: #edf3ff;
        }

        .directory-title-row h2 {
          margin: 0;
          color: #15213d;
          font-size: 18px;
          line-height: 1.2;
          font-weight: 800;
          letter-spacing: -0.02em;
        }

        .directory-title-row p {
          margin: 3px 0 0;
          color: #71809d;
          font-size: 11.5px;
          line-height: 1.5;
        }

        .refresh-button {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 14px;
          border-radius: 10px;
          border: 1px solid #c9d9ff;
          background: #f4f7ff;
          color: #245dd6;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: background-color 160ms cubic-bezier(0.23, 1, 0.32, 1),
            transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
        }

        @media (hover: hover) {
          .refresh-button:hover:not(:disabled) {
            background: #eaf1ff;
          }
        }

        .refresh-button:active:not(:disabled) {
          transform: scale(0.97);
        }

        .refresh-button:disabled {
          opacity: 0.6;
          cursor: wait;
        }

        .checklist-header-actions {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
        }

        .checklist-kpi-strip {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }

        .kpi-pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 10px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 650;
          font-variant-numeric: tabular-nums;
          border: 1px solid transparent;
        }

        .kpi-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: currentColor;
        }

        .kpi-pass {
          color: #15803d;
          background: #f0fdf4;
          border-color: #bbf7d0;
        }

        .kpi-warn {
          color: #b45309;
          background: #fffbeb;
          border-color: #fde68a;
        }

        .kpi-issue {
          color: #b91c1c;
          background: #fef2f2;
          border-color: #fecaca;
        }

        .checklist-loading {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 20px 24px;
          color: #64748b;
          font-size: 13px;
        }

        .checklist-loading-spinner {
          width: 16px;
          height: 16px;
          border: 2.5px solid #dbeafe;
          border-top-color: #2563eb;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        @keyframes spin {
          to { transform: rotate(360deg); }
        }

        .checklist-body {
          padding: 18px 24px 24px;
          background: #f8fafc;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }

        .checklist-summary {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
          padding: 14px 18px;
          border-radius: 14px;
          background: #ffffff;
          box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
        }

        .checklist-summary-left {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .summary-icon-badge {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }

        .summary-ready {
          border: 1px solid #bbf7d0;
          border-left: 4px solid #16a34a;
        }

        .summary-ready .summary-icon-badge {
          background: #dcfce7;
          color: #15803d;
        }

        .summary-ready .summary-tag {
          color: #15803d;
        }

        .summary-blocked {
          border: 1px solid #fecaca;
          border-left: 4px solid #dc2626;
        }

        .summary-blocked .summary-icon-badge {
          background: #fee2e2;
          color: #b91c1c;
        }

        .summary-blocked .summary-tag {
          color: #b91c1c;
        }

        .summary-tag {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.1em;
          margin-bottom: 2px;
        }

        .summary-title {
          font-size: 13.5px;
          font-weight: 700;
          color: #0f172a;
        }

        .summary-fraction {
          display: flex;
          align-items: baseline;
          gap: 5px;
          font-variant-numeric: tabular-nums;
          padding: 6px 12px;
          border-radius: 10px;
          background: #f1f5f9;
          color: #475569;
          font-size: 12px;
          font-weight: 600;
        }

        .summary-fraction strong {
          font-size: 15px;
          font-weight: 800;
          color: #0f172a;
        }

        .checklist-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }

        .check-card {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 14px 16px;
          border-radius: 14px;
          border: 1px solid #e2e8f0;
          background: #ffffff;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
          animation: checkCardIn 220ms cubic-bezier(0.23, 1, 0.32, 1) both;
          transition: transform 180ms cubic-bezier(0.23, 1, 0.32, 1),
            border-color 180ms ease;
        }

        @media (hover: hover) {
          .check-card:hover {
            border-color: #cbd5e1;
          }
        }

        @keyframes checkCardIn {
          from {
            opacity: 0;
            transform: translateY(5px) scale(0.985);
          }
          to {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }

        .check-card-span {
          grid-column: 1 / -1;
        }

        .check-card-issue {
          border-color: #fecaca;
          border-left: 4px solid #dc2626;
          background: #fffefe;
        }

        .check-card-warning {
          border-color: #fde68a;
          border-left: 4px solid #d97706;
          background: #fffefb;
        }

        .check-badge {
          width: 30px;
          height: 30px;
          border-radius: 9px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 2px;
        }

        .check-badge-passed {
          background: #ecfdf5;
          color: #16a34a;
          border: 1px solid #bbf7d0;
        }

        .check-badge-warning {
          background: #fffbeb;
          color: #d97706;
          border: 1px solid #fde68a;
        }

        .check-badge-issue {
          background: #fef2f2;
          color: #dc2626;
          border: 1px solid #fecaca;
        }

        .check-card-main {
          flex: 1;
          min-width: 0;
        }

        .check-card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-bottom: 3px;
        }

        .check-category {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.1em;
          text-transform: uppercase;
          color: #64748b;
        }

        .check-status-pill {
          font-size: 10.5px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 999px;
        }

        .pill-passed {
          color: #15803d;
          background: #f0fdf4;
          border: 1px solid #dcfce7;
        }

        .pill-warning {
          color: #b45309;
          background: #fffbeb;
          border: 1px solid #fde68a;
        }

        .pill-issue {
          color: #b91c1c;
          background: #fef2f2;
          border: 1px solid #fecaca;
        }

        .check-title {
          font-size: 13.5px;
          font-weight: 750;
          color: #0f172a;
          line-height: 1.3;
        }

        .check-detail {
          margin-top: 3px;
          font-size: 12.5px;
          line-height: 1.48;
          color: #475569;
          word-break: break-word;
        }

        .check-raw-details {
          margin-top: 8px;
          font-size: 11.5px;
          color: #64748b;
        }

        .check-raw-details summary {
          cursor: pointer;
          font-weight: 600;
          color: #475569;
        }

        .check-raw-details pre {
          margin: 6px 0 0;
          padding: 10px 12px;
          border-radius: 8px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          white-space: pre-wrap;
          word-break: break-word;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 11px;
          color: #334155;
        }

        .check-fix-button,
        .check-manage-button {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          flex-shrink: 0;
          align-self: center;
          padding: 7px 12px;
          border-radius: 9px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: background-color 150ms ease, transform 130ms cubic-bezier(0.23, 1, 0.32, 1);
        }

        .check-fix-button {
          border: 1px solid #fca5a5;
          background: #fef2f2;
          color: #b91c1c;
        }

        .check-manage-button {
          border: 1px solid #cbd5e1;
          background: #f8fafc;
          color: #334155;
        }

        @media (hover: hover) {
          .check-fix-button:hover {
            background: #fee2e2;
          }
          .check-manage-button:hover {
            background: #f1f5f9;
          }
        }

        .check-fix-button:active,
        .check-manage-button:active {
          transform: scale(0.97);
        }

        .constraint-chip-list {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 10px;
        }

        .constraint-valid-chip {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 5px 10px;
          border-radius: 999px;
          border: 1px solid #bbf7d0;
          background: #f0fdf4;
          color: #166534;
          font-size: 11.5px;
          font-weight: 650;
          cursor: pointer;
          transition: background-color 140ms ease, transform 130ms cubic-bezier(0.23, 1, 0.32, 1);
        }

        @media (hover: hover) {
          .constraint-valid-chip:hover {
            background: #dcfce7;
          }
        }

        .constraint-valid-chip:active {
          transform: scale(0.96);
        }

        .checklist-rows {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 0 24px 22px;
        }

        .checklist-row {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          padding: 11px 14px;
          border-radius: 11px;
          font-size: 12.5px;
          line-height: 1.5;
          animation: rowIn 0.35s ease both;
        }

        @keyframes rowIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .row-issue {
          color: #991b1b;
          background: #fef2f2;
        }

        .row-warning {
          color: #92400e;
          background: #fffbeb;
        }

        .row-passed {
          color: #166534;
          background: #f0fdf4;
        }

        /* =========================
           ACTION CARD
        ========================= */

        .action-card {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 14px;
          padding: 34px 26px;
          border-radius: 24px;
          border: 1px solid #dfe6f1;
          background: linear-gradient(160deg, rgba(255,255,255,0.95), rgba(244,248,255,0.95));
          backdrop-filter: blur(6px);
          box-shadow: 0 20px 50px rgba(28, 48, 90, 0.09);
        }

        .generate-button {
          position: relative;
          overflow: hidden;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 12px;
          width: 100%;
          max-width: 460px;
          min-height: 76px;
          border: none;
          border-radius: 20px;
          background: linear-gradient(135deg, #3b74f5, #2452e0 60%, #6d3fe0);
          background-size: 200% 200%;
          color: white;
          font-size: 19px;
          font-weight: 800;
          letter-spacing: -0.01em;
          cursor: pointer;
          box-shadow: 0 18px 40px rgba(37, 99, 235, 0.32);
          transition: transform 0.18s ease, box-shadow 0.18s ease;
          animation: buttonGradient 6s ease infinite, buttonGlowPulse 2.6s ease-in-out infinite;
        }

        @keyframes buttonGradient {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }

        @keyframes buttonGlowPulse {
          0%, 100% { box-shadow: 0 18px 40px rgba(37, 99, 235, 0.32); }
          50% { box-shadow: 0 22px 54px rgba(109, 63, 224, 0.4); }
        }

        .generate-button:hover:not(:disabled) {
          transform: translateY(-2px) scale(1.01);
        }

        .generate-button:active:not(:disabled) {
          transform: translateY(0) scale(0.99);
        }

        .generate-button.is-disabled,
        .generate-button:disabled {
          animation: none;
          cursor: not-allowed;
          background: #c8d5ee;
          box-shadow: none;
          color: #f1f5fb;
        }

        .generate-button.is-running {
          animation: none;
          background: linear-gradient(135deg, #2452e0, #2563eb);
        }

        .generate-button-glow {
          position: absolute;
          top: -50%;
          left: -30%;
          width: 60%;
          height: 200%;
          background: linear-gradient(120deg, transparent, rgba(255,255,255,0.35), transparent);
          transform: skewX(-18deg);
          animation: sheen 3.4s ease-in-out infinite;
          pointer-events: none;
        }

        @keyframes sheen {
          0% { left: -40%; }
          55%, 100% { left: 130%; }
        }

        .button-spinner {
          width: 20px;
          height: 20px;
          border: 3px solid rgba(255,255,255,0.35);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }

        .progress-track {
          width: 100%;
          max-width: 460px;
          height: 6px;
          border-radius: 999px;
          background: #e4eaf7;
          overflow: hidden;
        }

        .progress-fill {
          display: block;
          height: 100%;
          width: 40%;
          border-radius: 999px;
          background: linear-gradient(90deg, #3b74f5, #6d3fe0);
          animation: indeterminate 1.3s ease-in-out infinite;
        }

        @keyframes indeterminate {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(350%); }
        }

        .blocked-hint {
          display: flex;
          align-items: center;
          gap: 7px;
          color: #b42318;
          font-size: 11.5px;
          font-weight: 650;
          text-align: center;
        }

        .running-note {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #2563eb;
          font-size: 12px;
          font-weight: 650;
        }

        .running-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #2563eb;
          animation: dotPulse 1s ease-in-out infinite;
        }

        @keyframes dotPulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.7); opacity: 0.4; }
        }

        .result-panel {
          display: flex;
          align-items: center;
          gap: 14px;
          width: 100%;
          max-width: 460px;
          padding: 16px 18px;
          border-radius: 16px;
          animation: resultIn 0.4s ease both;
        }

        @keyframes resultIn {
          from { opacity: 0; transform: translateY(10px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .result-success {
          border: 1px solid #bde8d1;
          background: #effbf5;
        }

        .result-failed {
          border: 1px solid #f1c5c1;
          background: #fff5f4;
          animation: resultIn 0.4s ease both, shake 0.45s ease 0.4s;
        }

        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          75% { transform: translateX(4px); }
        }

        .result-icon {
          width: 44px;
          height: 44px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          border-radius: 13px;
          color: #16a34a;
          background: #dcfce7;
          animation: popIn 0.4s ease;
        }

        .result-icon-red {
          color: #dc2626;
          background: #fee2e2;
        }

        @keyframes popIn {
          0% { transform: scale(0.4); opacity: 0; }
          70% { transform: scale(1.12); opacity: 1; }
          100% { transform: scale(1); }
        }

        .result-text {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }

        .result-text strong {
          font-size: 13.5px;
          font-weight: 800;
          color: #14532d;
        }

        .result-failed .result-text strong {
          color: #7f1d1d;
        }

        .result-text span {
          font-size: 12px;
          color: #15803d;
          line-height: 1.4;
        }

        .result-failed .result-text span {
          color: #b91c1c;
        }

        .diagnosis-rows {
          display: flex;
          flex-direction: column;
          gap: 7px;
          width: 100%;
          max-width: 460px;
        }

        .view-timetable-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          width: 100%;
          max-width: 460px;
          min-height: 50px;
          border: 1.5px solid #93c5fd;
          border-radius: 14px;
          background: #eff6ff;
          color: #1d4ed8;
          font-size: 14px;
          font-weight: 750;
          cursor: pointer;
          animation: resultIn 0.4s ease 0.1s both;
          transition: background 0.15s ease, transform 0.15s ease;
        }

        .view-timetable-button:hover {
          background: #dbeafe;
          transform: translateY(-1px);
        }

        /* =========================
           RESPONSIVE
        ========================= */

        @media (max-width: 860px) {
          .checklist-grid {
            grid-template-columns: 1fr;
          }
        }

        @media (max-width: 800px) {
          .solver-chip-row {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .check-card,
          .checklist-row,
          .hero-icon,
          .generate-button,
          .generate-button-glow {
            animation: none !important;
          }
        }

        @media (max-width: 640px) {
          .generate-hero {
            padding: 22px;
          }

          .generate-hero h1 {
            font-size: 26px;
          }

          .generate-watermark {
            display: none;
          }

          .directory-header {
            align-items: flex-start;
            flex-direction: column;
          }

          .generate-button {
            font-size: 16px;
            min-height: 68px;
          }
        }

      `}</style>

    </div>
  )
}