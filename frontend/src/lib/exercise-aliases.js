// Other names for one exercise (a FitNotes title, a name you used to search, the name the gym
// uses). The catalogue entry stays itself: a search for an alias finds it. The name on screen
// changes only when one of those other names is picked under Shown as (S.exShownName).
const MAX_ALIASES = 20
const MAX_LENGTH = 80
let overrides = {}
let shown = {}

// Names a catalogue exercise already had before its Russian title was the one on screen.
const BUILTIN = {
  '0536': ['Выпад передача через с гирей'],
  '10192': ['Маятник с гирей'],
}

const asMap = m => (m && typeof m === 'object' && !Array.isArray(m) ? m : {})

export function normalizeAliases(value) {
  const values = typeof value === 'string' ? value.split(/[,\n]/) : Array.isArray(value) ? value : []
  const seen = new Set()
  return values.filter(v => typeof v === 'string').map(v => v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_LENGTH))
    .filter(v => { const key = v.toLocaleLowerCase(); if (!v || seen.has(key)) return false; seen.add(key); return true })
    .slice(0, MAX_ALIASES)
}

// Register every adopted/restored state, including an empty map when switching profiles.
// The second map is S.exShownName: the other name an exercise is shown by.
export const registerExerciseAliases = (map, shownMap) => {
  overrides = asMap(map)
  shown = asMap(shownMap)
}
export const exerciseAliases = (ex, map = overrides) => normalizeAliases(
  map && Object.hasOwn(map, ex?.id) ? map[ex.id] : (ex?.aliases || BUILTIN[ex?.id]))

/**
 * The other name this exercise is shown by, as it was typed, or null for its own name.
 * The pick counts only while that name is still one of the exercise's other names, so taking
 * the name off the list brings the catalogue title back.
 */
export function shownNameOf(ex, map = shown, aliasMap = overrides) {
  const pick = ex && asMap(map)[ex.id]
  if (typeof pick !== 'string' || !pick.trim()) return null
  const key = pick.trim().toLocaleLowerCase()
  return exerciseAliases(ex, aliasMap).find(a => a.toLocaleLowerCase() === key) || null
}
