import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import ResearchTwinLab from '../components/ResearchTwinLab'
import ParticipantSimulation from '../components/ParticipantSimulation'
import { VisitChart, VisitMeasurements } from '../components/VisitHistory'
import {
  Users,
  Search,
  Filter,
  Calendar,
  Activity,
  AlertTriangle,
  Clock,
  TrendingUp,
  Brain,
  Layers,
  ChevronRight,
  ShieldAlert,
  Info,
  CheckCircle2,
  Scan,
  Database,
  ExternalLink,
  RefreshCw,
} from 'lucide-react'
import {
  fetchTrajectorySubjects,
  fetchSubjectTrajectory,
  fetchDigitalTwinProfile,
  fetchNeuroimagingSubjects,
} from '../api/client'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import ErrorAlert from '../components/ui/ErrorAlert'
import EmptyState from '../components/ui/EmptyState'
import Skeleton from '../components/ui/Skeleton'
import ReportDownloads from '../components/ReportDownloads'

export default function PatientExplorer() {
  const [subjects, setSubjects] = useState([])
  const [selectedSubjectId, setSelectedSubjectId] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [diagnosisFilter, setDiagnosisFilter] = useState('all')
  const [visitFilter, setVisitFilter] = useState('all') // 'all' | 'multiple' | 'single'

  // Subject details state
  const [trajectoryData, setTrajectoryData] = useState(null)
  const [digitalTwinProfile, setDigitalTwinProfile] = useState(null)
  const [loadingSubject, setLoadingSubject] = useState(false)
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState(null)
  const [detailError, setDetailError] = useState(null)
  const [profileError, setProfileError] = useState(null)

  const [activeTab, setActiveTab] = useState('timeline')

  // 1. Load subjects list (Lightweight, single non-blocking call)
  const loadSubjectsList = useCallback(async () => {
    setLoadingList(true)
    setListError(null)
    try {
      const data = await fetchTrajectorySubjects()
      const list = data?.subjects || []
      setSubjects(list)

      if (list.length > 0) {
        // Keep selected if present, else select first subject
        setSelectedSubjectId((prev) => {
          if (prev && list.some((s) => (s.subject_id || s.study_id) === prev)) return prev
          return (list[0].subject_id || list[0].study_id)
        })
      }
    } catch (err) {
      console.error('Failed to load participant list:', err)
      setListError(err.message || 'Unable to connect to backend server. The service may be cold-starting.')
    } finally {
      setLoadingList(false)
    }
  }, [])

  useEffect(() => {
    loadSubjectsList()
  }, [loadSubjectsList])

  // 2. Load detailed data for selected subject (Lightweight, no TreeSHAP on initial view)
  const detailSequence = useRef(0)
  const loadSubjectDetail = useCallback(async (subjId) => {
    if (!subjId) return
    const request = ++detailSequence.current
    setTrajectoryData(null)
    setDigitalTwinProfile(null)
    setLoadingSubject(true)
    setDetailError(null)
    setProfileError(null)
    // The profile only adds detail, so the recorded visits never wait for it.
    fetchDigitalTwinProfile('ADAM1_BASELINE', subjId)
      .then(profile => { if (request === detailSequence.current) setDigitalTwinProfile(profile) })
      .catch(err => { if (request === detailSequence.current) setProfileError(err.message) })
    try {
      const visits = await fetchSubjectTrajectory(subjId, false)
      if (request === detailSequence.current) setTrajectoryData(visits)
    } catch (err) {
      if (request === detailSequence.current) setDetailError(err.message || 'Failed to retrieve participant records.')
    } finally {
      if (request === detailSequence.current) setLoadingSubject(false)
    }
  }, [])

  useEffect(() => {
    if (selectedSubjectId) {
      loadSubjectDetail(selectedSubjectId)
    }
  }, [selectedSubjectId, loadSubjectDetail])



  // Filtered participant list
  const filteredSubjects = useMemo(() => {
    return subjects.filter((s) => {
      const isAD = s.diagnosis_label === 1 || s.alzheimers_diagnosis === 1 || s.alzheimers === 1 || s.label === 1
      const matchesDiagnosis =
        diagnosisFilter === 'all' ||
        (diagnosisFilter === 'ad' && isAD) ||
        (diagnosisFilter === 'control' && !isAD)
      const visitCount = s.observation_count || s.sample_count || s.total_visits || 1
      const matchesVisits =
        visitFilter === 'all' ||
        (visitFilter === 'multiple' && visitCount >= 2) ||
        (visitFilter === 'single' && visitCount === 1)
      const matchesSearch =
        !searchQuery ||
        s.subject_id?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (s.subject_id || s.study_id)?.toLowerCase().includes(searchQuery.toLowerCase())
      return matchesDiagnosis && matchesVisits && matchesSearch
    })
  }, [subjects, diagnosisFilter, visitFilter, searchQuery])

  // Active participant helpers
  const currentSubj = useMemo(() => {
    return subjects.find((s) => (s.subject_id || s.study_id) === selectedSubjectId)
  }, [subjects, selectedSubjectId])

  const isADDiagnosis = useMemo(() => {
    if (currentSubj) {
      return (
        currentSubj.diagnosis_label === 1 ||
        currentSubj.diagnosis_status === 'AD' ||
        currentSubj.alzheimers === 1
      )
    }
    return trajectoryData?.diagnosis_label === 1 || trajectoryData?.diagnosis_status === 'AD'
  }, [currentSubj, trajectoryData])

  // Harmonized visits/observations array from trajectory response
  const timelineObservations = useMemo(() => {
    if (!trajectoryData) return []
    // Support both observations and visits compatibility aliases
    const rawList = trajectoryData.observations || trajectoryData.visits || []
    return rawList.map((obs, idx) => {
      const dayOffset = obs.study_day ?? obs.day_offset ?? obs.day ?? null
      const prob = obs.ad_probability ?? obs.predicted_probability ?? obs.risk_probability ?? null

      // Harmonize species abundance
      let keyTaxa = []
      if (Array.isArray(obs.key_taxa) && obs.key_taxa.length > 0) {
        keyTaxa = obs.key_taxa
      } else if (obs.key_species_abundance && typeof obs.key_species_abundance === 'object') {
        keyTaxa = Object.entries(obs.key_species_abundance)
          .filter(([_, val]) => typeof val === 'number' && val > 0)
          .slice(0, 3)
          .map(([k, v]) => ({ species_name: k, abundance: v }))
      }

      return {
        sample_id: obs.sample_id || null,
        study_day: dayOffset,
        sample_date: obs.sample_date || null,
        ad_probability: prob,
        clinical: obs.clinical_features || {},
        diversity: obs.diversity_metrics || {},
        key_taxa: keyTaxa,
        species: obs.key_species_abundance || {},
      }
    })
  }, [trajectoryData])

  const missing = profileError ? 'Unavailable' : 'Loading…'
  const totalFollowUpSpan = useMemo(() => {
    if (timelineObservations.length > 1) {
      const days = timelineObservations.map((o) => o.study_day).filter(Number.isFinite)
      if (days.length > 1) return Math.max(...days) - Math.min(...days)
    }
    return 0
  }, [timelineObservations])

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-fade-in">
      {/* ── Page Header ── */}
      <div className="border-b border-surface-700/60 pb-3 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-surface-50 flex items-center gap-2">
            <Users size={22} className="text-primary-400" />
            <span>Participant &amp; Longitudinal History Explorer</span>
          </h1>
          <p className="text-xs text-surface-400 mt-0.5">
            Explore recorded visits and measurements, then test how the models respond to changes.
          </p>
        </div>

        {/* View mode toggle */}
        <div className="flex flex-wrap rounded-lg bg-surface-900 border border-surface-700 p-0.5 text-xs">
          <button
            aria-pressed={activeTab === 'timeline'}
            onClick={() => setActiveTab('timeline')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
              activeTab === 'timeline'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-surface-400 hover:text-surface-200'
            }`}
          >
            Longitudinal Timeline
          </button>
          <button
            aria-pressed={activeTab === 'clinical'}
            onClick={() => setActiveTab('clinical')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
              activeTab === 'clinical'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-surface-400 hover:text-surface-200'
            }`}
          >
            Observed Biomarkers
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'lab'}
            onClick={() => setActiveTab('lab')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${activeTab === 'lab' ? 'bg-primary-600 text-white' : 'text-surface-400 hover:text-surface-200'}`}
          >
            Research Twin Lab
          </button>

        </div>
      </div>

      <Link to="/research/longitudinal" className="inline-block text-sm font-semibold text-primary-300 underline">
        Open detailed longitudinal history
      </Link>
      {/* Global Connection / List Error Alert */}
      {listError && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="text-amber-400 shrink-0 mt-0.5" size={18} />
            <div className="space-y-1 text-xs">
              <strong className="text-amber-300 font-semibold block">Backend Service Notice</strong>
              <p className="text-surface-300">{listError}</p>
              <p className="text-surface-400 text-2xs">
                Render free-tier instances may sleep after inactivity. It typically takes 30–50 seconds to complete cold boot.
              </p>
            </div>
          </div>
          <button
            onClick={loadSubjectsList}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600/30 hover:bg-amber-600/50 text-amber-100 text-xs font-semibold border border-amber-500/40 transition-colors ml-7"
          >
            <RefreshCw size={13} />
            <span>Retry Connection</span>
          </button>
        </div>
      )}

      {/* ── Main Layout: Sidebar List + Detail Panel ── */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Column: Participant List & Filters */}
        <div className="card p-4 space-y-3 lg:col-span-1 flex flex-col h-[720px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-surface-400">
              Participants ({filteredSubjects.length}/{subjects.length})
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-800 text-surface-400 font-mono">
              ADAM1_BASELINE
            </span>
          </div>

          {/* Search box */}
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-2.5 text-surface-400" />
            <input
              type="text"
              placeholder="Search by study ID"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full text-xs pl-8 pr-3 py-1.5 rounded-md bg-surface-900 border border-surface-700 text-surface-100 placeholder-surface-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
          </div>

          {/* Filter Dropdowns */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <select
              value={diagnosisFilter}
              onChange={(e) => setDiagnosisFilter(e.target.value)}
              className="px-2 py-1 rounded bg-surface-900 border border-surface-700 text-surface-200 focus:outline-none"
            >
              <option value="all">All Diagnosis</option>
              <option value="control">Controls</option>
              <option value="ad">Alzheimer's</option>
            </select>

            <select
              value={visitFilter}
              onChange={(e) => setVisitFilter(e.target.value)}
              className="px-2 py-1 rounded bg-surface-900 border border-surface-700 text-surface-200 focus:outline-none"
            >
              <option value="all">All Visits</option>
              <option value="multiple">≥ 2 Visits</option>
              <option value="single">Single Visit</option>
            </select>
          </div>

          {/* Quick Filter Chips for Prominent Verified Subjects */}
          <div className="flex flex-wrap gap-1 pt-1 border-t border-surface-700/50">
            <span className="text-[10px] text-surface-400 font-medium">Frequent:</span>
            {filteredSubjects.slice(0, 5).map(s => s.subject_id || s.study_id).map((id) => (
              <button
                key={id}
                onClick={() => setSelectedSubjectId(id)}
                className={`text-[10px] px-1.5 py-0.5 rounded font-mono transition-colors ${
                  selectedSubjectId === id
                    ? 'bg-primary-600 text-white font-bold'
                    : 'bg-surface-800 text-surface-300 hover:bg-surface-700'
                }`}
              >
                {id}
              </button>
            ))}
          </div>

          {/* Scrollable List */}
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 divide-y divide-surface-800/40">
            {loadingList ? (
              <div className="p-4 space-y-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-12 w-full rounded-lg" />
                ))}
              </div>
            ) : filteredSubjects.length === 0 ? (
              <div className="p-6 text-center text-xs text-surface-500">
                {listError ? 'Participant records unavailable.' : 'No matching participants found.'}
              </div>
            ) : (
              filteredSubjects.map((s) => {
                const sid = s.subject_id || s.study_id
                const isSelected = sid === selectedSubjectId
                const isAD = s.diagnosis_label === 1 || s.alzheimers_diagnosis === 1 || s.alzheimers === 1 || s.label === 1
                const vCount = s.observation_count || s.sample_count || s.total_visits || 1
                return (
                  <button
                    key={sid}
                    onClick={() => setSelectedSubjectId(sid)}
                    className={`w-full text-left p-2.5 rounded-lg text-xs transition-colors flex items-center justify-between ${
                      isSelected
                        ? 'bg-primary-500/15 border border-primary-500/40 text-primary-200 font-semibold'
                        : 'hover:bg-surface-800 text-surface-300'
                    }`}
                  >
                    <div>
                      <div className="font-mono font-bold text-surface-100">{sid}</div>
                      <div className="text-[11px] text-surface-400 mt-0.5">
                        {vCount} {vCount === 1 ? 'visit' : 'visits'} •{' '}
                        <span className={isAD ? 'text-rose-400 font-medium' : 'text-emerald-400 font-medium'}>
                          {isAD ? 'Alzheimer’s' : 'Control'}
                        </span>
                      </div>
                    </div>
                    <ChevronRight size={14} className={isSelected ? 'text-primary-400' : 'text-surface-600'} />
                  </button>
                )
              })
            )}
          </div>
        </div>

        {/* Right Columns: Detail Panel & Timeline / Digital Twin */}
        <div className="lg:col-span-3 space-y-5">
          {detailError && (
            <div className="p-3 rounded-lg bg-surface-900 border border-surface-700 text-xs text-surface-300 flex items-center justify-between">
              <span>{detailError}</span>
              <button
                onClick={() => loadSubjectDetail(selectedSubjectId)}
                className="text-primary-400 hover:text-primary-300 underline font-medium"
              >
                Retry
              </button>
            </div>
          )}

          {loadingSubject ? (
            <div className="card p-12 text-center space-y-3">
              <LoadingSpinner message="Loading participant records…" />
              <p className="text-xs text-surface-400">A server that has been idle can take a minute to wake.</p>
            </div>
          ) : (
            <>
              {/* Participant Summary Header Card */}
              <div className="card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-surface-700/60">
                  <div className="flex items-center gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-surface-50 font-mono flex items-center gap-2">
                        {selectedSubjectId || 'Unavailable'}
                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-surface-800 text-surface-300 border border-surface-700 font-sans">
                          Cohort: ADAM1_BASELINE
                        </span>
                      </h2>
                      <p className="text-xs text-surface-400">
                        {timelineObservations.length || currentSubj?.observation_count || 0} documented stool metagenome visits
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs px-2.5 py-1 rounded-full font-bold border ${
                        isADDiagnosis
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      {(currentSubj || trajectoryData) ? (isADDiagnosis ? 'Recorded cohort label: AD' : 'Recorded cohort label: non-AD') : 'Cohort label unavailable'}
                    </span>
                  </div>
                </div>

                {/* Clinical Measurement Badges */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-surface-900 border border-surface-700/60">
                    <span className="text-surface-400 block text-[11px]">Age Category:</span>
                    <span className="text-surface-100 font-semibold font-mono">
                      {digitalTwinProfile?.clinical_baseline?.age_cat ?? missing}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-900 border border-surface-700/60">
                    <span className="text-surface-400 block text-[11px]">Biological Sex:</span>
                    <span className="text-surface-100 font-semibold">
                      {digitalTwinProfile?.sex ?? missing}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-900 border border-surface-700/60">
                    <span className="text-surface-400 block text-[11px]">Observation Span:</span>
                    <span className="text-surface-100 font-semibold font-mono">
                      {totalFollowUpSpan > 0 ? `${totalFollowUpSpan} days` : 'Not measurable'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface-900 border border-surface-700/60">
                    <span className="text-surface-400 block text-[11px]">Modality Status:</span>
                    <span className="text-primary-400 font-semibold">Stool Metagenome (Verified)</span>
                  </div>
                </div>

                {/* Zero-Transition Governance Disclaimer */}
                <div className="p-3 rounded-lg bg-surface-900/80 border border-surface-700/50 text-xs text-surface-300 space-y-1">
                  <div className="flex items-center gap-1.5 text-sky-400 font-bold text-[11px] uppercase tracking-wider">
                    <ShieldAlert size={14} />
                    <span>Scientific Governance &amp; Trajectory Limitation</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-surface-400">
                    <strong>Zero Longitudinal Diagnosis Transitions:</strong> Across all 102 participants in the curated ADAM-1 dataset, disease classification remains static over time. The timeline below represents an <em>observed-history trajectory</em> showing recorded visits and retrospective classifier outputs, <u>not a validated forecast of incident dementia conversion</u>.
                  </p>
                </div>
              </div>

              {activeTab === 'lab' && <>
                <ParticipantSimulation key={selectedSubjectId} subjectId={selectedSubjectId} visits={timelineObservations} />
                <ResearchTwinLab />
              </>}

              {/* ── Tab 1: Longitudinal Timeline ── */}
              {activeTab === 'timeline' && (
                <div className="card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-surface-50 uppercase tracking-wider flex items-center gap-2">
                      <Calendar size={15} className="text-primary-400" />
                      <span>Chronological Visit Observations</span>
                    </h3>
                    <span className="text-xs text-surface-400 font-mono">
                      Follow-up Span: {totalFollowUpSpan > 0 ? `${totalFollowUpSpan} days` : 'Not measurable'}
                    </span>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <VisitChart visits={timelineObservations} label="Held-out classifier score" max={1}
                      read={v => v.ad_probability} format={v => `${Math.round(v * 100)}%`} />
                    <VisitChart visits={timelineObservations} label="Shannon diversity"
                      read={v => v.diversity.shannon_index} format={v => v.toFixed(1)} />
                  </div>
                  <p className="text-xs text-surface-400">Scores come from a model that never saw this participant. They are uncalibrated and not a forecast.</p>

                  {timelineObservations.length > 0 ? (
                    <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-surface-700">
                      {timelineObservations.map((v, idx) => {
                        const prob = v.ad_probability
                        return (
                          <div key={v.sample_id || idx} className="relative group">
                            {/* Timeline bullet */}
                            <div className="absolute -left-6 top-3 w-4 h-4 rounded-full border-2 border-surface-900 bg-primary-500 group-hover:scale-125 transition-transform" />

                            <div className="p-3.5 rounded-lg bg-surface-900 border border-surface-700/60 hover:border-surface-600 transition-colors space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-surface-100 font-mono">
                                    Visit {idx + 1}: Sample {v.sample_id || 'unavailable'}
                                  </span>
                                  <span className="text-[11px] px-2 py-0.5 rounded bg-surface-800 text-surface-300 font-mono">
                                    Day {v.study_day ?? 'unavailable'}
                                  </span>
                                  {v.sample_date && (
                                    <span className="text-[11px] text-surface-500 font-mono">
                                      ({v.sample_date})
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] text-surface-400">Held-out classifier score:</span>
                                  <span className="font-mono font-bold text-surface-50">
                                    {Number.isFinite(prob) ? (prob * 100).toFixed(1) + '%' : 'Unavailable'}
                                  </span>
                                </div>
                              </div>

                              <small>Research use only, not a medical device. Individual interval unavailable.</small>
                              {v.sample_id && <ReportDownloads key={v.sample_id} record={v.sample_id} />}
                              {/* Model probability */}
                              <div className="w-full bg-surface-800 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className="h-full bg-sky-500"
                                  style={{ width: `${Number.isFinite(prob) ? Math.min(100, Math.max(0, prob * 100)) : 0}%` }}
                                />
                              </div>

                              {/* Key Taxa Highlights for this visit */}
                              {v.key_taxa && v.key_taxa.length > 0 && (
                                <div className="pt-1 text-[11px] text-surface-400 flex flex-wrap gap-2">
                                  <span className="font-semibold text-surface-300">Observed Taxa:</span>
                                  {v.key_taxa.slice(0, 3).map((t, tidx) => (
                                    <span key={tidx} className="font-mono bg-surface-800 px-1.5 py-0.5 rounded text-surface-200">
                                      {t.species_name || t.name}: {typeof (t.abundance ?? t.value) === 'number' ? (t.abundance ?? t.value).toFixed(2) : t.abundance}%
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="p-6 text-center text-xs text-surface-500 bg-surface-900 rounded-lg border border-surface-700/50">
                      No longitudinal visit records found for this participant.
                    </div>
                  )}
                </div>
              )}

              {/* ── Tab 2: Digital Twin & Biomarkers ── */}
              {activeTab === 'clinical' && timelineObservations.length > 0 && <section className="card p-5 space-y-3">
                <h3 className="text-sm font-bold text-surface-50">Recorded measurements by visit</h3>
                <VisitMeasurements visits={timelineObservations} />
              </section>}
              {activeTab === 'clinical' && digitalTwinProfile && <section className="card p-4 space-y-2">
                <h3>Clinical matches for {digitalTwinProfile.participant_id}</h3>
                <p>First visit per subject. Similarity equals one minus the mean range-scaled difference in age, frailty and malnutrition. Descriptive similarity has no calibrated confidence interval.</p>
                {(digitalTwinProfile.clinical_matches || []).map(m => <p key={m.participant_id}>
                  <a className="text-accent-400 underline" href={'/reports?sample=' + encodeURIComponent(m.sample_id)}>{m.participant_id} · {m.sample_id}</a>
                  {' · Similarity ' + m.similarity.toFixed(3) + ' · Closest on ' + m.closest_features.join(', ') + ' · Recorded label ' + m.recorded_label}
                </p>)}
                {!digitalTwinProfile.clinical_matches?.length && <p>No eligible matches available.</p>}
              </section>}
              {activeTab === 'clinical' && (
                <div className="card p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-surface-50 uppercase tracking-wider flex items-center gap-2">
                      <Brain size={15} className="text-purple-400" />
                      <span>Observed Participant Profile</span>
                    </h3>
                    <span className="text-xs px-2 py-0.5 rounded bg-purple-500/10 text-purple-400 font-mono border border-purple-500/20">
                      Research only
                    </span>
                  </div>

                  {digitalTwinProfile ? (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3.5 rounded-lg bg-surface-900 border border-surface-700/60 space-y-2">
                          <h4 className="font-bold text-surface-200">Patient Longitudinal Summary</h4>
                          <ul className="space-y-1 text-surface-400">
                            <li>Total visits observed: <strong className="text-surface-100 font-mono">{digitalTwinProfile.total_observed_visits ?? timelineObservations.length}</strong></li>
                            <li>Recorded label transitions: <strong className="text-surface-100">None documented</strong></li>
                            <li>Recorded cohort label: <strong className="text-surface-100">{digitalTwinProfile.static_clinical_diagnosis || digitalTwinProfile.diagnosis_status || 'Unavailable'}</strong></li>
                            <li>Mean uncalibrated classifier score: <strong className="text-surface-100 font-mono">{Number.isFinite(digitalTwinProfile.mean_predicted_probability) ? `${(digitalTwinProfile.mean_predicted_probability * 100).toFixed(1)}%` : 'N/A'}</strong></li>
                            <li>Observation span: <strong className="text-surface-100 font-mono">{digitalTwinProfile.observation_span_days ?? totalFollowUpSpan} days</strong></li>
                          </ul>
                        </div>

                        <div className="p-3.5 rounded-lg bg-surface-900 border border-surface-700/60 space-y-2">
                          <h4 className="font-bold text-surface-200">Evidence Limits</h4>
                          <p className="text-surface-400 leading-relaxed text-[11px]">
                            Variation across visits is descriptive. Stable recorded labels do not prove stable cognition or biomarkers.
                          </p>
                          <div className="p-2 rounded bg-surface-800 text-[10px] text-surface-300 font-mono">
                            Future conversion forecast and patient-specific warnings: unavailable.
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-6 text-center text-xs text-surface-500 bg-surface-900 rounded-lg">
                      {profileError || 'Loading profile…'}
                    </div>
                  )}
                </div>
              )}

            </>
          )}
        </div>
      </div>
    </div>
  )
}
