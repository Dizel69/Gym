import { describe, expect, it } from 'vitest'
import { recordBaseline, recordKindsOf, entryRecords, savedEntryRecords, repsRecordAt } from './set-records.js'
import { estimate1RM } from './onerm.js'
import { beatsWeight } from './exercises.js'

const BENCH = '0025'
const ASSISTED = '1431'
const set = (w, r, extra = {}) => ({ w, r, done: true, ...extra })
const wo = (id, d, sets, exId = BENCH) => ({ id, d, start: Date.parse(d + 'T10:00:00'), entries: [{ id: exId, sets }] })
const S0 = (workouts, extra = {}) => ({ workouts, bodyweight: [], exWeights: {}, ...extra })

describe('record baseline', () => {
  it('reads the best load, estimate, set volume and every done work set, warm-ups left out', () => {
    const S = S0([wo('a', '2026-10-01', [set(40, 10, { phase: 'warmup' }), set(80, 5), set(70, 8)])])
    const b = recordBaseline(S, BENCH)
    expect(b.any).toBe(true)
    expect(b.weight).toBe(80)
    expect(b.e1rm).toBe(estimate1RM(80, 5))
    expect(b.volume).toBe(560)
    expect(b.points).toEqual([{ w: 80, r: 5 }, { w: 70, r: 8 }])
  })
  it('is empty for an exercise never logged, so the first session sets no trophies', () => {
    const b = recordBaseline(S0([]), BENCH)
    expect(b.any).toBe(false)
    expect(recordKindsOf(set(100, 5), b)).toEqual([])
  })
  it('returns the same object while the history is the same array', () => {
    const S = S0([wo('a', '2026-10-01', [set(80, 5)])])
    expect(recordBaseline(S, BENCH)).toBe(recordBaseline({ ...S }, BENCH))
  })
})

describe('record kinds', () => {
  const S = S0([wo('a', '2026-10-01', [set(80, 5), set(70, 8)])])
  const b = recordBaseline(S, BENCH)
  it('keeps the four kinds apart', () => {
    expect(recordKindsOf(set(82.5, 3), b)).toEqual(['weight'])
    expect(recordKindsOf(set(80, 6), b)).toEqual(['reps', 'e1rm'])
    expect(recordKindsOf(set(70, 9), b)).toEqual(['reps', 'volume'])
    expect(recordKindsOf(set(75, 8), b)).toEqual(['reps', 'e1rm', 'volume'])
    expect(recordKindsOf(set(60, 8), b)).toEqual([])
  })
  it('reads reps at this weight or heavier', () => {
    expect(repsRecordAt(b, 75)).toBe(5)
    expect(repsRecordAt(b, 70)).toBe(8)
    expect(repsRecordAt(b, 85)).toBeNull()
  })
  it('a load never lifted before is a weight record, not a rep record', () => {
    expect(recordKindsOf(set(90, 1), b)).toEqual(['weight'])
  })
  it('agrees with the finish summary about a heavier load', () => {
    expect(beatsWeight(BENCH, 82.5, b.weight)).toBe(true)
    expect(entryRecords({ id: BENCH, sets: [set(82.5, 3)] }, b)[0]).toContain('weight')
    expect(entryRecords({ id: BENCH, sets: [set(80, 6)] }, b)[0]).toEqual(['reps', 'e1rm'])
  })
  it('on an assistance machine less help is the record, and it has no 1RM or volume', () => {
    const A = S0([wo('a', '2026-10-01', [set(30, 6)], ASSISTED)])
    const ab = recordBaseline(A, ASSISTED)
    expect(ab.assisted).toBe(true)
    expect(ab.e1rm).toBe(0)
    expect(recordKindsOf(set(25, 4), ab)).toEqual(['weight'])
    expect(recordKindsOf(set(30, 8), ab)).toEqual(['reps'])
    expect(recordKindsOf(set(35, 5), ab)).toEqual([])
  })
  it('a bodyweight lift has rep records only', () => {
    const P = S0([wo('a', '2026-10-01', [set(0, 10)])])
    const pb = recordBaseline(P, BENCH)
    expect(recordKindsOf(set(0, 11), pb)).toEqual(['reps'])
    expect(recordKindsOf(set(0, 10), pb)).toEqual([])
  })
})

describe('entry records', () => {
  const S = S0([wo('a', '2026-10-01', [set(80, 5)])])
  const b = recordBaseline(S, BENCH)
  it('holds each set against the history and the done sets above it', () => {
    const entry = { id: BENCH, sets: [set(82.5, 5), set(85, 5), set(85, 4), { w: 90, r: 5, done: false }] }
    const rec = entryRecords(entry, b)
    expect(rec[0]).toEqual(['weight', 'e1rm', 'volume'])
    expect(rec[1]).toEqual(['weight', 'e1rm', 'volume'])
    expect(rec[2]).toEqual([])
    expect(rec[3]).toEqual([])
  })
  it('skips warm-ups and counts each side of a per-side row', () => {
    const side = { sides: { L: { w: 80, r: 6, done: true }, R: { w: 80, r: 5, done: true } }, done: true }
    const rec = entryRecords({ id: BENCH, sets: [set(100, 1, { phase: 'warmup' }), side] }, b)
    expect(rec[0]).toEqual([])
    expect(rec[1]).toEqual(['reps', 'e1rm', 'volume'])
  })
  it('marks a saved workout against the workouts before it only', () => {
    const w1 = wo('a', '2026-10-01', [set(80, 5)])
    const w2 = wo('b', '2026-10-08', [set(85, 5)])
    const w3 = wo('c', '2026-10-15', [set(90, 5)])
    const H = S0([w1, w2, w3])
    expect(savedEntryRecords(H, w1, w1.entries[0])[0]).toEqual([])
    expect(savedEntryRecords(H, w2, w2.entries[0])[0]).toContain('weight')
    expect(savedEntryRecords(H, w3, w3.entries[0])[0]).toContain('weight')
  })
})
