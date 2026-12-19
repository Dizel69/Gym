// Which muscles an exercise trains, and how hard — the data behind every muscle map.
//
// The exercise dataset names muscles in free text and is not consistent about it:
// "shoulders", "deltoids" and "delts" are the same thing, so are "quads" and
// "quadriceps", "lats" and "latissimus dorsi", "core" and "abdominals". Nineteen
// primary and forty secondary spellings collapse onto the muscles the body
// map can actually draw, via ALIAS below. Anything genuinely undrawable (hands,
// ankles, "cardiovascular system") maps to null and is dropped rather than guessed at.

import { isWarmupRow } from './workout-model.js'
import { EXIDX, smOf } from './exercises.js'
import { todayISO, weekKey, MONDAY } from './format.js'
import { scheduleFor } from './week-cycle.js'

// The muscles a map can shade, in head-to-toe order — also the order of any list
// built from them, so "what am I neglecting" reads top-down like a body.
export const CHEST_HEADS = ['upper-chest', 'mid-chest', 'lower-chest']

export const MUSCLES = [
  'trapezius', 'front-deltoid', 'side-deltoid', 'rear-deltoid', ...CHEST_HEADS, 'lats', 'upper-back', 'serratus',
  'biceps', 'triceps', 'forearm',
  'abs', 'obliques', 'lower-back',
  'gluteal', 'quadriceps', 'hamstring', 'adductors', 'hip-flexors',
  'calves',
]

// A picked list in the map's own order rather than the order the chips were tapped in — two
// people building the same exercise get the same exercise. Unknown names keep their place at the end.
export const inMuscleOrder = list => {
  const at = m => {
    if (m === 'chest') return MUSCLES.indexOf('upper-chest')
    const i = MUSCLES.indexOf(m)
    return i < 0 ? MUSCLES.length : i
  }
  return [...(list || [])].sort((a, b) => at(a) - at(b))
}

// Drawn as the silhouette, never shaded: they carry no training load.
export const INERT = ['head', 'hair', 'neck', 'hands', 'feet', 'knees', 'ankles']

// English display names; these strings are the i18n keys (see lib/i18n.js). The packs know
// the cardio pseudo-muscle only under the dataset's own lowercase spelling, and every place
// that shows it capitalises with CSS — a capitalised key here rendered English everywhere.
export const MUSCLE_NAME = {
  trapezius: 'Traps', 'front-deltoid': 'Front delts', 'side-deltoid': 'Side delts', 'rear-deltoid': 'Rear delts',
  deltoids: 'Shoulders', chest: 'Chest', 'upper-chest': 'Upper chest', 'mid-chest': 'Mid chest', 'lower-chest': 'Lower chest',
  lats: 'Lats', 'upper-back': 'Upper back',
  serratus: 'Serratus', biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms',
  abs: 'Abs', obliques: 'Obliques', 'lower-back': 'Lower back', gluteal: 'Glutes',
  quadriceps: 'Quads', hamstring: 'Hamstrings', adductors: 'Adductors',
  'hip-flexors': 'Hip flexors', calves: 'Calves', 'cardiovascular system': 'cardiovascular system',
}

