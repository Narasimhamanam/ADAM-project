import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { request, send } from '../api/http'

const Context = createContext(null)
export const useConversation = () => useContext(Context)
const fresh = () => ({ id: crypto.randomUUID(), messages: [] })

// Conversations last as long as the browser tab, and never leave it.
const KEY = 'adam-aira'
function restore() {
  let saved
  try { saved = JSON.parse(sessionStorage.getItem(KEY)) } catch { /* damaged or blocked: start afresh */ }
  if (!Array.isArray(saved?.threads) || !saved.threads.length || !saved.threads.every(thread => thread?.id && Array.isArray(thread.messages))) return { threads: [fresh()] }
  const threads = saved.threads.map(thread => {
    const last = thread.messages.at(-1)
    return last?.role !== 'user' ? thread : { ...thread, messages: [...thread.messages, { id: crypto.randomUUID(), role: 'error', question: last.text, text: 'The page was closed or reloaded before the answer arrived.' }] }
  })
  return { ...saved, threads }
}
function store(state) {
  try { if (state.threads.some(({ messages }) => messages.length)) sessionStorage.setItem(KEY, JSON.stringify(state)); else sessionStorage.removeItem(KEY) } catch { /* full or blocked: keep it in memory */ }
}

/** Keeps AIRA's conversations while someone moves between pages, and reads answers as they stream in. */
export function ConversationProvider({ children }) {
  const [saved] = useState(restore)
  const [threads, setThreads] = useState(saved.threads)
  const [selected, select] = useState(saved.selected ?? null)
  const [audience, setAudience] = useState(saved.audience === 'clinician' ? 'clinician' : 'patient')
  const [busy, setBusy] = useState(false)
  const [stages, setStages] = useState([]) // as reported by the server, oldest first
  const [partial, setPartial] = useState('')
  const [record, setRecord] = useState(null)
  const controller = useRef(null)
  const active = threads.find(thread => thread.id === selected) ?? threads[0]
  const update = (id, change) => setThreads(list => list.map(thread => thread.id === id ? { ...thread, messages: change(thread.messages) } : thread))

  useEffect(() => store({ threads, selected, audience }), [threads, selected, audience])
  useEffect(() => () => controller.current?.abort(), [])
  function stop() { controller.current?.abort(); controller.current = null; setBusy(false) }
  function newChat() {
    stop()
    const thread = fresh()
    setThreads(list => [thread, ...list.filter(({ messages }) => messages.length)])
    select(thread.id)
  }
  function clear() { stop(); update(active.id, () => []) }

  async function ask(text) {
    const question = text.trim()
    if (!question || controller.current) return
    const current = new AbortController(), { id } = active
    controller.current = current
    setBusy(true); setPartial(''); setStages(['Contacting the evidence service'])
    const append = message => update(id, messages => [...messages, { id: crypto.randomUUID(), ...message }])
    append({ role: 'user', text: question })
    try {
      const response = await send('/ai/answers/stream', { body: { question, audience, sample_id: record }, signal: current.signal })
      const reader = response.body.getReader(), decoder = new TextDecoder()
      let pending = '', completed = false
      while (!completed) {
        const { done, value } = await reader.read()
        pending += decoder.decode(value, { stream: !done })
        const lines = pending.split('\n')
        pending = lines.pop()
        for (const line of lines.filter(Boolean)) {
          const event = JSON.parse(line)
          if (current.signal.aborted) return
          if (event.phase) setStages(list => [...list, event.phase])
          if (event.text) setPartial(value => value + event.text)
          if (event.result) { append({ role: 'assistant', data: event.result, question, audience }); completed = true }
        }
        if (done && !completed) throw new Error('The answer was cut off.')
      }
    } catch (error) {
      if (!current.signal.aborted) append({ role: 'error', question, text: navigator.onLine ? error.message : 'You are offline. Connect again and retry.' })
    } finally {
      if (controller.current === current) { controller.current = null; setBusy(false) }
    }
  }

  async function feedback(id, value) {
    const message = active.messages.find(item => item.id === id)
    if (!message?.data) return
    const mark = change => update(active.id, messages => messages.map(item => item.id === id ? { ...item, ...change } : item))
    try {
      await request('/ai/answers/feedback', { body: { rating: value, audience: message.audience, pmids: message.data.sources.map(({ pmid }) => pmid).filter(Boolean) } })
      mark({ feedback: value, feedbackError: false })
    } catch { mark({ feedbackError: true }) }
  }

  return <Context.Provider value={{ stages, partial, setRecord, threads, active, choose: id => { stop(); select(id) }, audience, setAudience, busy, ask, stop, newChat, clear, feedback }}>{children}</Context.Provider>
}
