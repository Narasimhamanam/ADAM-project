/**
 * ADAM-1 Enhanced API Client
 * ==========================
 * Centralized Axios instance for all backend API calls.
 * Uses VITE_API_URL environment variable (falls back to localhost).
 */
import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_URL || ''

export const apiClient = axios.create({
  baseURL: BASE_URL ? `${BASE_URL}/api` : '/api',
  timeout: 30_000, // 30s accommodates cloud/free-tier cold starts
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})

// ── Request interceptor ──────────────────────────────────────────────────
apiClient.interceptors.request.use(
  (config) => {
    return config
  },
  (error) => Promise.reject(error),
)

// FastAPI sends a string, or a list of field errors for invalid input.
const readableDetail = (detail) =>
  Array.isArray(detail) ? detail.map((item) => item.msg).filter(Boolean).join('. ') : typeof detail === 'string' ? detail : ''

// ── Response interceptor with retry for cold starts ─────────────────────
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config
    // Retry idempotent GET requests once if network error or timeout
    if (config && config.method === 'get' && !config._retry) {
      if (error.code === 'ECONNABORTED' || error.message?.includes('Network Error') || !error.response) {
        config._retry = true
        await new Promise((resolve) => setTimeout(resolve, 2000))
        return apiClient(config)
      }
    }

    // Keep the original error: pages read error.response.status to tell "not found" from "unavailable".
    error.message = readableDetail(error.response?.data?.detail) || error.message || 'An unexpected error occurred'
    return Promise.reject(error)
  },
)

// ── API service methods ──────────────────────────────────────────────────

/**
 * Fetch backend health status.
 * @returns {Promise<{status: string, database: string, uptime_seconds: number, version: string, environment: string, timestamp: string}>}
 */
export const fetchHealth = () =>
  apiClient.get('/health').then((r) => r.data)

/**
 * Fetch system runtime information.
 * @returns {Promise<object>}
 */
export const fetchSystemInfo = () =>
  apiClient.get('/system/info').then((r) => r.data)

/**
 * Execute end-to-end multi-agent ADAM diagnostic workflow on a patient record.
 * @param {string} sampleId
 * @returns {Promise<object>}
 */
export const executeAdamWorkflow = (sampleId) =>
  apiClient.post('/ml/workflow/execute', { sample_id: sampleId }).then((r) => r.data)

/**
 * Fetch list of available cohort samples with clinical indicators.
 * @param {number} limit
 * @returns {Promise<Array<object>>}
 */
export const fetchAvailableSamples = (limit = 100) =>
  apiClient.get(`/ml/samples?limit=${limit}`).then((r) => r.data)

// ── Longitudinal Trajectory API methods ───────────────────────────────────

/**
 * Fetch all subjects with longitudinal summary metrics and optional filtering/pagination.
 * @param {object} params - Optional {page, page_size, diagnosis, search, is_longitudinal}
 * @returns {Promise<{total_subjects: number, subjects_with_repeated_samples: number, subjects: Array}>}
 */
export const fetchTrajectorySubjects = (params = {}) => {
  const query = new URLSearchParams()
  if (params.page) query.append('page', params.page)
  if (params.page_size) query.append('page_size', params.page_size)
  if (params.diagnosis && params.diagnosis !== 'all') query.append('diagnosis', params.diagnosis)
  if (params.search) query.append('search', params.search)
  if (params.is_longitudinal !== undefined && params.is_longitudinal !== null) {
    query.append('is_longitudinal', params.is_longitudinal)
  }
  const qs = query.toString()
  return apiClient.get(qs ? `/trajectory/subjects?${qs}` : '/trajectory/subjects').then((r) => r.data)
}

/**
 * Fetch complete longitudinal AD risk trajectory for a specific subject.
 * Default includeShap=false ensures lightweight browsing without triggering expensive TreeSHAP.
 * @param {string} subjectId
 * @param {boolean} includeShap
 * @param {number|null} maxHorizonDay
 * @returns {Promise<object>}
 */
export const fetchSubjectTrajectory = (subjectId, includeShap = false, maxHorizonDay = null) => {
  let url = `/trajectory/subjects/${encodeURIComponent(subjectId)}?include_shap=${includeShap}`
  if (maxHorizonDay !== null && maxHorizonDay !== undefined) {
    url += `&max_horizon_day=${maxHorizonDay}`
  }
  return apiClient.get(url).then((r) => r.data)
}


/**
 * Retrieve evidence-grounded literature (RAG) for an observation.
 * @param {string} subjectId
 * @param {string} sampleId
 * @returns {Promise<object>}
 */
export const fetchTrajectoryLiterature = (subjectId, sampleId) =>
  apiClient
    .get(`/trajectory/subjects/${encodeURIComponent(subjectId)}/sample/${encodeURIComponent(sampleId)}/literature`)
    .then((r) => r.data)

/**
 * Compare trajectories across multiple subjects side-by-side.
 * @param {Array<string>} subjectIds
 * @returns {Promise<{status: string, comparisons: Array, research_disclaimer: string}>}
 */
export const compareSubjectTrajectories = (subjectIds) =>
  apiClient.post('/trajectory/compare', { subject_ids: subjectIds }).then((r) => r.data)

/**
 * Fetch cohort-level trajectory coverage and validation evaluation.
 * @returns {Promise<object>}
 */
export const fetchTrajectoryEvaluation = () =>
  apiClient.get('/trajectory/evaluation').then((r) => r.data)

/**
 * Fetch risk model architectural capabilities and time-to-event status.
 * @returns {Promise<object>}
 */
export const fetchRiskModelCapabilities = () =>
  apiClient.get('/trajectory/capabilities').then((r) => r.data)

// ── Research Extensions (Options 2, 3, 4, 8) ─────────────────────────────

export const fetchResearchDatasets = (category = null) => {
  const url = category ? `/research/datasets?category=${encodeURIComponent(category)}` : '/research/datasets'
  return apiClient.get(url).then((r) => r.data)
}

export const fetchCrosswalkAudit = () =>
  apiClient.get('/research/id-matching/audit').then((r) => r.data)

export const fetchBenchmarkRuns = () =>
  apiClient.get('/research/benchmark/runs').then((r) => r.data)

export const fetchNeuroimagingSubjects = (cohortId = null) => {
  const url = cohortId ? `/research/neuroimaging/subjects?cohort_id=${encodeURIComponent(cohortId)}` : '/research/neuroimaging/subjects'
  return apiClient.get(url).then((r) => r.data)
}

export const fetchDigitalTwinProfile = (cohortId, participantId) =>
  apiClient.get(`/research/digital-twin/${encodeURIComponent(cohortId)}/${encodeURIComponent(participantId)}`).then((r) => r.data)

export const fetchGardStatus = () =>
  apiClient.get('/research/gard/status').then((r) => r.data)

// Rigor suite: leakage audit, calibration, conformal uncertainty, SHAP stability
export const fetchRigorReport = () =>
  apiClient.get('/research/rigor').then((r) => r.data)