// Every spelling that occurs in the dataset's `tg` and `sm` fields. null = not drawable.
const ALIAS = {
  // primaries
  abs: 'abs', biceps: 'biceps', glutes: 'gluteal',
  triceps: 'triceps', 'upper back': 'upper-back', lats: 'lats', calves: 'calves',
  quads: 'quadriceps', forearms: 'forearm', hamstrings: 'hamstring', spine: 'lower-back',
  traps: 'trapezius', adductors: 'adductors', 'serratus anterior': 'serratus',
  abductors: 'gluteal', 'levator scapulae': 'trapezius', 'cardiovascular system': 'cardiovascular system',
  // A bare "deltoid" is resolved from the exercise name in deltHeads(). These
  // spellings name one head outright.
  'front delts': 'front-deltoid', 'front deltoids': 'front-deltoid', 'anterior deltoid': 'front-deltoid',
  'side delts': 'side-deltoid', 'lateral deltoid': 'side-deltoid', 'lateral deltoids': 'side-deltoid',
  'middle delts': 'side-deltoid', 'medial deltoid': 'side-deltoid',
  'rear deltoids': 'rear-deltoid', 'rear delts': 'rear-deltoid', 'posterior deltoid': 'rear-deltoid',
  shoulders: 'front-deltoid', deltoids: 'front-deltoid', delts: 'front-deltoid',
  'rotator cuff': 'rear-deltoid', quadriceps: 'quadriceps', core: 'abs', abdominals: 'abs',
  'lower abs': 'abs', 'upper chest': 'upper-chest', 'hip flexors': 'hip-flexors',
  obliques: 'obliques', 'lower back': 'lower-back', rhomboids: 'upper-back',
  trapezius: 'trapezius', back: 'upper-back', 'latissimus dorsi': 'lats',
  // The shin outline stays on the drawing and is painted with the calves.
  // It is not its own muscle: a calf raise colours both, a squat only as much as it colours the calves.
  brachialis: 'biceps', soleus: 'calves', shins: 'calves', tibialis: 'calves', wrists: 'forearm',
  'wrist flexors': 'forearm', 'wrist extensors': 'forearm', 'grip muscles': 'forearm',
  groin: 'adductors', 'inner thighs': 'adductors',
  ankles: null, feet: null, hands: null, 'ankle stabilizers': null,
  sternocleidomastoid: null,
}

// Custom exercises carry only a body part, so they fall back to it. Weights inside a
// group sum to 1 — "upper legs" spreads over three muscles rather than counting triple.
const BY_BODYPART = {
  chest: { 'upper-chest': 1, 'mid-chest': 1, 'lower-chest': 1 },
  back: { lats: 0.4, 'upper-back': 0.4, 'lower-back': 0.2 },
  shoulders: { 'front-deltoid': 0.4, 'side-deltoid': 0.4, 'rear-deltoid': 0.2 },
  'upper arms': { biceps: 0.5, triceps: 0.5 },
  'lower arms': { forearm: 1 },
  waist: { abs: 0.7, obliques: 0.3 },
  'upper legs': { quadriceps: 0.4, hamstring: 0.35, gluteal: 0.25 },
  'lower legs': { calves: 1 },
  neck: { trapezius: 1 },
  'full body': { 'upper-chest': 0.2, 'mid-chest': 0.2, 'lower-chest': 0.2, lats: 0.1, 'upper-back': 0.1, gluteal: 0.2, quadriceps: 0.2, hamstring: 0.1, abs: 0.1 },
  cardio: {},
}

const SECONDARY = 0.4   // a supporting muscle counts this much against a primary

// A logged walk or run is leg work even though the catalogue files it under cardio.
// One 30-minute session is enough for the quads and glutes to count as fatigued,
// which is what a brisk commute actually feels like. A short stroll stays under that line.
function locomotionLegs(ex) {
  const n = String(ex?.n || ex?.name || '').toLowerCase()
  if (!/\bwalk|\brunn?ing|\brun\b|\bjog|\bhike|\bstair|\bsprint|\btreadmill|ходьб|пробежк/.test(n)) return null
  return { quadriceps: 1, gluteal: 1, hamstring: 0.6, calves: 0.8 }
}

const GENERIC_DELT = new Set(['delts', 'deltoid', 'deltoids', 'shoulders', 'shoulder'])
const GENERIC_CHEST = new Set(['pectorals', 'chest', 'pecs', 'pectoralis'])

