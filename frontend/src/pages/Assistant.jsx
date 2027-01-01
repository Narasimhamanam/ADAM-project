import React, { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ArrowUp, Check, Copy, RefreshCw, Square, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useCopy } from '../hooks/useCopy'
import { useKeyboardInset } from '../hooks/useKeyboardInset'
import { useConversation } from '../context/Conversation'
import { SampleSearch } from '../components/SampleSearch'
import Button from '../components/ui/Button'
import { Select } from '../components/ui/Field'
import Notice from '../components/ui/Notice'

const EXAMPLES = ['Which study examined butyrate and amyloid burden?', 'What do compositional microbiome data mean?', 'How did the model do on the AlzBiom cohort?']

/** Where a quoted passage came from, with a link that can be checked. */
export function reference(source) {
  if (/^[1-9]\d*$/.test(source.pmid ?? '')) return { label: `PubMed ${source.pmid}`, url: `https://pubmed.ncbi.nlm.nih.gov/${source.pmid}/` }
  const pmc = /^PMCID:(PMC[1-9]\d*)$/.exec(source.source_id ?? '')?.[1]
  if (pmc) return { label: pmc, url: `https://pmc.ncbi.nlm.nih.gov/articles/${pmc}/` }
  if (source.doi) return { label: `DOI ${source.doi}`, url: `https://doi.org/${source.doi}` }
  return { label: source.source_id ?? 'No identifier recorded' }
}

/** What was searched, in the numbers the server reported. */
export function searched({ index_version, index_coverage, matching_documents, concepts }) {
  const count = value => Number(value ?? 0).toLocaleString('en-US')
  const scope = index_version === 'pubmed-live' ? `Searched PubMed live, ${count(index_coverage?.documents)} papers in scope.`
    : `Searched saved index ${index_version}: ${count(index_coverage?.documents)} papers, ${count(index_coverage?.chunks)} passages.`
  return concepts?.length && matching_documents !== undefined ? `${scope} ${count(matching_documents)} mention all of: ${concepts.join(', ')}.` : scope
}

function Source({ id, number, source }) {
  const { label, url } = reference(source)
  return <li id={id} tabIndex={-1} className="source" style={{ '--order': number }}>
    <span className="source-number" aria-hidden="true">{number}</span>
    <div><blockquote>{source.claim}</blockquote>
      <p className="mt-2 font-semibold">{url ? <a className="link" href={url} target="_blank" rel="noreferrer">{source.title}</a> : source.title}</p>
      <p className="text-sm text-muted">{[source.authors, source.journal, source.year].filter(Boolean).join(', ')}</p>
      <p className="text-sm text-muted">{[label, source.field && (source.field === 'full_text' ? 'quoted from the full text' : 'quoted from the abstract'),
        source.study_type ? `design: ${source.study_type}` : 'design not recorded', source.sample_size != null ? `${source.sample_size} participants` : 'sample size not recorded'].filter(Boolean).join('; ')}</p></div>
  </li>
}

