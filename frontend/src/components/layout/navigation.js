/** Where everything is. The header, the phone tab bar, the section tabs and the tab titles all read this. */
import { BookOpenText, House, Microscope, Users } from 'lucide-react'

const PARTICIPANTS = [
  ['/patients', 'Records'],
  ['/patients/compare', 'Compare'],
  ['/analyze', 'Run a model'],
  ['/reports', 'Reports'],
]
const EVIDENCE = [
  ['/evidence/reliability', 'Reliability'],
  ['/evidence/medicines', 'Medicines and causes'],
  ['/evidence/published', 'Published research'],
  ['/evidence/cohorts', 'Other cohorts'],
  ['/evidence/datasets', 'Datasets'],
]

export const DESTINATIONS = [
  { to: '/overview', label: 'Overview', icon: House, pages: [['/overview', 'Overview']] },
  { to: '/patients', label: 'Participants', icon: Users, pages: PARTICIPANTS },
  { to: '/evidence/reliability', label: 'Evidence', icon: Microscope, pages: EVIDENCE },
  { to: '/assistant', label: 'AIRA', icon: BookOpenText, pages: [['/assistant', 'AIRA']] },
]

const TITLES = { ...Object.fromEntries(DESTINATIONS.flatMap(({ pages }) => pages)), '/patients': 'Participants', '/patients/compare': 'Compare participants', '/settings': 'Settings', '/glossary': 'What the terms mean' }

export const destinationOf = path => DESTINATIONS.find(({ pages }) => pages.some(([to]) => to === path))
export const titleOf = path => `${TITLES[path] ?? 'Page not found'} | ADAM-1 Enhanced`
