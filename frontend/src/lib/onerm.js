import { isSideSet, isWarmupRow } from './workout-model.js'
import { isAssisted } from './exercises.js'
// Estimated one-rep max (issue #18).
//
// Deliberately knows nothing about the exercise database: an estimate needs a weight AND a
// rep count, and only reps-mode sets carry both. Cardio sets ({min, speed}) and timed sets
// ({sec, w}) therefore drop out of every scan here on their own — there is no exercise-type
// check to keep in sync.
//
// Formulas are the usual submaximal-load estimators. Epley is the default because it is the
// one most lifters have seen; all of them agree closely at low reps and diverge as reps rise,
// which is exactly why REP_CAP exists.

// Above this many reps an estimate says more about work capacity than about maximal strength,
// and the formulas disagree by double digits. Refusing to guess beats printing a fantasy.
export const REP_CAP = 12

export const FORMULAS = {
  // Epley 1985 — w · (1 + r/30)
  epley: (w, r) => w * (1 + r / 30),
  // Brzycki 1993 — w · 36/(37 − r); undefined at r ≥ 37, but REP_CAP is far below that
  brzycki: (w, r) => w * 36 / (37 - r),
  // Lombardi 1989 — w · r^0.10
  lombardi: (w, r) => w * Math.pow(r, 0.1)
}
export const DEFAULT_FORMULA = 'epley'

// The spread beside an estimate is how far the usual models disagree at those reps
// (upstream 1.4.7). The estimate itself stays Epley: these readings are only the ends
// of the range, they do not replace the number. A single to failure is a measurement,
// so the range collapses and the UI shows nothing beside it.
const SPREAD_FORMULAS = {
  ...FORMULAS,
  // O'Conner — w · (1 + r/40)
  oconner: (w, r) => w * (1 + r / 40),
  // Mayhew et al. 1992
  mayhew: (w, r) => (w * 100) / (52.2 + 41.9 * Math.exp(-0.055 * r)),
  // Wathan 1994
  wathan: (w, r) => (w * 100) / (48.8 + 53.8 * Math.exp(-0.075 * r)),
  // Lander 1985
  lander: (w, r) => (w * 100) / (101.3 - 2.67123 * r),
}
// RIR %1RM map (Tuchscherer), index 0 = 1 rep to failure. Used only as one more reading
// in the spread, the same way upstream 1.4.7 reads it. The estimate does not take RIR.
const RIR_PCT = [
  100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9,
  71.7, 69.5, 67.5, 65.5, 63.6,
]
const round1 = x => Math.round(x * 10) / 10

// Estimate a 1RM from one set. Returns null for anything it cannot honestly answer:
// missing/zero/negative load, no reps, non-finite input, or more reps than REP_CAP.
// A single rep is not an estimate — it is the measurement — and comes back unchanged.
export function estimate1RM(w, r, formula = DEFAULT_FORMULA) {
  const weight = Number(w)
  const reps = Number(r)
  if (!isFinite(weight) || !isFinite(reps)) return null
  if (weight <= 0 || reps < 1) return null
  if (reps > REP_CAP) return null
  const fn = FORMULAS[formula] || FORMULAS[DEFAULT_FORMULA]
  const est = reps === 1 ? weight : fn(weight, Math.round(reps))
  if (!isFinite(est) || est <= 0) return null
  return Math.round(est * 10) / 10
}

// The same estimate with the spread of the models at those reps: `mid` is what
// estimate1RM() says, `low`/`high` are how far the readings disagree. A single rep
// is a measurement, so low and high equal mid.
export function estimate1RMRange(w, r, formula = DEFAULT_FORMULA) {
  const mid = estimate1RM(w, r, formula)
  if (mid == null) return null
  const reps = Math.round(Number(r))
  if (reps <= 1) return { low: mid, mid, high: mid }
  const weight = Number(w)
  const idx = Math.min(Math.max(reps - 1, 0), RIR_PCT.length - 1)
  const readings = [...Object.values(SPREAD_FORMULAS).map(f => f(weight, reps)), (weight * 100) / RIR_PCT[idx]]
  return {
    low: Math.min(round1(Math.min(...readings)), mid),
    mid,
    high: Math.max(round1(Math.max(...readings)), mid),
  }
}

// How far the models spread around a best estimate, scaled to that estimate so a
// bodyweight lift's own reading keeps its meaning. Null when they agree (one rep).
export function e1rmSpread(best, formula = DEFAULT_FORMULA) {
  if (!best || !(best.est > 0)) return null
  const range = estimate1RMRange(best.w, best.r, formula)
  if (!range || !(range.mid > 0) || range.high - range.low < 0.1) return null
  const k = best.est / range.mid
  return { low: round1(range.low * k), high: round1(range.high * k) }
}

// A per-side row stores the total in `r` (12 left + 12 right = 24) and each arm on its own.
// The estimate reads one arm: 24 is not twenty-four reps of one curl.
function estimateCandidates(set) {
  if (!isSideSet(set)) return [{ w: set.w, r: set.r, side: false }]
  return ['L', 'R']
    .filter(side => set.sides[side]?.done)
    .map(side => ({ w: set.sides[side].w, r: set.sides[side].r, side: true }))
}

// Best estimate out of one workout entry's completed sets.
// `topW` is ignored on purpose: it records the working weight a user confirmed after the
// exercise, with no rep count attached, so it cannot produce an estimate.
export function bestSetOf(entry, formula = DEFAULT_FORMULA) {
  // An assistance machine has no one-rep max to estimate: the load is the help you were given,
  // so Epley on it would rise as you got weaker and call that a record (issue #232). These
  // exercises stay out of the estimate, the curve and the strength list entirely.
  if (isAssisted(entry?.id ? { id: entry.id } : entry)) return null
  let best = null
  ;(entry?.sets || []).forEach(s => {
    if (!s.done || isWarmupRow(s)) return
    for (const c of estimateCandidates(s)) {
      const est = estimate1RM(c.w, c.r, formula)
      if (est === null || (best && est <= best.est)) continue
      best = { est, w: Number(c.w), r: Math.round(Number(c.r)) }
      if (c.side) best.side = true
    }
  })
  return best
}

// One point per workout in which the exercise produced an estimate — feeds the trend chart.
// Chronological, matching the order workouts are appended in.
export function e1rmSeries(S, exId, formula = DEFAULT_FORMULA) {
  if (isAssisted(exId)) return []
  const pts = []
  ;(S.workouts || []).forEach(w => {
    const entry = w.entries.find(e => e.id === exId)
    if (!entry) return
    const best = bestSetOf(entry, formula)
    if (best) pts.push({ t: w.start, d: w.d, y: best.est, w: best.w, r: best.r })
  })
  return pts
}

// All-time best estimate for an exercise, with the set and date it came from — the source
// matters, because "142.5 kg est. from 100×10" is a very different claim from "from 140×1".
export function best1RM(S, exId, formula = DEFAULT_FORMULA) {
  let best = null
  e1rmSeries(S, exId, formula).forEach(p => { if (!best || p.y > best.est) best = { est: p.y, w: p.w, r: p.r, d: p.d, t: p.t } })
  return best
}

// Did this workout beat every estimate that came before it? Used for the finish summary,
// so it compares against history that does not yet contain `w`.
export function is1RMRecord(S, exId, entry, formula = DEFAULT_FORMULA) {
  const now = bestSetOf(entry, formula)
  if (!now) return null
  const prev = best1RM(S, exId, formula)
  return !prev || now.est > prev.est ? { ...now, prev: prev ? prev.est : 0 } : null
}
