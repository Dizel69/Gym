import { describe, expect, it } from 'vitest'
import { INCLINE_MAX, clampIncline, inclineFits, hasIncline, inclineFrom } from './incline.js'
import { EXDB } from './exercises.js'
import { setLabel, exLine, buildSets, insertWarmupRow } from './history.js'
import { buildPlanBundle, parsePlan } from './plan-share.js'

const named = re => EXDB.find(e => re.test(e.n))
const TREAD = named(/treadmill/i)
const BIKE = named(/stationary bike/i)
const ROPE = named(/jump rope/i)

const lastOf = sets => ({
  exWeights: {},
  workouts: [{ id: 'w1', d: '2026-10-01', start: 0, end: 1, entries: [{ id: TREAD.id, target: { sets: 1, min: 20, speed: 8 }, sets }] }],
})

describe('clampIncline', () => {
  it('keeps a grade on the half percent between 0 and 40, and leaves a blank empty', () => {
    expect(clampIncline(5)).toBe(5)
    expect(clampIncline(7.3)).toBe(7.5)
    expect(clampIncline(7.2)).toBe(7)
    expect(clampIncline('12.5')).toBe(12.5)
    expect(clampIncline(55)).toBe(INCLINE_MAX)
    expect(clampIncline(-3)).toBe(0)
    expect(clampIncline(0)).toBe(0)
    expect(clampIncline(null)).toBe(null)
    expect(clampIncline('')).toBe(null)
    expect(clampIncline('steep')).toBe(null)
  })
})

describe('inclineFits', () => {
  it('offers a grade on a treadmill and a run, not on a bike or a rope', () => {
    expect(TREAD && inclineFits(TREAD)).toBe(true)
    expect(named(/^run\b/i) && inclineFits(named(/^run\b/i))).toBe(true)
    expect(BIKE && inclineFits(BIKE)).toBe(false)
    expect(ROPE && inclineFits(ROPE)).toBe(false)
    expect(inclineFits(null)).toBe(false)
  })
  it('offers it on your own cardio exercise unless the name says there is no grade', () => {
    expect(inclineFits({ id: 'c1', n: 'Дорожка', custom: true })).toBe(true)
    expect(inclineFits({ id: 'c2', n: 'Spin bike', custom: true })).toBe(false)
  })
})

describe('the grade on a set and in the routine', () => {
  it('reads in the set line and the routine line, and a flat set reads as before', () => {
    expect(setLabel(TREAD.id, { min: 30, speed: 5.5, incline: 12, done: true })).toBe('30 min @ 5.5 km/h · 12% incline')
    expect(setLabel(TREAD.id, { min: 30, speed: 5.5 })).toBe('30 min @ 5.5 km/h')
    expect(exLine({ id: TREAD.id, sets: 1, min: 30, speed: 5, incline: 12 }, 'kg')).toBe('1 × 30 min @ 5 km/h · 12% incline')
    expect(exLine({ id: TREAD.id, sets: 1, min: 30, speed: 5 }, 'kg')).toBe('1 × 30 min @ 5 km/h')
    expect(hasIncline({ incline: 3 })).toBe(true)
    expect(hasIncline({ incline: 0 })).toBe(false)
    expect(inclineFrom({ incline: 6 })).toEqual({ incline: 6 })
    expect(inclineFrom({})).toEqual({})
  })

  it('opens at the routine grade when last time was flat, and last time wins when it had one', () => {
    const cfg = { id: TREAD.id, sets: 1, min: 20, speed: 8, incline: 6 }
    const empty = { exWeights: {}, workouts: [] }
    expect(buildSets(empty, cfg)).toEqual([{ min: 20, speed: 8, incline: 6, done: false }])
    expect(buildSets(lastOf([{ min: 25, speed: 5, done: true }]), cfg)).toEqual([{ min: 25, speed: 5, incline: 6, done: false }])
    expect(buildSets(lastOf([{ min: 25, speed: 5, incline: 10, done: true }]), cfg)).toEqual([{ min: 25, speed: 5, incline: 10, done: false }])
    expect(buildSets(empty, { id: TREAD.id, sets: 1, min: 20, speed: 8 })).toEqual([{ min: 20, speed: 8, done: false }])
  })

  it('keeps each past set’s own grade, and a warm-up in front of it', () => {
    const cfg = { id: TREAD.id, sets: 2, min: 20, speed: 8 }
    expect(buildSets(lastOf([{ min: 25, speed: 5, incline: 10, done: true }, { min: 10, speed: 6, done: true }]), cfg)).toEqual([
      { min: 25, speed: 5, incline: 10, done: false },
      { min: 10, speed: 6, done: false },
    ])
    const rows = insertWarmupRow([{ min: 20, speed: 5, incline: 8, done: false }], 'cardio', { min: 20, speed: 5 })
    expect(rows[0]).toMatchObject({ min: 20, speed: 5, incline: 8, phase: 'warmup' })
  })

  it('travels in a shared plan and is clamped on the way back in', () => {
    const S = { unit: 'kg', customEx: [], routines: [{ id: 'r1', name: 'Walk', ex: [{ id: TREAD.id, sets: 1, min: 30, speed: 5, incline: 12 }] }] }
    const file = buildPlanBundle(S, 'Walk')
    expect(file.routines[0].ex[0].incline).toBe(12)
    file.routines[0].ex[0].incline = 90
    expect(parsePlan(file, 'kg').routines[0].ex[0].incline).toBe(INCLINE_MAX)
    delete file.routines[0].ex[0].incline
    expect(parsePlan(file, 'kg').routines[0].ex[0]).not.toHaveProperty('incline')
  })
})