// Written on custom exercises and history snapshots since the lats left the upper back.
// Older data named one muscle, "Lats & upper back", so that slug still means both.
export const MUSCLE_MODEL = 2
const isCatalogueCopy = ex => !ex.custom && !ex.muscleWeights && !!ex.id && !!EXIDX[ex.id]
const isLegacy = ex => !!ex && typeof ex === 'object' && ex.mv !== MUSCLE_MODEL && !isCatalogueCopy(ex)
const legacySlugs = (slug, ex) => (isLegacy(ex) && slug === 'upper-back' ? ['lats', 'upper-back'] : [slug])

export function isChestMuscleToken(name) {
  const token = String(name || '').toLowerCase().trim()
  return GENERIC_CHEST.has(token) || token === 'upper chest' || CHEST_HEADS.includes(token)
}

export function chestHeadsForTags(ex, minWeight = 0.35) {
  const weights = musclesOf(ex)
  return CHEST_HEADS.filter(slug => (weights[slug] || 0) >= minWeight)
}

function isOverheadPress(ex) {
  const n = String(ex?.n || ex?.name || '').toLowerCase()
  if (/\bbench\b|\bflye?\b|\bdip\b|\bpush[- ]?up\b|\bpullover\b|\bcrossover\b/.test(n)) return false
  if (/\b(lateral raise|front raise|rear fly|reverse fly)\b/.test(n)) return false
  const shoulder = ex?.bp === 'shoulders'
    || /\b(shoulder press|overhead press|military press|arnold press)\b/.test(n)
  if (!shoulder) return false
  return /\b(press|military|arnold|push press|jerk)\b/.test(n)
}

/** Per-head multipliers (0…1) when a generic chest token is resolved from the exercise. */
export function chestPortion(ex) {
  const n = String(ex?.n || ex?.name || '').toLowerCase()

  if (isOverheadPress(ex)) return { 'upper-chest': 1, 'mid-chest': 0, 'lower-chest': 0 }

  if (/(decline push[- ]?up|feet[- ]elevated push[- ]?up|feet[- ]up push[- ]?up)\b/.test(n)
      || (/\bpush[- ]?up\b/.test(n) && /\bdecline\b/.test(n) && !/\bincline\b/.test(n))) {
    return { 'upper-chest': 1, 'mid-chest': 0.6, 'lower-chest': 0.35 }
  }
  if (/(incline push[- ]?up|hands[- ]elevated push[- ]?up)\b/.test(n)
      || (/\bpush[- ]?up\b/.test(n) && /\bincline\b/.test(n))) {
    return { 'lower-chest': 1, 'mid-chest': 0.6, 'upper-chest': 0.35 }
  }
  if (/low[- ]to[- ]high/.test(n) && /\b(fly|flye|crossover)\b/.test(n)) {
    return { 'upper-chest': 1, 'mid-chest': 0.55, 'lower-chest': 0.25 }
  }
  if (/high[- ]to[- ]low/.test(n) && /\b(fly|flye|crossover)\b/.test(n)) {
    return { 'lower-chest': 1, 'mid-chest': 0.55, 'upper-chest': 0.25 }
  }
  if (/\bdip\b/.test(n) || (/\bdecline\b/.test(n) && /\b(bench|press|fly|flye)\b/.test(n))) {
    return { 'lower-chest': 1, 'mid-chest': 0.6, 'upper-chest': 0.3 }
  }
  if (/\bincline\b/.test(n) && /\b(bench|press|fly|flye)\b/.test(n)) {
    return { 'upper-chest': 1, 'mid-chest': 0.6, 'lower-chest': 0.3 }
  }
  if (/\bguillotine\b/.test(n) || /reverse[- ]grip bench/.test(n) || /\blandmine press\b/.test(n)) {
    return { 'upper-chest': 1, 'mid-chest': 0.6, 'lower-chest': 0.3 }
  }
  return { 'upper-chest': 1, 'mid-chest': 1, 'lower-chest': 1 }
}