function Answer({ message, chat }) {
  const { data, question, feedback } = message
  const [state, copyText] = useCopy(), copied = state === 'copied'
  const sourceId = number => `source-${message.id}-${number}`
  const open = number => { const target = document.getElementById(sourceId(number)); target?.scrollIntoView({ block: 'nearest' }); target?.focus() }
  function copy() {
    const lines = [data.answer, data.explanation, ...data.sources.map((source, index) => `[${index + 1}] ${source.title}. ${reference(source).label}`), data.disclaimer]
    copyText(lines.filter(Boolean).join('\n'))
  }
  return <div className="answer" data-sources={data.sources.length > 0 || undefined}>
    <div className="answer-text">
      <p className="text-lg whitespace-pre-line">{data.answer.split(/(\[\d+\])/).map((part, index) => /^\[\d+\]$/.test(part)
        ? <button key={index} type="button" className="cite" aria-label={`Source ${part.slice(1, -1)}`} onClick={() => open(part.slice(1, -1))}>{part.slice(1, -1)}</button> : part)}</p>
      {data.correction_notice && <p>{data.correction_notice}</p>}
      {data.explanation && <p>{data.explanation}</p>}
      {data.caveats && data.caveats !== data.disclaimer && <Notice tone="unsure" title="Keep in mind"><p>{data.caveats}</p></Notice>}
      {data.context && <p className="text-sm text-muted">Asked about sample {data.context.sample_id}, participant {data.context.study_id}, day {data.context.visit_day}.</p>}
      {data.index_version && <p className="text-sm text-muted">{searched(data)}</p>}
      {data.project_source && <p><Link className="link" to={data.project_source}>See the saved study results</Link></p>}
      <div className="answer-actions">
        <button type="button" className="icon-button" aria-label={copied ? 'Copied' : 'Copy answer'} title="Copy answer" onClick={copy}>{copied ? <Check size={18} aria-hidden="true"/> : <Copy size={18} aria-hidden="true"/>}</button>
        <button type="button" className="icon-button" aria-label="Ask again" title="Ask again" disabled={chat.busy} onClick={() => chat.ask(question)}><RefreshCw size={18} aria-hidden="true"/></button>
        {[[1, 'Helpful', ThumbsUp], [-1, 'Not helpful', ThumbsDown]].map(([value, name, Icon]) => <button key={value} type="button" className="icon-button" aria-label={name} title={name}
          aria-pressed={feedback === value} onClick={() => chat.feedback(message.id, value)}><Icon size={18} aria-hidden="true"/></button>)}
        <span role="status" className="sr-only">{copied ? 'Copied' : state === 'failed' ? 'Copying was blocked by the browser' : ''}</span>
      </div>
      {message.feedbackError && <p role="alert" className="field-error">Your rating could not be saved.</p>}
      {data.followups?.length > 0 && <div><p className="text-sm text-muted">You could ask next</p>
        <ul className="grid justify-items-start">{data.followups.map(text => <li key={text}><button type="button" className="suggestion" disabled={chat.busy} onClick={() => chat.ask(text)}>{text}</button></li>)}</ul></div>}
    </div>
    {data.sources.length > 0 && <section className="answer-sources" aria-label="Sources"><h3 className="text-sm text-muted">{data.sources.length === 1 ? 'The source' : 'The sources'}, in their own words</h3>
      <ol>{data.sources.map((source, index) => <Source key={`${source.chunk_id ?? source.pmid ?? source.doi}-${index}`} id={sourceId(index + 1)} number={index + 1} source={source}/>)}</ol></section>}
  </div>
}

