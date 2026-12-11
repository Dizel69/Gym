// Medals are read back from the log, same as the monthly goals. Nothing is stored.
// Gold is the latest month that closed that goal, a tie included. Until a month
// closes it, the medal is bronze and shows the best month so far. The shelf keeps
// a medal for every month that cleared every goal it was given. The case is shown
// once any medal exists.
import { goalsForMonth, monthTotals } from './month-goals.js'
import { monthKey, shiftMonth } from './year-review.js'

const ORDER = ['workouts', 'volume', 'records']

function span(workouts, now) {
  let first = ''
  for (const w of workouts) {
    if (typeof w?.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.d)) {
      const ym = w.d.slice(0, 7)
      if (!first || ym < first) first = ym
    }
  }
  if (!first) return []
  const last = monthKey(now)
  const out = []
  let cursor = first
  while (cursor <= last && out.length < 240) {
    out.push(cursor)
    cursor = shiftMonth(cursor, 1)
  }
  return out
}

export function medalCase(S, now = new Date()) {
  const workouts = S?.workouts || []
  const best = { workouts: null, volume: null, records: null }
  const gold = { workouts: null, volume: null, records: null }
  const shelf = []
  for (const ym of span(workouts, now)) {
    const totals = monthTotals(workouts, ym, S)
    if (totals) {
      for (const id of ORDER) {
        if (!(totals[id] > 0)) continue
        const prev = best[id]
        if (!prev || totals[id] > prev.value) best[id] = { id, ym, value: totals[id], tier: 1 }
      }
    }
    const report = goalsForMonth(S, ym)
    if (!report) continue
    let every = report.goals.length > 0
    for (const goal of report.goals) {
      if (goal.value >= goal.target) gold[goal.id] = { id: goal.id, ym, value: goal.value, tier: 3 }
      else every = false
    }
    if (every) shelf.push({ ym, month: Number(ym.slice(5, 7)) })
  }
  const champions = ORDER.map(id => gold[id] || best[id])
  if (!shelf.length && champions.every(medal => !medal)) return null
  return { champions, shelf: shelf.reverse() }
}
