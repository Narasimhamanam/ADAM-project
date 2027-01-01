import React, { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { queries } from '../api/queries'
import { label as diagnosis, plural } from '../content/format'
import Combobox from './ui/Combobox'

const UNREACHABLE = 'The list could not be loaded, because the server is not answering.'

/** Finds one of the 335 samples by sample, participant or recorded label. */
export function SampleSearch({ label = 'Sample', value = '', onChoose, ...rest }) {
  const { data, isPending, isError } = useQuery(queries.samples())
  const options = useMemo(() => data?.map(({ sample_id, study_id, alzheimers }) => (
    { value: sample_id, label: sample_id, detail: `participant ${study_id}, ${diagnosis(alzheimers)}` })), [data])
  return <Combobox label={label} options={options} loading={isPending} problem={isError && UNREACHABLE} text={value} placeholder="Type a sample or participant"
    onChoose={option => onChoose(option.value)} {...rest}/>
}

/** Finds a participant. The list is only fetched when someone starts to use the field. */
export function ParticipantSearch({ label = 'Participant', value = '', onChoose, ...rest }) {
  const { data, isPending, isError } = useQuery({ ...queries.participants(), enabled: false })
  const client = useQueryClient()
  const options = useMemo(() => data?.subjects.map(person => (
    { value: person.subject_id, label: person.subject_id, detail: `${plural(person.observation_count, 'visit')}, ${diagnosis(person.diagnosis_label)}` })), [data])
  return <Combobox label={label} options={options} loading={isPending} problem={isError && UNREACHABLE} text={value} placeholder="Type a participant ID"
    onOpen={() => client.ensureQueryData(queries.participants()).catch(() => {})} onChoose={option => onChoose(option.value)} {...rest}/>
}
