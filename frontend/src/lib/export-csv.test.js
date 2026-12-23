import { describe, expect, it } from 'vitest'
import { csvField, workoutsCSV, workoutRows, bodyCSV, csvCounts, csvRange, WORKOUT_COLUMNS } from './export-csv.js'
import { parseCSV, parseWorkoutCSV, parseBodyweight } from './import-csv.js'

const at = (d, h, m = 0) => new Date(`${d}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime()
const BENCH = '0025'
const RAISE = '0334'
const CURL = '0294'
const HOLD = '4170'
const BIKE = '2138'

const state = (extra = {}) => ({
  unit: 'kg',
  bands: [{ id: 'b1', name: 'Red' }, { id: 'b2', name: 'Yellow' }],
  customEx: [{ id: 'cx1', n: 'Grip Trainer, "Heavy"', bp: 'lower arms', custom: true, eq: 'custom' }],
  workouts: [
    {
      id: 'w1', d: '2026-03-02', start: at('2026-03-02', 18, 5), end: at('2026-03-02', 19, 10),
      name: 'Push, day A', note: 'Felt "fresh"\nslept 8 h',
      entries: [
        { id: BENCH, note: 'Paused, 1 s', target: { tempo: '3-1-1-0' }, sets: [
          { w: 40, r: 10, done: true, phase: 'warmup' },
          { w: 62.5, r: 8, done: true, rpe: 8.5, bands: ['b1', 'b2'] },
          { w: 62.5, r: 6, done: true, failure: true, rir: 0, note: 'grip slipped' },
          { w: 60, r: 8, done: false },
        ] },
        { id: RAISE, sg: 'sgA', sets: [{ w: 10, r: 12, done: true }] },
        { id: CURL, sg: 'sgA', sets: [
          { w: 14, r: 10, done: true, type: 'dropset', drops: [{ w: 10, r: 8 }, { w: 6, r: 6 }] },
          { done: true, w: 14, r: 15, sides: { L: { w: 14, r: 8, done: true, rir: 2 }, R: { w: 12, r: 7, done: true } } },
        ] },
        { id: HOLD, sets: [{ sec: 60, w: 0, done: true }] },
        { id: 'cx1', sets: [{ w: 30, r: 20, done: true }] },
        { id: 'sled', sets: [{ w: 40, m: 400, done: true }] },
      ],
    },
    {
      id: 'w2', d: '2026-03-02', start: at('2026-03-02', 20), end: at('2026-03-02', 20, 40),
      name: 'Cardio', entries: [{ id: BIKE, sets: [{ min: 22.5, speed: 6.4, incline: 8, rpe: 7, done: true }] }],
    },
    { id: 'w3', d: '2026-03-05', start: at('2026-03-05', 7), name: '=HYPERLINK("x")', entries: [{ id: '3593', sets: [{ w: 100, r: 5, done: true, type: 'restpause' }] }] },
  ],
  bodyweight: [
    { d: '2026-03-01', w: 80.4, t: at('2026-03-01', 8) },
    { d: '2026-03-04', w: 79.8, ins: [{ id: 'a', at: '07:12', w: 80.1 }, { id: 'b', at: '21:00', w: 79.8 }] },
  ],
  measurements: [{ d: '2026-03-04', waist: 84.5, bodyFat: 17.2, other: [{ id: 'm1', name: 'Neck, relaxed', value: 39, unit: 'cm' }] }],
  ...extra,
})

describe('csvField', () => {
  it('quotes commas, quotes and line breaks, and stops a name becoming a formula', () => {
    expect(csvField('plain')).toBe('plain')
    expect(csvField('a, b')).toBe('"a, b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('two\nlines')).toBe('"two\nlines"')
    expect(csvField(null)).toBe('')
    expect(csvField('=1+1')).toBe("'=1+1")
    expect(csvField('-5')).toBe('-5')
  })
})

describe('the workout CSV', () => {
  const text = workoutsCSV(state())
  const rows = parseCSV(text)
  const col = name => WORKOUT_COLUMNS.indexOf(name)
  const body = rows.slice(1)

  it('has one header and one row per completed set, with a BOM and CRLF', () => {
    expect(text.startsWith('﻿')).toBe(true)
    expect(text).toContain('\r\n')
    expect(rows[0]).toEqual(WORKOUT_COLUMNS)
    // bench 3 (unticked left out) + raise + curl with 2 drops and 2 sides + hold + grip + sled + bike + squat
    expect(body.length).toBe(14)
  })

  it('writes the date, the English name, the id, the tempo and the bands', () => {
    const bench = body.find(r => r[col('exercise_id')] === BENCH && r[col('set')] === '2')
    expect(bench[col('date')]).toBe('2026-03-02')
    expect(bench[col('start_time')]).toBe('2026-03-02 18:05')
    expect(bench[col('exercise')]).toBe('Barbell Bench Press')
    expect(bench[col('weight')]).toBe('62.5')
    expect(bench[col('unit')]).toBe('kg')
    expect(bench[col('rpe')]).toBe('8.5')
    expect(bench[col('tempo')]).toBe('3-1-1-0')
    expect(bench[col('bands')]).toBe('Red + Yellow')
    expect(bench[col('set_color')]).toBe('')
  })

  it('marks warm-ups, failure, drops, sides, rest-pause and supersets', () => {
    const types = body.filter(r => r[col('exercise_id')] === BENCH).map(r => r[col('set_type')])
    expect(types).toEqual(['warmup', 'normal', 'failure'])
    const curl = body.filter(r => r[col('exercise_id')] === CURL)
    expect(curl.map(r => [r[col('set')], r[col('set_type')], r[col('side')], r[col('weight')], r[col('reps')]])).toEqual([
      ['1', 'normal', '', '14', '10'], ['1', 'drop', '', '10', '8'], ['1', 'drop', '', '6', '6'],
      ['2', 'normal', 'L', '14', '8'], ['2', 'normal', 'R', '12', '7'],
    ])
    expect(new Set(body.filter(r => r[col('superset_id')]).map(r => r[col('superset_id')]))).toEqual(new Set(['1']))
    expect(body.find(r => r[col('exercise_id')] === '3593')[col('set_type')]).toBe('restpause')
  })

  it('writes cardio as distance and seconds, a hold as seconds, a carry as kilometres', () => {
    const run = body.find(r => r[col('exercise_id')] === BIKE)
    expect(run[col('seconds')]).toBe('1350')
    expect(run[col('distance_km')]).toBe('2.4')
    expect(run[col('incline')]).toBe('8')
    expect(run[col('reps')]).toBe('')
    expect(run[col('rpe')]).toBe('7')
    expect(run[col('rir')]).toBe('')
    const hold = body.find(r => r[col('exercise_id')] === HOLD)
    expect(hold[col('seconds')]).toBe('60')
    expect(hold[col('reps')]).toBe('')
    expect(hold[col('tempo')]).toBe('')
    expect(body.find(r => r[col('exercise_id')] === 'sled')[col('distance_km')]).toBe('0.4')
  })

  it('keeps commas and the exercise note on the first row, and a set note on its own row', () => {
    const grip = body.find(r => r[col('exercise_id')] === 'cx1')
    expect(grip[col('exercise')]).toBe('Grip Trainer, "Heavy"')
    expect(body[0][col('workout')]).toBe('Push, day A')
    expect(body[0][col('note')]).toBe('Paused, 1 s')
    expect(body.filter(r => r[col('note')]).length).toBe(1)
    const slipped = body.find(r => r[col('exercise_id')] === BENCH && r[col('set')] === '3')
    expect(slipped[col('set_note')]).toBe('grip slipped')
    expect(body.find(r => r[col('exercise_id')] === '3593')[col('workout')]).toBe("'=HYPERLINK(\"x\")")
  })

  it('follows the profile unit and a range of days', () => {
    expect(parseCSV(workoutsCSV(state({ unit: 'lb' })))[1][col('unit')]).toBe('lb')
    expect(workoutRows(state(), { from: '2026-03-03', to: '2026-03-31' }).length).toBe(1)
    expect(csvCounts(state(), { from: '2026-03-05', to: '2026-03-05' })).toMatchObject({ workouts: 1, sets: 1 })
  })

  it('is a header and nothing else when the journal is empty', () => {
    expect(parseCSV(workoutsCSV({ unit: 'kg', workouts: [] }))).toEqual([WORKOUT_COLUMNS])
  })

  it('is read back by the existing importer for weight, reps and warm-ups', () => {
    const back = parseWorkoutCSV(text, { unit: 'kg' })
    expect(back.error).toBeUndefined()
    const bench = back.workouts[0].entries.find(e => e.id === BENCH)
    expect(bench.sets.map(s => [s.w, s.r, s.phase])).toEqual([
      [40, 10, 'warmup'], [62.5, 8, undefined], [62.5, 6, undefined],
    ])
    const bike = back.workouts.flatMap(w => w.entries).find(e => e.id === BIKE)
    expect(bike.sets[0].rpe).toBe(7)
  })
})

describe('the body CSV', () => {
  const text = bodyCSV(state())
  const rows = parseCSV(text)

  it('writes each weigh-in and puts that day’s measurements on the first row', () => {
    expect(rows[0]).toEqual(['date', 'weight_kg', 'waist_cm', 'body_fat_percent', 'Neck, relaxed (cm)'])
    expect(rows.slice(1)).toEqual([
      ['2026-03-01 08:00', '80.4', '', '', ''],
      ['2026-03-04 07:12', '80.1', '84.5', '17.2', '39'],
      ['2026-03-04 21:00', '79.8', '', '', ''],
    ])
  })

  it('names the unit in the header, so the existing importer reads the weights', () => {
    expect(parseCSV(bodyCSV(state({ unit: 'lb' })))[0][1]).toBe('weight_lb')
    const back = parseBodyweight(text, { unit: 'kg' })
    expect(back.bodyweight.map(b => [b.d, b.w])).toEqual([['2026-03-01', 80.4], ['2026-03-04', 79.8]])
  })

  it('is just the header with nothing logged', () => {
    expect(parseCSV(bodyCSV({ unit: 'kg' }))).toEqual([['date', 'weight_kg']])
    expect(csvCounts({ unit: 'kg' })).toEqual({ workouts: 0, sets: 0, weighIns: 0, measurements: 0 })
  })
})

describe('csvRange', () => {
  it('leaves all open and counts four weeks and three months back from today', () => {
    expect(csvRange('all', { today: '2026-03-31' })).toEqual({ from: null, to: null })
    expect(csvRange('4w', { today: '2026-03-31' })).toEqual({ from: '2026-03-04', to: '2026-03-31' })
    expect(csvRange('3m', { today: '2026-03-31' })).toEqual({ from: '2025-12-31', to: '2026-03-31' })
    expect(csvRange('custom', { from: '2026-01-01', to: '2026-01-08' })).toEqual({ from: '2026-01-01', to: '2026-01-08' })
  })
})
