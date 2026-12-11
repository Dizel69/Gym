// A treadmill walk used to count as a full hard set, because a cardio row had no rating.
// The set now stores an RPE, and the fatigue model reads it: an easy one loads less, a hard
// one the same as an unrated row. Speed does not discount a walk on its own.
import { describe, expect, it } from 'vitest'
import { fatigueOf, cardioEffortScale } from './recovery.js'
import { EXDB } from './exercises.js'
import { musclesOf } from './muscles.js'

const HOUR = 3600000
const NOW = Date.UTC(2026, 9, 25, 12)
const WALK = EXDB.find(ex => ex.bp === 'cardio' && Object.keys(musclesOf(ex)).length > 0)
if (!WALK) throw new Error('recovery tests need a cardio exercise that loads a muscle')

const walk = extra => [{
  id: 'w1', d: '2026-10-25', start: NOW - 2 * HOUR,
  entries: [{ id: WALK.id, target: { mode: 'cardio', min: 30, speed: 5 }, sets: [{ min: 30, speed: 5, incline: 8, done: true, ...extra }] }],
}]
const slug = Object.entries(fatigueOf(walk({}), NOW)).sort((a, b) => b[1] - a[1])[0][0]

describe('a rated cardio row in the fatigue model', () => {
  it('an easy walk loads less than an unrated one, a hard one the same', () => {
    const unrated = fatigueOf(walk({}), NOW)[slug]
    expect(unrated).toBeGreaterThan(0)
    expect(fatigueOf(walk({ rpe: 6 }), NOW)[slug]).toBeLessThan(unrated)
    expect(fatigueOf(walk({ rpe: 9 }), NOW)[slug]).toBeCloseTo(unrated, 12)
    expect(cardioEffortScale({ rpe: 6 })).toBeCloseTo(1 - 0.7 / 3, 12)
    expect(cardioEffortScale({})).toBe(1)
    expect(cardioEffortScale({ rpe: 9 })).toBe(1)
  })

  it('an unrated walk keeps its weight when the pace changes', () => {
    const run = walk({})
    run[0].entries[0].sets[0].speed = 10
    expect(fatigueOf(walk({}), NOW)[slug]).toBeCloseTo(fatigueOf(run, NOW)[slug], 12)
  })
})
