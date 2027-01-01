/** Functions the pages call. Reads share one cache, defined in queries.js. */
import { request } from './http'
import { queries, recorded } from './queries'
import { queryClient } from './queryClient'

const read = query => queryClient.fetchQuery(query)

export const fetchSystemInfo = () => read(queries.system())
export const fetchAvailableSamples = (limit = 350) => read(queries.samples()).then(rows => rows.slice(0, limit))
export const executeAdamWorkflow = sampleId => request('/ml/workflow/execute', { body: { sample_id: sampleId } })

export const fetchTrajectorySubjects = () => read(queries.participants())
export const fetchSubjectTrajectory = (subjectId, includeShap = false, maxHorizonDay = null) =>
  read(queries.history(subjectId, { explain: includeShap, until: maxHorizonDay }))
export const fetchTrajectoryLiterature = (subjectId, sampleId) => read(queries.visitLiterature(subjectId, sampleId))
export const compareSubjectTrajectories = subjectIds => request('/trajectory/compare', { body: { subject_ids: subjectIds } })
export const fetchTrajectoryEvaluation = () => read(recorded.followup)
export const fetchRiskModelCapabilities = () => read(queries.capabilities())
export const fetchDigitalTwinProfile = (_cohort, participantId) => read(queries.profile(participantId))

export const fetchResearchDatasets = () => read(recorded.datasets)
export const fetchRigorReport = () => read(recorded.rigor)
