// An exercise shown by one of its other names. Ids, the CSV and the catalogue title stay.
import { afterEach, expect, it } from 'vitest'
import { registerExerciseAliases, shownNameOf } from './exercise-aliases.js'
import { exerciseNameFor, exerciseNameClass, exerciseOwnName, _setLangState } from './i18n-core.js'
import { exerciseNameText } from './format.js'
import { EXIDX, searchExercises, CATALOGUE } from './exercises.js'
import { workoutRows, WORKOUT_COLUMNS } from './export-csv.js'
import { mergeStates } from './sync-merge.js'

afterEach(() => {
  registerExerciseAliases({})
  _setLangState('en', null, null, null)
})

const ex = () => EXIDX['0025']

it('shows the picked other name as typed, and the own name again once it leaves the list', () => {
  registerExerciseAliases({ [ex().id]: ['Bench', 'Flat press'] }, { [ex().id]: 'bench' })
  expect(shownNameOf(ex())).toBe('Bench')
  expect(exerciseNameFor(ex())).toBe('Bench')
  expect(exerciseNameText(ex())).toBe('Bench')
  expect(exerciseNameClass(ex())).toBe('')
  expect(exerciseOwnName(ex())).toBe(ex().n)
  registerExerciseAliases({ [ex().id]: ['Flat press'] }, { [ex().id]: 'Bench' })
  expect(exerciseNameFor(ex())).toBe(ex().n)
  expect(exerciseNameClass(ex())).toBe('capitalize')
})

it('works for a custom exercise’s own other names too', () => {
  const c = { id: 'c1', n: 'My press', aliases: ['Viking'], custom: true }
  registerExerciseAliases({}, { c1: 'Viking' })
  expect(exerciseNameFor(c)).toBe('Viking')
})

it('still finds the exercise by the other name, and the CSV keeps the catalogue title', () => {
  const bench = ex()
  registerExerciseAliases({ [bench.id]: ['Pec deck'] }, { [bench.id]: 'Pec deck' })
  expect(searchExercises(CATALOGUE, 'Pec deck').some(e => e.id === bench.id)).toBe(true)
  const rows = workoutRows({
    unit: 'kg',
    workouts: [{ id: 'w1', d: '2026-03-02', start: 1, end: 2, entries: [{ id: bench.id, sets: [{ w: 60, r: 5, done: true }] }] }],
  })
  expect(rows[0][WORKOUT_COLUMNS.indexOf('exercise')]).toBe('Barbell Bench Press')
  expect(exerciseNameFor(bench)).toBe('Pec deck')
})

it('keeps the newer shown-name pick when two copies meet', () => {
  const older = { _ts: 1, workouts: [], exShownName: { '0025': 'Bench' } }
  const newer = { _ts: 2, workouts: [], exShownName: { '0025': null, '0043': 'Squat' } }
  expect(mergeStates(older, newer).exShownName).toEqual({ '0025': null, '0043': 'Squat' })
})
