// Sick and travel weeks: a missed week with a sick, travel or injured day note keeps the
// streak going and adds nothing to the count. There is no yearly cap: the owner asked for
// the note to keep working for as long as the week was out of their hands. A rest-day note
// does not excuse the week. S.streakExcuse === false turns the whole thing off; a missing
// key means on. An excused week spends no freeze.
//
// A plain missed week spends a freeze when the rule in force that week has one in the bank
// (streak-rule.js). No field means generous, up to two. This week, still empty, stays open.
import { t } from './i18n-core.js'
import { todayISO, isoOf, weekKey, weekStartOf } from './format.js'
import { FREEZE_EVERY, STREAK_RULES, ruleTimeline, ruleAt, LEGACY_RULE } from './streak-rule.js'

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

const plusWeek = iso => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + 7)
  return isoOf(d)
}

/**
 * The streak as of `today`. A trained week adds one. Every 4th trained week of the run earns
 * a freeze, up to what the rule that week keeps. A missed week spends one, or ends the run
 * when the bank is empty. An excused week carries the run, spends nothing and adds nothing.
 * This week, still empty, is open. `best` is the longest run in the walked weeks.
 */
export function streakState(S, today = todayISO()) {
  const ws = weekStartOf(S)
  const cur = weekKey(today, ws)
  const trained = trainedWeeks(S, ws)
  const excused = excusedWeeks(S)
  const timeline = ruleTimeline(S).map(e => ({ rule: e.rule, since: e.since === null ? null : weekKey(e.since, ws) }))
  const nowRule = ruleAt(timeline, cur)
  const empty = { current: 0, best: 0, freezes: 0, frozen: [], rule: nowRule, max: STREAK_RULES[nowRule].max }
  if (!trained.size) return empty
  let wk = [...trained].sort()[0]
  let run = 0, best = 0, freezes = 0, earned = 0
  const frozen = []
  for (let i = 0; i < 1500 && wk <= cur; i++, wk = plusWeek(wk)) {
    const rule = ruleAt(timeline, wk)
    const cap = (STREAK_RULES[rule] || STREAK_RULES[LEGACY_RULE]).max
    if (freezes > cap) freezes = cap
    if (trained.has(wk)) {
      run++
      earned++
      if (earned % FREEZE_EVERY === 0 && freezes < cap) freezes++
    } else if (wk !== cur) {
      if (run > 0 && excused.has(wk)) {
        // Out of your hands: carried, nothing spent, nothing added.
      } else if (freezes > 0) {
        freezes--
        frozen.push(wk)
      } else {
        run = 0
        earned = 0
        freezes = 0
        frozen.length = 0
      }
    }
    if (run > best) best = run
  }
  return { current: run, best, freezes, frozen, rule: nowRule, max: STREAK_RULES[nowRule].max }
}

/** Weeks in a row with a workout, freezes and excused weeks included. */
export function streakWeeks(S, today = todayISO()) {
  return streakState(S, today).current
}

/** Why an excused week stayed in the streak. */
export function excuseReason(tag) {
  if (tag === 'sick') return t('You were sick, so this week is excused. The streak kept going.')
  if (tag === 'injured') return t('You were injured, so this week is excused. The streak kept going.')
  return t('You were travelling, so this week is excused. The streak kept going.')
}
