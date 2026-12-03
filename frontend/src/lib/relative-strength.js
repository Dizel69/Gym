// A lift against body weight, one point per workout (upstream lib/relative-strength.js).
// The chart draws the ratio over time: dates across, the share of body weight up.
// A normal lift uses the logged weight. A pull-up or dip adds body weight to the belt.
// An assistance machine subtracts the help, and never grows a one-rep max out of it.
import { EXIDX, isAssisted } from './exercises.js'
import { isBw } from './history.js'
import { isSideSet, isWarmupRow } from './workout-model.js'
import { estimate1RM, DEFAULT_FORMULA } from './onerm.js'

const DAY = 86400000
// A weigh-in further than this from a workout says nothing about that day.
export const BW_MAX_GAP_DAYS = 30

// Belt and vest variants log the plate, not the whole lift. Bench dips stay out.
const LIFTER_MOVEMENT = /\b(pull[- ]?ups?|chin[- ]?ups?|muscle[- ]?ups?|dips?)\b/i
const BENCH_DIP_IDS = new Set(['1755'])

function beltOnLifter(id) {
  const ex = EXIDX[id]
  return ex?.eq === 'weighted' && LIFTER_MOVEMENT.test(ex.n) && !/\bbench/i.test(ex.n) && !BENCH_DIP_IDS.has(id)
}

function onLifter(entry) {
  const bodyweight = entry?.target?.bodyweight ?? entry?.bodyweight
  return bodyweight == null ? isBw({ id: entry?.id }) || beltOnLifter(entry?.id) : !!bodyweight
}

const timeOf = b => {
  if (b?.d) {
    const parsed = Date.parse(String(b.d) + 'T12:00:00')
    if (Number.isFinite(parsed)) return parsed
  }
  const t = Number(b?.t)
  return Number.isFinite(t) ? t : NaN
}

/** Body weight at time `t`. Interpolated between the weigh-ins around it, or the nearest one
 *  outside the log. Null when that nearest one is more than `maxGapDays` away. */
export function bodyweightAt(log, t, maxGapDays = BW_MAX_GAP_DAYS) {
  const pts = (log || [])
    .map(b => ({ t: timeOf(b), w: Number(b?.w) }))
    .filter(b => Number.isFinite(b.t) && Number.isFinite(b.w) && b.w > 0)
    .sort((a, b) => a.t - b.t)
  if (!pts.length || !Number.isFinite(t)) return null
  let before = null, after = null
  for (const p of pts) {
    if (p.t <= t) before = p
    else { after = p; break }
  }
  const gap = p => (p ? Math.abs(p.t - t) : Infinity)
  const limit = maxGapDays * DAY
  if (before && after) {
    if (Math.min(gap(before), gap(after)) > limit) return null
    return before.w + (after.w - before.w) * ((t - before.t) / (after.t - before.t))
  }
  const near = before || after
  return gap(near) <= limit ? near.w : null
}

/** The weight actually moved by one set, or 0 when it cannot be told. */
export function effectiveLoad({ assisted, bodyweight }, w, bw) {
  const load = Number(w) || 0
  if (assisted) return Math.max(0, bw - load)
  if (bodyweight) return bw + load
  return load
}

function workoutAt(w) {
  const t = Number(w?.start)
  if (Number.isFinite(t) && t > 0) return t
  const parsed = Date.parse(String(w?.d || '') + 'T12:00:00')
  return Number.isFinite(parsed) ? parsed : NaN
}

const doneSides = set => [set?.sides?.L, set?.sides?.R].filter(side => side?.done === true)

/** One point per workout: [{ t, d, y, bw, load, assisted }], chronological.
 *  `y` is the load divided by body weight. `basis` is 'e1rm' or 'top'.
 *  No weigh-in near the workout, or no set the basis can use, means no point. */
export function relativeSeries(S, exId, { basis = 'e1rm', formula = DEFAULT_FORMULA } = {}) {
  const out = []
  for (const workout of S?.workouts || []) {
    const t = workoutAt(workout)
    if (!Number.isFinite(t)) continue
    const logged = Number(workout.bw)
    const bw = logged > 0 ? logged : bodyweightAt(S?.bodyweight, t)
    if (!(bw > 0)) continue
    let best = 0
    let viaHelp = false
    for (const entry of workout.entries || []) {
      if (entry?.id !== exId) continue
      const kind = { assisted: isAssisted(entry), bodyweight: onLifter(entry) }
      for (const row of entry.sets || []) {
        if (isWarmupRow(row)) continue
        const sets = isSideSet(row) ? doneSides(row) : (row.done ? [row] : [])
        for (const set of sets) {
          const load = effectiveLoad(kind, set.w, bw)
          if (!(load > 0)) continue
          // Assistance is always the heaviest set. A one-rep max of "body minus help"
          // would say you out-lifted yourself while the machine was still helping.
          const y = basis === 'top' || kind.assisted ? load : estimate1RM(load, set.r, formula)
          if (y > best) { best = y; viaHelp = kind.assisted }
        }
      }
    }
    if (best > 0) out.push({ t, d: workout.d, y: best / bw, load: best, bw, assisted: viaHelp })
  }
  out.sort((a, b) => a.t - b.t)
  return out
}
