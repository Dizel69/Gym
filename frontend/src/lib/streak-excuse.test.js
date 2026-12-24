import { describe, expect, it } from 'vitest'
import { excusedTagFor, excusedWeeks, streakWeeks } from './streak-excuse.js'
import { streakWeeks as historyStreak } from './history.js'

const mondays = list => list.map(d => ({ d }))
// Weekly workouts on Mondays of Sep/Oct 2026, with the weeks of 5 and 12 Oct missed.
const base = () => ({
  weekStart: 1,
  workouts: mondays(['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-19', '2026-10-26']),
})

describe('sick and travel weeks', () => {
  it('without a note, a missed week breaks the streak', () => {
    expect(streakWeeks(base(), '2026-10-28')).toBe(2)
    expect(historyStreak(base(), '2026-10-28')).toBe(2)
  })

  it('a sick or travel note on a missed week carries the streak and adds nothing', () => {
    const S = { ...base(), dayNotes: { '2026-10-07': { tag: 'sick', _ts: 1 }, '2026-10-15': { tag: 'travel', text: 'Lisbon', _ts: 2 } } }
    expect(streakWeeks(S, '2026-10-28')).toBe(6)
    expect(excusedTagFor(S, '2026-10-08')).toBe('sick')
    expect(excusedTagFor(S, '2026-10-14')).toBe('travel')
  })

  it('a rest-day note or a cleared note does not excuse', () => {
    const S = { ...base(), dayNotes: { '2026-10-07': { tag: 'rest', _ts: 1 }, '2026-10-14': { _ts: 2 } } }
    expect(streakWeeks(S, '2026-10-28')).toBe(2)
  })

  it('has no yearly cap: a fifth sick week still carries the streak', () => {
    const S = {
      weekStart: 1,
      workouts: mondays(['2026-01-05', '2026-01-19', '2026-02-02', '2026-02-16', '2026-03-02', '2026-03-16']),
      dayNotes: {
        '2026-01-14': { tag: 'sick' },
        '2026-01-28': { tag: 'travel' },
        '2026-02-11': { tag: 'injured' },
        '2026-02-25': { tag: 'sick' },
        '2026-03-11': { tag: 'sick' },
      },
    }
    // Five missed weeks between six trained ones, each covered by a note.
    expect(streakWeeks(S, '2026-03-18')).toBe(6)
  })

  it('the switch off leaves the missed week to break the streak', () => {
    const S = { ...base(), streakExcuse: false, dayNotes: { '2026-10-07': { tag: 'sick' }, '2026-10-14': { tag: 'sick' } } }
    expect(streakWeeks(S, '2026-10-28')).toBe(2)
    expect(excusedWeeks(S).size).toBe(0)
  })

  it('a note on a week that was trained does not mark that week excused', () => {
    const S = { weekStart: 1, workouts: [{ d: '2026-10-19' }], dayNotes: { '2026-10-21': { tag: 'sick' } } }
    expect(excusedTagFor(S, '2026-10-21')).toBeNull()
    expect(streakWeeks(S, '2026-10-21')).toBe(1)
  })
})