function applyChestLoad(out, token, w, ex) {
  const t = String(token || '').toLowerCase().trim()
  if (t === 'upper chest' || t === 'upper-chest') {
    out['upper-chest'] = Math.max(out['upper-chest'] || 0, w)
    return
  }
  if (CHEST_HEADS.includes(t)) {
    out[t] = Math.max(out[t] || 0, w)
    return
  }
  const portion = chestPortion(ex)
  for (const head of CHEST_HEADS) {
    const mult = portion[head] || 0
    if (mult > 0) out[head] = Math.max(out[head] || 0, w * mult)
  }
}

// The catalogue calls every shoulder "deltoids". The head comes from the name:
// a press loads the front and the side, a lateral raise only the side, a rear
// fly only the back. A bare "deltoids" on a chest or back exercise is the front
// head — that is the one a bench press actually uses.
function deltHeads(ex) {
  const n = String(ex?.n || ex?.name || '').toLowerCase()
  const shoulder = ex?.bp === 'shoulders' || /\b(shoulder|delt|military|overhead|arnold)\b/.test(n)
  if (/(rear|reverse fly|face pull|posterior|y-raise|external rotation|internal rotation)/.test(n)
      && (shoulder || /(delt|fly|raise|rotation)/.test(n))) return ['rear-deltoid']
  if (/lateral to front|front to lateral/.test(n)) return ['side-deltoid', 'front-deltoid']
  if (/front raise|forward raise|front shoulder raise/.test(n)) return ['front-deltoid']
  if (/lateral raise|side raise/.test(n)) return ['side-deltoid']
  if (/upright row/.test(n)) return ['side-deltoid']
  if (shoulder && /\b(press|military|arnold|jerk|push press)\b/.test(n)) return ['front-deltoid', 'side-deltoid']
  if (shoulder) return ['front-deltoid', 'side-deltoid']
  return ['front-deltoid']
}

function slugsOf(name, ex) {
  const token = String(name || '').toLowerCase().trim()
  if (MUSCLES.includes(token)) return legacySlugs(token, ex)
  if (GENERIC_DELT.has(token)) return deltHeads(ex)
  if (GENERIC_CHEST.has(token)) {
    const portion = chestPortion(ex)
    return CHEST_HEADS.filter(head => (portion[head] || 0) > 0)
  }
  if (token === 'upper chest') return ['upper-chest']
  const slug = ALIAS[token]
  return slug ? legacySlugs(slug, ex) : []
}

const arrayOf = value => Array.isArray(value) ? value : value == null || value === '' ? [] : [value]

function firstPresent(object, keys) {
  if (!object || typeof object !== 'object') return null
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(object, key)) return object[key]
  }
  return null
}

// Completed history entries may retain a nested snapshot after their custom exercise is
// deleted from the profile catalogue. Prefer that snapshot when the outer entry has no muscle
// metadata of its own, while keeping direct/legacy entry fields authoritative when present.
function metadataOf(ex) {
  if (!ex || typeof ex !== 'object') return ex
  const DIRECT_KEYS = [
    'muscleGroups', 'muscles', 'targetMuscles', 'muscleWeights',
    'primaries', 'primaryMuscles', 'primary', 'secondaries', 'secondaryMuscles', 'secondary',
  ]
  const hasDirect = DIRECT_KEYS.some(key => Object.prototype.hasOwnProperty.call(ex, key))
    || [ex.tg, ex.mg, ...arrayOf(ex.sm)].some(value => value != null && value !== '')
  return !hasDirect && ex.muscleSnapshot && typeof ex.muscleSnapshot === 'object' && !Array.isArray(ex.muscleSnapshot)
    ? ex.muscleSnapshot
    : ex
}

function explicitPartsOf(ex) {
  if (!ex || typeof ex !== 'object') return null
  const primary = firstPresent(ex, ['primaries', 'primaryMuscles', 'primary'])
  const secondary = firstPresent(ex, ['secondaries', 'secondaryMuscles', 'secondary'])
  if (primary !== null || secondary !== null) return {
    primary: arrayOf(primary), secondary: arrayOf(secondary)
  }
  return null
}