export default function Assistant() {
  const chat = useConversation()
  const [params, setParams] = useSearchParams()
  const sample = params.get('sample')?.toUpperCase() ?? ''
  const [draft, setDraft] = useState('')
  useKeyboardInset()
  const field = useRef(null), lastQuestion = useRef(null)
  const { messages } = chat.active
  const last = messages.at(-1)
  const { setRecord } = chat

  // A link or search can bring a question along. It waits in the field, so nothing is sent until the visitor says so.
  const brought = params.get('ask')
  useEffect(() => {
    if (!brought) return
    setDraft(brought.slice(0, 500))
    field.current.focus()
    setParams(current => { const next = new URLSearchParams(current); next.delete('ask'); return next }, { replace: true })
  }, [brought, setParams])
  useEffect(() => setRecord(sample || null), [sample, setRecord])
  useEffect(() => { field.current.style.height = 'auto'; field.current.style.height = `${Math.min(field.current.scrollHeight, 160)}px` }, [draft])
  // A new question moves to the top, so its answer is read from the start.
  const questions = messages.filter(({ role }) => role === 'user').length
  useEffect(() => { lastQuestion.current?.scrollIntoView({ block: 'start' }) }, [questions])

  const send = () => { if (draft.trim() && !chat.busy) { chat.ask(draft); setDraft('') } }
  const attach = value => setParams(current => { const next = new URLSearchParams(current); if (value) next.set('sample', value); else next.delete('sample'); return next }, { replace: true })

  return <div className="assistant">
    <header className="assistant-head"><div><h1>AIRA</h1>
      <p className="mt-1 text-muted">Searches published papers on Alzheimer&apos;s and gut bacteria, and quotes the passages it used. If it finds nothing, it says so.</p></div>
      {(messages.length > 0 || chat.threads.length > 1) && <div className="flex flex-wrap items-end gap-3">
        {chat.threads.length > 1 && <Select label="Conversation" className="w-56" value={chat.active.id} onChange={chat.choose} options={chat.threads.map(thread => [thread.id, thread.messages[0]?.text ?? 'New conversation'])}/>}
        {messages.length > 0 && <><Button onClick={chat.newChat}>New conversation</Button><Button variant="quiet" onClick={chat.clear}>Clear</Button></>}</div>}
    </header>

    <div className="conversation">
      {!messages.length && <section aria-label="Examples" className="mt-4"><h2>Try a question</h2>
        <ul className="mt-2 grid justify-items-start">{EXAMPLES.map(text => <li key={text}><button type="button" className="suggestion" onClick={() => chat.ask(text)}>{text}</button></li>)}</ul></section>}
      {messages.map(message => message.role === 'user' ? <h2 key={message.id} ref={lastQuestion} className="question">{message.text}</h2>
        : message.role === 'error' ? <Notice key={message.id} tone="case" title="No answer yet" role="alert"><p>{message.text}</p><Button className="mt-3" onClick={() => chat.ask(message.question)}>Try again</Button></Notice>
          : <Answer key={message.id} message={message} chat={chat}/>)}
      {chat.busy && chat.partial && <p className="text-lg">{chat.partial}</p>}
      {chat.busy && <ol className="stages" aria-label="Progress">{chat.stages.map((stage, index) => {
        const done = index < chat.stages.length - 1
        return <li key={stage} data-state={done ? 'done' : 'current'}>{done ? <Check size={18} aria-hidden="true"/> : <span className="stage-dot" aria-hidden="true"/>}{stage}</li>
      })}</ol>}
      <p className="sr-only progress" role="status">{chat.busy ? chat.stages.at(-1) : last?.data ? 'Answer ready.' : ''}</p>
    </div>

    <form className="composer" onSubmit={event => { event.preventDefault(); send() }}>
      <div className="composer-row">
        <textarea ref={field} rows={1} maxLength={500} aria-label="Your question" aria-describedby="composer-note" placeholder="Ask about published research" value={draft} onChange={event => setDraft(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send() } }}/>
        {chat.busy ? <button type="button" className="send" aria-label="Stop" onClick={chat.stop}><Square size={18} aria-hidden="true"/></button>
          : <button className="send" aria-label="Ask" disabled={!draft.trim()}><ArrowUp size={20} aria-hidden="true"/></button>}
      </div>
      <details className="composer-options"><summary>{chat.audience === 'patient' ? 'Plain answers' : 'Answers for clinicians'}{sample && `, about sample ${sample}`}</summary>
        <div className="grid gap-4 py-3 sm:grid-cols-2">
          <Select label="Write for" value={chat.audience} onChange={chat.setAudience} options={[['patient', 'Patients and families'], ['clinician', 'Clinicians and researchers']]}/>
          <div><SampleSearch label="Ask about one sample" value={sample} onChoose={attach}/>{sample && <Button variant="quiet" className="mt-1" onClick={() => attach('')}>Ask without a sample</Button>}</div>
        </div></details>
      <p id="composer-note" className="composer-note">Research use only. Key words from your question may be sent to PubMed, so leave out personal details.</p>
    </form>
  </div>
}
