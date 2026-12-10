// Treadmill grade on a cardio exercise in the routine, and on each set once the session starts.
//
// Optional everywhere. A set without it is flat, which is what every set logged before this was.
// Nothing stored is rewritten. Bikes, rowers and ropes have no grade to set.
import { isCustomEx } from './exercises.js'

// Treadmills top out around 15 %, incline trainers at 40 %. Half a percent is the finest step.
export const INCLINE_MAX = 40
export const INCLINE_STEP = 0.5

/** A typed or stepped grade: on the half percent, between 0 and 40. A cleared field stays empty. */
export function clampIncline(v) {
  if (v == null || v === '') return null
  const n = Number(v)
  if (!Number.isFinite(n)) return null
  return Math.min(INCLINE_MAX, Math.max(0, Math.round(n / INCLINE_STEP) * INCLINE_STEP))
}

const HILLY = /treadmill|\bwalk|\brun\b|running|\bjog|sprint|stepmill|stair|stepper|elliptical|cross ?trainer|\bhik(e|ing)|incline|trot|march/i
const FLAT = /bike|bicycl|cycl|row(ing|er)?\b|rope|skat|swim|\bski\b|erg\b|jack|burpee|punch|shuffle|hop|jump|climber|crawl/i
const HILLY_EQ = new Set(['elliptical machine', 'stepmill machine'])

/**
 * Whether a cardio exercise offers a grade. Catalogue names and equipment decide it. Your own
 * exercise does, unless its name says it is a bike, a rower and the like.
 */
export function inclineFits(ex) {
  if (!ex || typeof ex !== 'object') return false
  const name = String(ex.n || '')
  if (FLAT.test(name)) return false
  if (HILLY.test(name) || HILLY_EQ.has(String(ex.eq || '').toLowerCase())) return true
  return isCustomEx(ex)
}

/** A grade worth showing: anything above flat. */
export const hasIncline = s => Number(s?.incline) > 0

/** What a new row takes from the set or the plan it follows. */
export const inclineFrom = s => (hasIncline(s) ? { incline: Number(s.incline) } : {})