function explicitGroupsOf(ex) {
  if (!ex || typeof ex !== 'object') return null
  if (Object.prototype.hasOwnProperty.call(ex, 'muscleGroups')) {
    const groups = arrayOf(ex.muscleGroups)
    return groups.length ? groups : null
  }
  if (Object.prototype.hasOwnProperty.call(ex, 'muscles')) {
    const groups = arrayOf(ex.muscles)
    return groups.length ? groups : null
  }
  if (Object.prototype.hasOwnProperty.call(ex, 'targetMuscles')) {
    const groups = arrayOf(ex.targetMuscles)
    return groups.length ? groups : null
  }
  return null
}

/** True only when the catalogue explicitly supplied muscle groups, not a body-part fallback. */
export function hasExplicitMuscleMetadata(entry) {
  const ex = metadataOf(entry)
  if (!ex || typeof ex !== 'object') return false
  const parts = explicitPartsOf(ex)
  if (parts && [...parts.primary, ...parts.secondary].some(value => canonicalMuscle(value))) return true
  const groups = explicitGroupsOf(ex)
  if (groups && groups.some(value => canonicalMuscle(value))) return true
  return [ex.tg, ex.mg, ...arrayOf(smOf(ex))].some(value => canonicalMuscle(value))
}

function canonicalMuscle(value) {
  const name = String(value || '').toLowerCase().trim()
  if (MUSCLES.includes(name)) return name
  if (GENERIC_CHEST.has(name) || name === 'upper chest') return 'mid-chest'
  return ALIAS[name] || null
}

function canonicalUnique(values, ex) {
  const out = []
  for (const value of values || []) {
    for (const slug of slugsOf(value, ex)) {
      if (!out.includes(slug)) out.push(slug)
    }
  }
  return out
}

/** Canonical unique muscle groups, accepting new primary/secondary arrays and legacy fields. */
export function muscleGroupsOf(entry) {
  const ex = metadataOf(entry)
  const parts = explicitPartsOf(ex)
  const explicit = explicitGroupsOf(ex)
  const useParts = parts && [...parts.primary, ...parts.secondary].some(value => canonicalMuscle(value))
  const source = useParts
    ? [...parts.primary, ...parts.secondary]
    : explicit || [ex?.tg, ex?.mg, ...arrayOf(smOf(ex))]
  const out = canonicalUnique(source, ex)
  if (!out.length && !useParts) {
    canonicalUnique(Object.keys(BY_BODYPART[ex?.bp] || {}), ex).forEach(slug => out.push(slug))
  }
  return out
}

export const normalizeMuscleGroups = muscleGroupsOf

/** True when any requested group matches; an empty request is an intentionally unfiltered query. */
export function matchesMuscleGroups(ex, requested) {
  const wanted = arrayOf(requested).map(canonicalMuscle).filter(Boolean)
  if (!wanted.length) return true
  const groups = new Set(muscleGroupsOf(ex))
  return wanted.some(group => groups.has(group))
}

