import axios from 'axios'
import { API_BASE } from './config'
import { invalidateCache } from './apiCache'

const DEFAULT_TTL_MS = 1_800_000 // 30 minutes (mutations invalidate impacted prefixes immediately)
const responseCache = new Map() // key -> { data, status, statusText, timestamp }
const inflightRequests = new Map() // key -> Promise
let installed = false

function buildCacheKey(config) {
  const baseUrl = config.baseURL ? `${config.baseURL.replace(/\/$/, '')}/${String(config.url || '').replace(/^\//, '')}` : String(config.url || '')
  if (!config.params) return baseUrl
  const entries =
    config.params instanceof URLSearchParams
      ? Array.from(config.params.entries())
      : Object.entries(config.params).filter(([, v]) => v !== undefined && v !== null)
  if (!entries.length) return baseUrl
  entries.sort(([a], [b]) => a.localeCompare(b))
  const qs = new URLSearchParams(entries).toString()
  return qs ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${qs}` : baseUrl
}

function isLocalApiUrl(url) {
  if (!url) return false
  return url.startsWith(API_BASE) || url.startsWith('/') || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(url)
}

function shouldSkipGetCache(config, key) {
  if ((config.method || 'get').toLowerCase() !== 'get') return true
  if (!isLocalApiUrl(key)) return true
  if (config.skipCache === true) return true
  if (config.responseType && config.responseType !== 'json') return true
  const cc = config.headers?.['Cache-Control'] || config.headers?.['cache-control']
  if (typeof cc === 'string' && cc.toLowerCase().includes('no-cache')) return true
  if (
    key.includes('/generate/') ||
    key.includes('/import/') ||
    key.includes('/database/')
  ) {
    return true
  }
  return false
}

function shouldInvalidateOnMutation(config, url) {
  const method = (config?.method || 'get').toLowerCase()
  if (!['post', 'put', 'patch', 'delete'].includes(method)) return false
  if (!isLocalApiUrl(url)) return false
  if (url.endsWith('/constraints/preview') || url.endsWith('/constraints/suggestions') || /\/semester\/terms\/\d+\/preview/.test(url)) {
    return false
  }
  return true
}

function getScopedInvalidationPrefixes(url) {
  if (/\/constraints\b/.test(url)) return ['/constraints', '/validate']
  if (/\/teacher-availabilities\b/.test(url)) return ['/teacher-availabilities', '/validate', '/semester/']
  if (/\/calendar\//.test(url)) return ['/calendar/', '/semester/', '/validate']
  if (/\/semester\//.test(url)) return ['/semester/', '/timetable', '/validate']
  if (/\/generate\b/.test(url)) return ['/timetable', '/validate', '/semester/']
  return null
}

export function clearAxiosCache(prefixes = null) {
  if (!prefixes || !prefixes.length) {
    responseCache.clear()
    return
  }
  for (const key of Array.from(responseCache.keys())) {
    if (prefixes.some((prefix) => key.includes(prefix))) {
      responseCache.delete(key)
    }
  }
}

export function installAxiosCache() {
  if (installed) return
  installed = true

  const baseAdapter = axios.getAdapter(axios.defaults.adapter)

  axios.defaults.adapter = async function cachedAdapter(config) {
    const key = buildCacheKey(config)
    if (shouldSkipGetCache(config, key)) {
      return baseAdapter(config)
    }

    const ttl = typeof config.cacheTtl === 'number' ? config.cacheTtl : DEFAULT_TTL_MS
    const cached = responseCache.get(key)
    if (cached && Date.now() - cached.timestamp < ttl) {
      return {
        data: cached.data,
        status: cached.status,
        statusText: cached.statusText,
        headers: {},
        config,
        request: {},
      }
    }

    if (inflightRequests.has(key)) {
      const res = await inflightRequests.get(key)
      return {
        data: res.data,
        status: res.status,
        statusText: res.statusText || 'OK',
        headers: res.headers || {},
        config,
        request: res.request || {},
      }
    }

    const executeWithRetry = async () => {
      try {
        return await baseAdapter(config)
      } catch (err) {
        const status = err?.response?.status
        const isTransient = !status || status >= 500
        if (!isTransient) throw err
        await new Promise((r) => setTimeout(r, 350))
        return await baseAdapter(config)
      }
    }

    const reqPromise = executeWithRetry()
      .then((res) => {
        if (res.status >= 200 && res.status < 300) {
          responseCache.set(key, {
            data: res.data,
            status: res.status,
            statusText: res.statusText || 'OK',
            timestamp: Date.now(),
          })
        }
        return res
      })
      .finally(() => {
        inflightRequests.delete(key)
      })

    inflightRequests.set(key, reqPromise)
    return reqPromise
  }

  axios.interceptors.response.use((res) => {
    const key = buildCacheKey(res.config || {})
    if (shouldInvalidateOnMutation(res.config, key)) {
      const prefixes = getScopedInvalidationPrefixes(key)
      clearAxiosCache(prefixes)
      if (!prefixes) {
        invalidateCache()
      } else {
        prefixes.forEach((p) => invalidateCache(p))
      }
    }
    return res
  })
}

export function scheduleBackgroundPrefetch() {
  if (typeof window === 'undefined') return
  const run = async () => {
    // Preload lazy route bundles so navigation between views has zero chunk-fetch delay
    const routeImports = [
      () => import('../components/TimetableGrid.jsx'),
      () => import('../components/TeacherAvailabilityForm.jsx'),
      () => import('../components/CalendarPage.jsx'),
      () => import('../components/GenerateTimetable.jsx'),
      () => import('../pages/ConstraintsPage.jsx'),
      () => import('../components/AcademicSubjects.jsx'),
      () => import('../components/FacultyAssignments.jsx'),
      () => import('../components/AcademicStructureV2.jsx'),
      () => import('../components/RoomForm.jsx'),
      () => import('../components/TimeSlotForm.jsx'),
    ]
    Promise.allSettled(routeImports.map((loader) => loader().catch(() => null)))

    const batch1 = [
      `${API_BASE}/teachers`,
      `${API_BASE}/rooms`,
      `${API_BASE}/classes`,
      `${API_BASE}/subjects`,
    ]
    const batch2 = [
      `${API_BASE}/timeslots`,
      `${API_BASE}/calendar/terms`,
      `${API_BASE}/academic-structure`,
      `${API_BASE}/constraints`,
      `${API_BASE}/validate`,
      `${API_BASE}/timetable`,
    ]
    await Promise.allSettled(batch1.map((u) => axios.get(u)))
    const batch2Res = await Promise.allSettled(batch2.map((u) => axios.get(u)))
    const termsRes = batch2Res[1]
    if (termsRes?.status === 'fulfilled' && Array.isArray(termsRes.value?.data) && termsRes.value.data.length > 0) {
      const activeTerm = termsRes.value.data.find((t) => t.status === 'active') || termsRes.value.data[0]
      if (activeTerm?.term_id) {
        const tid = activeTerm.term_id
        await Promise.allSettled([
          axios.get(`${API_BASE}/academic-subjects`, { params: { term_id: tid } }),
          axios.get(`${API_BASE}/teaching-assignments/groups`, { params: { term_id: tid } }),
          axios.get(`${API_BASE}/teaching-assignments`, { params: { term_id: tid } }),
          axios.get(`${API_BASE}/calendar/terms/${tid}/events`),
          axios.get(`${API_BASE}/teacher-availabilities`),
          axios.get(`${API_BASE}/teacher-availabilities/dates`),
          axios.get(`${API_BASE}/semester/terms/${tid}/versions`, {
            params: { include_sessions: false, include_active_sessions: true, published_only: false },
          }),
          axios.get(`${API_BASE}/semester/terms/${tid}/versions`, {
            params: { include_sessions: false, include_active_sessions: true, published_only: true },
          }),
        ])
      }
    }
  }

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(() => { void run() }, { timeout: 1200 })
  } else {
    setTimeout(() => { void run() }, 500)
  }
}
