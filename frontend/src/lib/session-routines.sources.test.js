import { describe, expect, it } from 'vitest'
import { routineFromSession, routineSources, saveSessionAsRoutine } from './session-routines.js'

const set = (w = 60, r = 8) => ({ w, r, done: true })
const workout = (id, name, d, extra = {}) => ({
  id, name, d,
  entries: [{ id: '0025', sets: [set(), set()] }],
  ...extra,
})

describe('routineSources', () => {
  it('keeps the newest workout of each name, newest first', () => {
    const list = routineSources([
      workout('a', 'Push day', '2026-10-01'),
      workout('c', 'Legs', '2026-10-03'),
      workout('b', 'Push day', '2026-10-08'),
    ])
    expect(list.map(x => x.w.id)).toEqual(['b', 'c'])
    expect(list.map(x => x.exercises)).toEqual([1, 1])
  })

  it('skips workouts with no sets and unnamed ones stay distinct', () => {
    const empty = { id: 'e', name: 'Empty', d: '2026-10-09', entries: [{ id: '0025', sets: [] }] }
    const unnamedA = workout('u1', '', '2026-10-04')
    const unnamedB = workout('u2', '  ', '2026-10-05')
    const list = routineSources([empty, unnamedA, unnamedB, workout('p', 'Push', '2026-10-02')])
    expect(list.map(x => x.w.id)).toEqual(['u2', 'u1', 'p'])
  })

  it('caps the list and ignores a missing journal', () => {
    const many = Array.from({ length: 5 }, (_, i) => workout('w' + i, 'Day ' + i, '2026-10-0' + (i + 1)))
    expect(routineSources(many, 2).map(x => x.w.id)).toEqual(['w4', 'w3'])
    expect(routineSources(null)).toEqual([])
  })
})

describe('saveSessionAsRoutine', () => {
  it('saves the copied exercises as a complex and leaves the workouts as they were', () => {
    const w = workout('b', 'Push day', '2026-10-08')
    const before = structuredClone(w)
    const state = { routines: [], workouts: [w] }
    const id = saveSessionAsRoutine(state, w, w.name)
    expect(state.routines).toHaveLength(1)
    expect(state.routines[0]).toMatchObject({ id, name: 'Push day' })
    expect(state.routines[0].ex.map(e => e.id)).toEqual(['0025'])
    expect(state.routines[0].ex[0].sets).toBe(2)
    expect(state.workouts).toHaveLength(1)
    expect(w).toEqual(before)
  })

  it('throws when the workout has nothing to copy', () => {
    expect(() => routineFromSession({ name: 'Empty', entries: [] })).toThrow('no exercises')
    expect(() => saveSessionAsRoutine({ routines: [] }, { name: 'Empty', entries: [{ id: '0025', sets: [] }] })).toThrow('no exercises')
  })
})