/** Muscles one exercise trains: { slug: 0…1 }. Duplicate metadata never adds load twice. */
export function musclesOf(ex) {
  if (!ex) return {}
  const sourceEx = metadataOf(ex)
  if (sourceEx !== ex) return musclesOf(sourceEx)
  if (ex.muscleWeights && typeof ex.muscleWeights === 'object' && !Array.isArray(ex.muscleWeights)) {
    const snapshot = {}
    const weights = { ...ex.muscleWeights }
    if (weights.deltoids != null && weights['front-deltoid'] == null) weights['front-deltoid'] = weights.deltoids
    if (weights.chest != null && weights['upper-chest'] == null) {
      const legacy = Number(weights.chest)
      if (Number.isFinite(legacy) && legacy > 0) {
        for (const head of CHEST_HEADS) weights[head] = legacy
      }
    }
    if (isLegacy(ex) && weights['upper-back'] != null && weights.lats == null) {
      weights.lats = weights['upper-back']
    }
    // Older snapshots stored the shin on its own. That load belongs to the calves now.
    if (weights.tibialis != null) {
      const shin = Number(weights.tibialis)
      if (Number.isFinite(shin) && shin > 0) weights.calves = Math.max(Number(weights.calves) || 0, shin)
    }
    MUSCLES.forEach(slug => {
      const weight = Number(weights[slug])
      if (Number.isFinite(weight) && weight > 0) snapshot[slug] = weight
    })
    if (Object.keys(snapshot).length) return snapshot
  }
  const out = {}
  const add = (name, w) => {
    const token = String(name || '').toLowerCase().trim()
    if (GENERIC_CHEST.has(token) || token === 'upper chest') {
      applyChestLoad(out, token, w, ex)
      return
    }
    for (const slug of slugsOf(name, ex)) out[slug] = Math.max(out[slug] || 0, w)
  }
  const parts = explicitPartsOf(ex)
  const explicit = explicitGroupsOf(ex)
  const useParts = parts && [...parts.primary, ...parts.secondary].some(value => canonicalMuscle(value))
  if (useParts) {
    parts.primary.forEach(m => add(m, 1))
    parts.secondary.forEach(m => add(m, SECONDARY))
  } else if (explicit) explicit.forEach(m => add(m, 1))
  else {
    add(ex.tg, 1)
    add(ex.mg, SECONDARY)
    arrayOf(smOf(ex)).forEach(m => add(m, SECONDARY))
  }
  // Nothing recognised (custom exercises, or a target we don't draw) — use the body part.
  if (!Object.keys(out).length) Object.assign(out, BY_BODYPART[ex.bp] || {})
  if (ex.bp === 'cardio') {
    const legs = locomotionLegs(ex)
    if (legs) for (const [slug, weight] of Object.entries(legs)) out[slug] = Math.max(out[slug] || 0, weight)
  }
  if (isOverheadPress(ex) && !CHEST_HEADS.some(head => (out[head] || 0) > 0)) {
    out['upper-chest'] = Math.max(out['upper-chest'] || 0, SECONDARY)
  }
  return out
}

/** Snapshot display and weighted muscle metadata into a completed history entry. */
export function exerciseMuscleSnapshot(ex) {
  if (!ex || typeof ex !== 'object') return {}
  const out = {}
  if (ex.n != null) out.n = ex.n
  if (ex.bp != null) out.bp = ex.bp
  const weights = musclesOf(ex)
  if (Object.keys(weights).length) out.muscleWeights = { ...weights }
  const parts = explicitPartsOf(ex)
  if (parts) {
    const primaries = canonicalUnique(parts.primary, ex)
    const secondaries = canonicalUnique(parts.secondary, ex).filter(slug => !primaries.includes(slug))
    if (primaries.length) out.primaries = primaries
    if (secondaries.length) out.secondaries = secondaries
  }
  if (hasExplicitMuscleMetadata(ex)) out.muscleGroups = [...muscleGroupsOf(ex)]
  if (Object.keys(out).length) out.mv = MUSCLE_MODEL
  return out
}

/**
 * Training load per muscle, in "effective sets".
 * `items` is [{ id, sets }] — sets being a count, so a 4×8 bench press weighs four
 * times a single set. Volume in kg is deliberately not used: 100 kg of leg press
 * against 12 kg of lateral raise says nothing about which muscle worked harder.
 */
export function loadOf(items) {
  const load = {}
  items.forEach(item => {
    const { id, sets } = item || {}
    if (!sets) return
    const historical = item.ex || item.exercise
    const source = historical?.muscleWeights ? historical : (EXIDX[id] || historical || item)
    const m = musclesOf(source)
    for (const slug in m) load[slug] = (load[slug] || 0) + m[slug] * sets
  })
  return load
}

