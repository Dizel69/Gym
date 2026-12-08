// Settings → Modules. Whole areas of the app, on or off. A missing key is on, so a profile
// from before this page keeps every surface it had. Off hides the screens and never deletes
// the data. The core (a workout, the plan, history, the library, the basic stats) is not here.
//
// Adapted from upstream. This build has no watch, no Health Connect, no form videos, no
// webhooks and no coach module: those areas are not offered, and a key for one of them is ignored.
// Pure: no imports, so history.js can ask isOn without a cycle.

export const MODULES = [
  { id: 'effort', group: 'training', icon: 'target', tint: 'var(--purple)', title: 'Effort',
    desc: 'Rate each set in RIR or RPE, and see in Stats how hard you really push.' },
  { id: 'plates', group: 'training', icon: 'plate', tint: 'var(--orange)', title: 'Plates',
    desc: 'The plates to load under every barbell set.' },
  { id: 'strength', group: 'training', icon: 'medal', tint: 'var(--yellow)', title: 'Strength levels',
    desc: 'Beginner to Elite for your main lifts, measured against your body weight.' },
  { id: 'checkin', group: 'training', icon: 'qr', tint: 'var(--blue)', title: 'Gym check-in',
    desc: 'Your membership codes on Home.' },
  { id: 'body', group: 'body', icon: 'scale', tint: 'var(--teal)', title: 'Body',
    desc: 'Weigh-ins, measurements, progress photos and your weight goal.' },
  { id: 'motivation', group: 'extras', icon: 'flame', tint: 'var(--orange)', title: 'Motivation',
    desc: 'Streaks, monthly goals, medals and your year.' },
  { id: 'seasonal', group: 'extras', icon: 'sparkles', tint: 'var(--pink)', title: 'Seasonal themes',
    desc: 'Little extras for the time of year. All optional.' },
]
export const MODULE_IDS = MODULES.map(m => m.id)
export const MODULE = Object.fromEntries(MODULES.map(m => [m.id, m]))

export const GROUPS = [
  { id: 'training', title: 'Training' },
  { id: 'body', title: 'Body' },
  { id: 'extras', title: 'Extras' },
]

const TRAINING = ['effort', 'plates']
export const PRESETS = [
  { id: 'training', title: 'Just training', desc: 'Log, plan, progress. Nothing else on the screen.', on: TRAINING },
  { id: 'body', title: 'Training and body', desc: 'Plus weigh-ins, measurements, photos and strength levels.', on: [...TRAINING, 'strength', 'body'] },
  { id: 'all', title: 'Everything', desc: 'Streaks, themes, the lot.', on: MODULE_IDS },
]
export const PRESET = Object.fromEntries(PRESETS.map(p => [p.id, p]))

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)

/** Whether module `id` is on. Unknown ids are on. Check-in keeps its older switch until Modules decides. */
export function isOn(S, id) {
  if (!MODULE[id]) return true
  const v = isMap(S?.modules) ? S.modules[id] : undefined
  if (typeof v === 'boolean') return v
  if (id === 'checkin') return S?.checkIn !== false
  return true
}

export function moduleStates(S) {
  return Object.fromEntries(MODULE_IDS.map(id => [id, isOn(S, id)]))
}

export function presetModules(presetId) {
  const p = PRESET[presetId]
  if (!p) return null
  const on = new Set(p.on)
  return Object.fromEntries(MODULE_IDS.map(id => [id, on.has(id)]))
}

export function presetOf(S) {
  const now = moduleStates(S)
  for (const p of PRESETS) {
    const want = presetModules(p.id)
    if (MODULE_IDS.every(id => now[id] === want[id])) return p.id
  }
  return 'custom'
}

export function applyPreset(s, presetId) {
  const m = presetModules(presetId)
  if (!m) return
  s.modules = { ...(isMap(s.modules) ? s.modules : {}), ...m }
  s.checkIn = !!m.checkin
}

export function setModule(s, id, on) {
  if (!MODULE[id]) return
  s.modules = { ...(isMap(s.modules) ? s.modules : {}), [id]: !!on }
  if (id === 'checkin') s.checkIn = !!on
}
