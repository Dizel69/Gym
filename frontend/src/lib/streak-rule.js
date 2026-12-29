// How forgiving the week streak is. The count itself is streak-excuse.js.
//
//   off       no freezes: a week gone by without a workout starts the streak over
//   gentle    one freeze, earned every 4th trained week, so two missed weeks in a row end it
//   generous  up to two freezes, one every 4th trained week
//
// Stored as S.streakRule = { rule, since, history }:
//   rule     the rule in force now
//   since    the first day of the week it applies to (a week key), or null for every week
//   history  the earlier { rule, since }, oldest first
// A profile with no field counts every week as generous, the way it did before a choice
// existed. A new choice counts from the week it is saved. Weeks already counted stay under
// the rule that was in force then, and a smaller bank is only trimmed, not rebuilt.
import { weekKey, todayISO, weekStartOf } from './format.js'

export const FREEZE_EVERY = 4
export const STREAK_RULES = {
  off: { every: 4, max: 0 },
  gentle: { every: 4, max: 1 },
  generous: { every: 4, max: 2 },
}
export const RULE_IDS = ['off', 'gentle', 'generous']
export const LEGACY_RULE = 'generous'
export const HISTORY_MAX = 24

const isISO = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)
const okRule = r => (RULE_IDS.includes(r) ? r : null)
const entry = e => {
  if (!e || typeof e !== 'object' || !okRule(e.rule)) return null
  return { rule: e.rule, since: isISO(e.since) ? e.since : null }
}

/** S.streakRule cleaned, or null when the profile never picked one (it counts as generous). */
export function streakRuleOf(S) {
  const cur = entry(S?.streakRule)
  if (!cur) return null
  const hist = (Array.isArray(S.streakRule.history) ? S.streakRule.history : []).map(entry).filter(Boolean)
    .filter(h => cur.since === null ? false : (h.since === null || h.since < cur.since))
    .sort((a, b) => (a.since ?? '').localeCompare(b.since ?? ''))
  const byStart = new Map()
  for (const h of hist) byStart.set(h.since ?? '', h)
  return { ...cur, history: [...byStart.values()].slice(-HISTORY_MAX) }
}

/** Every rule with the week it starts, oldest first. `since` null means every week. */
export function ruleTimeline(S) {
  const r = streakRuleOf(S)
  if (!r) return [{ rule: LEGACY_RULE, since: null }]
  const list = [...r.history, { rule: r.rule, since: r.since }]
  return list[0].since === null ? list : [{ rule: LEGACY_RULE, since: null }, ...list]
}

/** The rule that judges the week `wk` (a week key). */
export function ruleAt(timeline, wk) {
  let rule = LEGACY_RULE
  for (const e of timeline) if (e.since === null || e.since <= wk) rule = e.rule
  return rule
}

/** The rule in force now. */
export const currentRule = S => streakRuleOf(S)?.rule || LEGACY_RULE

/**
 * Puts `rule` in force from this week on. The rule before stays in the history, so weeks
 * already counted are not rewritten. Picked again in the week it started, it replaces it.
 * Returns whether anything changed.
 */
export function setStreakRule(S, rule, today = todayISO()) {
  if (!okRule(rule) || !S) return false
  const cur = streakRuleOf(S)
  const since = weekKey(today, weekStartOf(S))
  if (cur && cur.rule === rule) return false
  const before = cur ? { rule: cur.rule, since: cur.since } : { rule: LEGACY_RULE, since: null }
  const history = !cur || before.since === null || before.since < since ? [...(cur ? cur.history : []), before] : (cur ? cur.history : [])
  S.streakRule = { rule, since, history: history.slice(-HISTORY_MAX) }
  return true
}
