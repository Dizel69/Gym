import { useMemo } from 'react'
import BodyMap from './BodyMap.jsx'
import { loadOfRoutine } from '../lib/muscles.js'

// A thumbnail of what a complex hits, on its row in the plan list. The row itself is the
// button, so the map is hidden from screen readers and takes no taps of its own. A complex
// that hits nothing yet draws nothing.
export default function MiniBodyMap({ routines, body }) {
  const load = useMemo(() => loadOfRoutine({ ex: (routines || []).flatMap(r => r?.ex || []) }), [routines])
  if (!Object.values(load).some(v => v > 0)) return null
  return <span className="bm-mini-wrap" data-tour="plan-body" aria-hidden="true"><BodyMap className="bm-mini" load={load} body={body} /></span>
}
