import React, { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ArrowLeft, Check, Link2 } from 'lucide-react'
import { queries } from '../../api/queries'
import { MISSING, plural, recorded } from '../../content/format'
import { useCopy } from '../../hooks/useCopy'
import { recent } from '../../hooks/useRecent'
import Button from '../ui/Button'
import Loaded from '../ui/Loaded'
import Notice from '../ui/Notice'
import Tabs from '../ui/Tabs'
import Tag from '../ui/Tag'
import Measurements from './Measurements'
import PracticeTimeline from './PracticeTimeline'
import Visits from './Visits'
import WhatIf from './WhatIf'
import { visitsOf } from './visits'

const TABS = [['visits', 'Visits'], ['measurements', 'Measurements'], ['what-if', 'What if']]

export default function Record({ id, back }) {
  const [params, setParams] = useSearchParams()
  const until = params.get('until')
  const history = useQuery(queries.history(id, { explain: true, until: until ?? undefined }))
  const profile = useQuery(queries.profile(id))
  const tab = TABS.some(([value]) => value === params.get('tab')) ? params.get('tab') : 'visits'
  const show = value => setParams(current => { const next = new URLSearchParams(current); if (value === 'visits') next.delete('tab'); else next.set('tab', value); return next }, { replace: true })
  const [copied, copy] = useCopy()
  const exists = Boolean(history.data)
  useEffect(() => { if (exists) recent.add(id) }, [exists, id])
  const unknown = history.error?.status === 404

  return <article className="record" aria-label={`Participant ${id}`}>
    <Link to={back} className="record-back link"><ArrowLeft size={18} aria-hidden="true"/>All participants</Link>
    {unknown ? <Notice tone="case" role="alert" title={`There is no participant called ${id}`}><p>Check the ID, or choose someone from the list.</p></Notice>
      : <>
      <header className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2"><h2 className="text-2xl" data-person={id}>{id}</h2>
        {history.data && <><Tag diagnosis={history.data.diagnosis_label === 1}/>
          <Button className="ml-auto" icon={copied === 'copied' ? Check : Link2} onClick={() => copy(location.href)}>{{ copied: 'Link copied', failed: 'Copying was blocked' }[copied] ?? 'Copy link'}</Button></>}</header>
      <p className="sr-only" role="status">{copied === 'copied' ? 'Link copied' : ''}</p>
      <Loaded query={history} what={`the visits of ${id}`} height="32rem">{data => <>
        <dl className="facts">
          <div><dt>Visits</dt><dd>{data.total_available_observations ?? data.observation_count}</dd></div>
          <div><dt>Followed for</dt><dd>{data.max_observed_day > data.baseline_day ? plural(data.max_observed_day - data.baseline_day, 'day') : 'One visit only'}</dd></div>
          <div><dt>Sex</dt><dd>{profile.data?.sex ?? (profile.isPending ? '…' : MISSING)}</dd></div>
          <div><dt>Age at first visit</dt><dd>{profile.isPending ? '…' : recorded(profile.data?.baseline_age)}</dd></div>
        </dl>
        <div className="my-6"><Notice tone="unsure" title="A record of the past, not a forecast">
          <p>No one in this cohort changed diagnosis between visits. The label above was given once and covers every visit, so nothing here can show who will develop Alzheimer&apos;s.</p></Notice></div>
        <Tabs label="Parts of this record" items={TABS} value={tab} onChange={show} panel="record-panel"/>
        <div id="record-panel" role="tabpanel" aria-label={TABS.find(([value]) => value === tab)[1]} className="mt-6">
          {tab === 'visits' && <Visits history={data}/>}
          {tab === 'measurements' && <Measurements history={data} profile={profile}/>}
          {tab === 'what-if' && <div className="grid gap-12"><WhatIf visits={visitsOf(data)}/><PracticeTimeline/></div>}
        </div>
      </>}</Loaded></>}
  </article>
}
