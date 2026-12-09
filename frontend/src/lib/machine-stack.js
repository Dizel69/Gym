// A machine or cable block with its own pins (upstream #688). The weights that pin really
// selects live on the exercise, S.stackWeights[exId] = { unit, weights, _ts }. Progression,
// deloads, warm-ups and the + and − buttons land on that list. With no list, the exercise
// keeps its increment. Assistance machines are help, not a load stack, so a list on one is ignored.
//
// The numbers stay in the unit they were typed in. A profile that later reads them in the other
// unit converts on the way out, so the plates on the machine do not get reinterpreted.
import { EXIDX, isAssisted } from './exercises.js'

const tidy = w => Math.round(w * 1000) / 1000
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const unitOf = S => (S?.unit === 'lb' ? 'lb' : 'kg')
const LB_KG = 0.45359237
const EPS = 1e-6

/** Equipment with a pin-selected stack of its own. Your own exercises can have one too. */
export const STACK_EQ = new Set(['leverage machine', 'cable', 'sled machine'])

const exOf = exOrId => (typeof exOrId === 'string' ? EXIDX[exOrId] : exOrId)

/** Whether the exercise (object or id) gets the stack editor: a machine or cable, not assistance. */
export function canHaveStack(exOrId) {
  const ex = exOf(exOrId)
  if (!ex || isAssisted(ex)) return false
  return STACK_EQ.has(ex.eq) || ex.custom === true
}

/** Sorted, de-duplicated, positive weights. */
export const cleanWeights = list => [...new Set((Array.isArray(list) ? list : [])
  .map(Number).filter(w => Number.isFinite(w) && w > 0 && w < 10000).map(tidy))].sort((a, b) => a - b)

/**
 * The weights this exercise's machine has, lightest first, in the profile's unit; [] when none
 * are listed.
 */
export function stackOf(S, exId) {
  const e = isMap(S?.stackWeights) ? S.stackWeights[exId] : null
  if (!isMap(e)) return []
  const ws = cleanWeights(e.weights)
  const from = e.unit === 'lb' ? 'lb' : 'kg'
  const to = unitOf(S)
  if (from === to) return ws
  return cleanWeights(ws.map(w => Math.round((to === 'lb' ? w / LB_KG : w * LB_KG) * 10) / 10))
}

/**
 * S.stackWeights with this exercise's list set to `weights` in the profile's unit, stamped.
 * An empty list is "no stack" again, kept as a stamped entry so the clear wins a sync too.
 */
export function withStack(S, exId, weights, now = Date.now()) {
  const ws = cleanWeights(weights)
  return {
    ...(isMap(S?.stackWeights) ? S.stackWeights : {}),
    [exId]: ws.length ? { unit: unitOf(S), weights: ws, _ts: now } : { _ts: now },
  }
}

/** An even stack for the quick fill: `count` weights from `first` (or `step` when 0) up by `step`. */
export function stackFromStep(first, step, count) {
  const a = Number(first) || 0
  const d = Number(step) || 0
  const n = Math.min(100, Math.max(0, Math.floor(Number(count) || 0)))
  if (!(d > 0)) return []
  const out = []
  for (let i = 0; i < n; i++) out.push(tidy((a > 0 ? a : d) + d * i))
  return cleanWeights(out)
}

/**
 * Several weights typed or pasted at once: one per line, or separated by commas, semicolons
 * or spaces. `decimalComma` is whether this language writes 2,5 for two and a half.
 */
export function parseWeightList(text, decimalComma = false) {
  let s = String(text || '').replace(/(kg|lbs?)\b/gi, ' ').replace(/[،，、；]/g, ' ')
  s = decimalComma ? s.replace(/,(?=\s|$)/g, ' ') : s.replace(/,/g, ' ')
  return cleanWeights(s.split(/[\s;]+/).filter(Boolean).map(tok => {
    const n = tok.replace(',', '.')
    return /^\d*\.?\d+$/.test(n) ? Number(n) : NaN
  }))
}

/** The pin list for this exercise, or null when the increment's grid stays in charge. */
export function ownedWeightsFor(S, cfg) {
  if (isAssisted({ ...(cfg || {}) })) return null
  const stack = stackOf(S, cfg?.id)
  return stack.length ? stack : null
}

/** 'stack' when ownedWeightsFor answers from a pin list, otherwise null. */
export function ownedKindFor(S, cfg) {
  return ownedWeightsFor(S, cfg) ? 'stack' : null
}

/** The `n`-th owned weight above `w` (the nearest one for an off-list weight); null past the heaviest. */
export function ownedUp(ws, w, n = 1) {
  const above = (ws || []).filter(x => x > (Number(w) || 0) + EPS)
  if (!above.length) return null
  return above[Math.min(n, above.length) - 1]
}

/** The nearest owned weight below `w`; null under the lightest. */
export function ownedDown(ws, w) {
  const below = (ws || []).filter(x => x < (Number(w) || 0) - EPS)
  return below.length ? below[below.length - 1] : null
}

/** The heaviest owned weight at or under `x`, else the lightest you have. */
export function ownedFloor(ws, x) {
  const list = ws || []
  const under = list.filter(v => v <= x + EPS)
  return under.length ? under[under.length - 1] : (list[0] ?? 0)
}

/** One tap of a stepper over owned weights: the neighbour in that direction, or where it is at either end. */
export function stepOwned(ws, v, dir) {
  const next = dir > 0 ? ownedUp(ws, v) : ownedDown(ws, v)
  return next ?? (Number(v) || 0)
}

/**
 * A deload over owned weights: the owned weight nearest `w × factor` that is lighter than `w`.
 * With nothing lighter it holds `w`.
 */
export function ownedDeload(ws, w, factor) {
  const below = (ws || []).filter(x => x < w - EPS)
  if (!below.length) return w
  const ideal = w * factor
  return below.reduce((best, x) => (
    Math.abs(x - ideal) < Math.abs(best - ideal) - EPS
    || (Math.abs(x - ideal) <= Math.abs(best - ideal) + EPS && x > best) ? x : best
  ), below[0])
}

/** The owned weights either side of an ideal load, never above `max` (or at it, when `strict`). */
export function ownedAround(ideal, ws, max, strict) {
  if (!(ideal > 0) || !(max > 0)) return []
  const ok = (ws || []).filter(x => x > 0 && x <= max + 1e-9 && (!strict || x < max - 1e-9))
  const low = ok.filter(x => x <= ideal + EPS).pop()
  const high = ok.find(x => x >= ideal - EPS)
  return [...new Set([low, high].filter(x => x != null))].sort((a, b) => a - b)
}
