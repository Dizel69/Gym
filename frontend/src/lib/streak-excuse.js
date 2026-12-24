// Sick and travel weeks: a missed week with a sick, travel or injured day note keeps the
// streak going and adds nothing to the count. There is no yearly cap: the owner asked for
// the note to keep working for as long as the week was out of their hands. A rest-day note
// does not excuse the week. S.streakExcuse === false turns the whole thing off; a missing
// key means on.
//
// Freezes are not in this fork yet. When they are, an excused week must still spend none.
import { t } from './i18n-core.js'
import { todayISO, isoOf, weekKey, weekStartOf } from './format.js'

export const EXCUSE_TAGS = ['sick', 'travel', 'injured']

export const excuseOn = S => S?.streakExcuse !== false

/** Week key → tag, for missed weeks a note can carry. A week that was trained is left out by the caller. */
export function excusedWeeks(S) {
  const map = new Map()
  if (!excuseOn(S)) return map
  const notes = S?.dayNotes
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) return map
  const ws = weekStartOf(S)
  for (const [iso, n] of Object.entries(notes)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !n || typeof n !== 'object' || !EXCUSE_TAGS.includes(n.tag)) continue
    const k = weekKey(iso, ws)
    if (!map.has(k)) map.set(k, n.tag)
  }
  return map
}

const trainedWeeks = (S, ws) => new Set((S?.workouts || []).map(w => w?.d && weekKey(w.d, ws)).filter(Boolean))

/** The tag that excuses this day's week, or null when the week was trained, unmarked, or the switch is off. */
export function excusedTagFor(S, iso) {
  if (!iso) return null
  const ws = weekStartOf(S)
  const wk = weekKey(iso, ws)
  if (trainedWeeks(S, ws).has(wk)) return null
  return excusedWeeks(S).get(wk) || null
}

/** Weeks in a row with a workout. An excused missed week carries the run and adds nothing. This week, still empty, does not break it. */
export function streakWeeks(S, today = todayISO()) {
  if (!S?.workouts?.length) return 0
  const ws = weekStartOf(S)
  const trained = trainedWeeks(S, ws)
  const excused = excusedWeeks(S)
  let streak = 0
  const cur = new Date(today + 'T12:00:00')
  for (let i = 0; i < 520; i++) {
    const wk = weekKey(isoOf(cur), ws)
    if (trained.has(wk)) streak++
    else if (!excused.has(wk) && i > 0) break
    cur.setDate(cur.getDate() - 7)
  }
  return streak
}

/** Why an excused week stayed in the streak. */
export function excuseReason(tag) {
  if (tag === 'sick') return t('You were sick, so this week is excused. The streak kept going.')
  if (tag === 'injured') return t('You were injured, so this week is excused. The streak kept going.')
  return t('You were travelling, so this week is excused. The streak kept going.')
}