/**
 * Load for finished workouts (only sets actually ticked off count). `pick` narrows that
 * further — the map can then answer "where did the *hard* sets go", which is a different
 * question from where the sets went: a muscle can lead on volume and still never be trained
 * near failure.
 */
export const loadOfWorkouts = (workouts, pick) =>
  loadOf((workouts || []).flatMap(w =>
    (w.entries || []).map(e => ({ id: e.id, ex: e.exercise || e, sets: (e.sets || []).filter(s => s.done && !isWarmupRow(s) && (!pick || pick(s))).length }))))

/**
 * Workouts in one existing Muscle balance range, with time injected for deterministic tests.
 *
 * The 7-day range is "this week", not "the last seven days", so it moves with the profile's
 * first weekday — the caller passes it since this takes workouts rather than the whole state.
 */
export function muscleBalanceWindow(workouts, win, now = Date.now(), today = todayISO(), ws = MONDAY) {
  return (workouts || []).filter(workout => win === 0
    ? true
    : win === 7
      ? weekKey(workout.d, ws) === weekKey(today, ws)
      : (workout.start || new Date(workout.d).getTime()) > now - win * 86400000)
}

/** Load a routine *would* produce, from its planned set counts. */
export const loadOfRoutine = routine =>
  loadOf((routine?.ex || []).map(c => ({ id: c.id, ex: c, sets: c.sets || 1 })))

/** Muscles the routines on this calendar week's schedule would train. A routine on two days counts twice. */
export function loadOfWeekPlan(S, iso = todayISO()) {
  const map = scheduleFor(S, iso)
  const load = {}
  const routines = S?.routines || []
  for (const ids of Object.values(map)) {
    for (const id of [].concat(ids || [])) {
      const part = loadOfRoutine(routines.find(r => r.id === id))
      for (const slug in part) load[slug] = (load[slug] || 0) + part[slug]
    }
  }
  return load
}

/** Load for a workout still in progress — the sets ticked so far. */
export const loadOfActive = active =>
  loadOf((active?.entries || []).map(e => ({ id: e.id, ex: e.exercise || e, sets: (e.sets || []).filter(s => s.done && !isWarmupRow(s)).length })))

/**
 * Shade buckets 0–4 per muscle.
 *
 * With no `thresholds`, levels remain relative to the hardest-worked muscle in the same
 * window. This is the original balance-map behavior. When `thresholds` is supplied, levels
 * use an absolute scale instead: it is an ordered array of `{ at, level, exclusive? }` rules,
 * and the last matching rule wins. An exclusive rule matches values strictly greater than
 * `at`; otherwise the boundary is inclusive. Values below the first matching rule are l0.
 * Absolute rules let recovery views keep fixed semantic bands instead of renormalizing to the
 * strongest muscle on screen.
 */
export function levelsOf(load, thresholds) {
  if (thresholds) {
    const lv = {}
    MUSCLES.forEach(m => {
      const value = Number(load[m] || 0)
      let level = 0
      for (const rule of thresholds) {
        const matches = rule.exclusive ? value > rule.at : value >= rule.at
        if (matches) level = Math.max(0, Math.min(4, rule.level))
      }
      lv[m] = level
    })
    return lv
  }

  const max = Math.max(0, ...MUSCLES.map(m => load[m] || 0))
  const lv = {}
  MUSCLES.forEach(m => {
    const v = load[m] || 0
    lv[m] = !v ? 0 : max <= 0 ? 0 : Math.max(1, Math.min(4, Math.ceil(v / max * 4)))
  })
  return lv
}

/** Muscles sorted hardest-worked first; untrained ones last, in body order. */
export function rankOf(load) {
  const worked = MUSCLES.filter(m => (load[m] || 0) > 0)
    .sort((a, b) => load[b] - load[a] || MUSCLES.indexOf(a) - MUSCLES.indexOf(b))
  const missed = MUSCLES.filter(m => !(load[m] > 0))
  return { worked, missed }
}
