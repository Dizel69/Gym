// Records on the set itself: the trophy a set earns the moment it is ticked, and the same mark
// on that set in the journal. Adapted from upstream set-records.js. This fork logs one
// dumbbell, not a pair, and has no 1RM formula picker, so the estimate is Epley.
//
// Four kinds, kept apart because they are different claims:
//   weight  the heaviest load ever (on an assistance machine, the least help). The same
//           decision the finish summary makes with beatsWeight.
//   reps    the most reps at this weight or heavier (on an assistance machine, at this much
//           help or less). A weight never lifted before is a weight record, not a rep record.
//   e1rm    the best estimated 1RM.
//   volume  the biggest single set, weight × reps.
// A set is held against the history before its session plus the sets before it in that session,
// so set 3 can beat set 2 and both keep the trophy they earned. An exercise logged for the first
// time sets no records: everything would be one, which says nothing.
//
// Warm-ups never count. A per-side row counts each side as its own set. Only rep work with a
// load or with reps has records here; holds and cardio have their own lines elsewhere.
import { isWarmupRow, isSideSet } from './workout-model.js'
import { metricRowsForEntry, bestWeightFor } from './history.js'
import { isAssisted, beatsWeight } from './exercises.js'
import { estimate1RM, best1RM, DEFAULT_FORMULA } from './onerm.js'
import { workoutAt } from './set-trend.js'

export const RECORD_KINDS = ['weight', 'reps', 'e1rm', 'volume']

const EPS = 1e-9
const num = v => Number(v) || 0
const sidesOf = s => (isSideSet(s) ? [s.sides.L, s.sides.R] : [s])

/** Whether the trophies are on. On unless switched off. There is no switch yet. */
export const liveRecordsOn = S => S?.liveRecords !== false

function doneSets(entry) {
  const out = []
  for (const row of metricRowsForEntry(entry, 'reps')) {
    for (const s of sidesOf(row)) if (s?.done === true && num(s.r) > 0) out.push({ w: num(s.w), r: Math.round(num(s.r)) })
  }
  return out
}

const cache = new WeakMap()

/**
 * What the history `H` holds for `exId`: `{ any, weight, e1rm, volume, points }`.
 * `weight` and `e1rm` come from the same readers as the finish summary.
 */
export function recordBaseline(H, exId, { formula = DEFAULT_FORMULA } = {}) {
  const ws = H?.workouts
  if (!Array.isArray(ws) || exId == null) return emptyBaseline(exId)
  let byKey = cache.get(ws)
  if (!byKey) { byKey = new Map(); cache.set(ws, byKey) }
  const key = exId + '|' + formula
  if (byKey.has(key)) return byKey.get(key)
  const points = []
  for (const w of ws) {
    for (const en of w?.entries || []) if (en?.id === exId) points.push(...doneSets(en))
  }
  const assisted = isAssisted(exId)
  const base = {
    exId, assisted,
    any: points.length > 0,
    weight: bestWeightFor(H, exId),
    e1rm: assisted ? 0 : (best1RM(H, exId, formula)?.est || 0),
    volume: assisted ? 0 : Math.max(0, ...points.map(p => p.w * p.r)),
    points,
  }
  byKey.set(key, base)
  return base
}

const emptyBaseline = exId => ({ exId, assisted: isAssisted(exId), any: false, weight: 0, e1rm: 0, volume: 0, points: [] })

const atOrHarder = (assisted, pw, w) => (assisted ? pw <= w + EPS : pw >= w - EPS)

/** The most reps the baseline holds at `w` or a harder load, or null when nothing was done there. */
export function repsRecordAt(base, w) {
  let best = null
  for (const p of base?.points || []) {
    if (!atOrHarder(base.assisted, p.w, num(w))) continue
    if ((p.w > 0) !== (num(w) > 0)) continue
    if (best == null || p.r > best) best = p.r
  }
  return best
}

/** The kinds of record one set `{ w, r }` sets against `base`, in RECORD_KINDS order. */
export function recordKindsOf(set, base, formula = DEFAULT_FORMULA) {
  if (!base?.any || !set) return []
  const w = num(set.w), r = Math.round(num(set.r))
  if (!(r > 0)) return []
  const kinds = []
  if (w > 0 && base.weight > 0 && beatsWeight(base.exId, w, base.weight)) kinds.push('weight')
  const rec = repsRecordAt(base, w)
  if (rec != null && r > rec) kinds.push('reps')
  if (!base.assisted && w > 0) {
    const est = estimate1RM(w, r, formula)
    if (est != null && base.e1rm > 0 && est > base.e1rm + EPS) kinds.push('e1rm')
    if (base.volume > 0 && w * r > base.volume + EPS) kinds.push('volume')
  }
  return kinds
}

function fold(base, set, formula) {
  const w = num(set.w), r = Math.round(num(set.r))
  if (!(r > 0)) return base
  const est = !base.assisted && w > 0 ? estimate1RM(w, r, formula) : null
  const better = w > 0 && (base.weight <= 0 || (base.assisted ? w < base.weight : w > base.weight))
  return {
    ...base,
    weight: better ? w : base.weight,
    e1rm: est != null && est > base.e1rm ? est : base.e1rm,
    volume: !base.assisted && w * r > base.volume ? w * r : base.volume,
    points: [...base.points, { w, r }],
  }
}

/**
 * The record kinds of every set of `entry`, by row index. A per-side row lists the kinds
 * either side set. Each row is held against the history and the done rows above it.
 */
export function entryRecords(entry, base, formula = DEFAULT_FORMULA) {
  const rows = entry?.sets || []
  const out = rows.map(() => [])
  if (!base?.any) return out
  let running = base
  rows.forEach((row, i) => {
    if (!row || isWarmupRow(row)) return
    const kinds = new Set()
    for (const side of sidesOf(row)) {
      if (side?.done !== true || !(num(side.r) > 0)) continue
      if (row.sec != null && row.r == null) continue
      for (const k of recordKindsOf(side, running, formula)) kinds.add(k)
      running = fold(running, side, formula)
    }
    out[i] = RECORD_KINDS.filter(k => kinds.has(k))
  })
  return out
}

/** The same marks on a saved workout, held against the workouts before it only. */
export function savedEntryRecords(S, w, entry, { formula = DEFAULT_FORMULA } = {}) {
  const at = workoutAt(w)
  const before = (S?.workouts || []).filter(x => x && x !== w && (w?.id == null || x.id !== w.id) && workoutAt(x) < at)
  return entryRecords(entry, recordBaseline(beforeView(S, before), entry?.id, { formula }), formula)
}

const beforeCache = new WeakMap()
function beforeView(S, before) {
  const list = S?.workouts
  if (!Array.isArray(list)) return { ...S, workouts: before }
  let byLen = beforeCache.get(list)
  if (!byLen) { byLen = new Map(); beforeCache.set(list, byLen) }
  const key = before.length + ':' + (before.at(-1)?.id ?? '') + ':' + (before[0]?.id ?? '')
  const hit = byLen.get(key)
  if (hit && hit.S === S) return hit.view
  const view = { ...S, workouts: before }
  byLen.set(key, { S, view })
  return view
}
