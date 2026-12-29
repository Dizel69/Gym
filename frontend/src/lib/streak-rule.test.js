import { describe, expect, it } from 'vitest'
import { currentRule, ruleAt, ruleTimeline, setStreakRule, streakRuleOf } from './streak-rule.js'
import { streakState, streakWeeks } from './streak-excuse.js'

const mondays = list => list.map(d => ({ d }))
// Eight Mondays from 7 Sep 2026, then two missed weeks (2 and 9 Nov), then 16 Nov.
const eight = ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26']

describe('streak freezes', () => {
  it('counts an old profile as generous until a rule is saved', () => {
    expect(currentRule({})).toBe('generous')
    expect(ruleTimeline({})).toEqual([{ rule: 'generous', since: null }])
    const S = { weekStart: 1, workouts: mondays([...eight, '2026-11-16']) }
    // Eight trained weeks bank two freezes, so the two missed weeks are covered.
    expect(streakWeeks(S, '2026-11-16')).toBe(9)
    expect(streakState(S, '2026-11-16').freezes).toBe(0)
    expect(streakState(S, '2026-11-16').frozen).toEqual(['2026-11-02', '2026-11-09'])
  })

  it('gentle covers one missed week and the next one ends the run', () => {
    const S = { weekStart: 1, workouts: mondays([...eight, '2026-11-16']) }
    setStreakRule(S, 'gentle', '2026-09-07')
    expect(streakWeeks(S, '2026-11-16')).toBe(1)
  })

  it('no freezes lets the first missed week end the run', () => {
    const S = { weekStart: 1, workouts: mondays([...eight, '2026-11-16']) }
    setStreakRule(S, 'off', '2026-09-01')
    expect(S.streakRule.since).toBe('2026-08-31')
    expect(streakWeeks(S, '2026-11-16')).toBe(1)
  })

  it('a new rule counts from the week it is saved, and earlier weeks stay as they were', () => {
    const S = { weekStart: 1, workouts: mondays([...eight, '2026-11-16', '2026-11-30']) }
    setStreakRule(S, 'off', '2026-11-18')
    expect(streakRuleOf(S).rule).toBe('off')
    expect(streakRuleOf(S).since).toBe('2026-11-16')
    expect(ruleAt(ruleTimeline(S), '2026-11-09')).toBe('generous')
    expect(ruleAt(ruleTimeline(S), '2026-11-16')).toBe('off')
    // The two misses were already covered under generous. The miss of 23 Nov is under off.
    expect(streakWeeks(S, '2026-11-30')).toBe(1)
    expect(setStreakRule(S, 'off', '2026-11-18')).toBe(false)
  })

  it('an excused week spends no freeze', () => {
    const S = {
      weekStart: 1,
      workouts: mondays(['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-12']),
      dayNotes: { '2026-10-07': { tag: 'sick' } },
    }
    setStreakRule(S, 'gentle', '2026-09-07')
    const st = streakState(S, '2026-10-12')
    expect(st.current).toBe(5)
    expect(st.freezes).toBe(1)
    expect(st.frozen).toEqual([])
  })
})
