/** Every page the browser checks open, with a real record where a page needs one. */
export const PAGES = [
  '/overview',
  '/patients', '/patients?participant=CH1-011', '/patients?participant=CH1-011&tab=measurements', '/patients?participant=CH1-011&tab=what-if',
  '/patients/compare?ids=CH1-011,CH1-173', '/analyze', '/reports', '/reports?sample=FB100',
  '/evidence/reliability', '/evidence/medicines', '/evidence/published', '/evidence/cohorts', '/evidence/datasets',
  '/assistant', '/glossary', '/settings', '/no-such-page',
]

/** Runs work on every item, a few at a time. */
export async function each(items, work, atOnce = 4) {
  const queue = [...items]
  await Promise.all(Array.from({ length: atOnce }, async () => { while (queue.length) await work(queue.shift()) }))
}
