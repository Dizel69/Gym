// The training history as a spreadsheet: Settings → Data → "Export as spreadsheet (CSV)".
//
// One row per completed set, the shape other apps' importers read, so the file opens in Excel
// or Sheets. Numbers use a dot and no grouping, dates are ISO, catalogue names are English.
// The exercise id sits beside the name. This is not the JSON backup: Import backup still wants
// that file. Body weight and measurements are a second file, one row per reading, because a
// mixed file would leave every workout row with empty measurement columns.

import { readingsOf } from './weigh-ins.js'
import { tempoOf } from './tempo.js'
import { EXIDX } from './exercises.js'
import { capWords } from './format.js'
import { MEASUREMENT_FIELDS, builtinCsvColumn, customCsvColumn, customDisplayValue } from './measurements.js'
import { hasCompletedWork, isWarmupRow, isSideSet, isRestPauseSet, dropsOf } from './workout-model.js'
import { bandsCell, bandsOf } from './bands.js'
import { setTagCell } from './set-tags.js'

export const WORKOUT_COLUMNS = [
  'date', 'start_time', 'end_time', 'workout', 'workout_note', 'exercise', 'exercise_id', 'body_part',
  'superset_id', 'set', 'set_type', 'side', 'weight', 'unit', 'reps', 'rpe', 'rir', 'distance_km',
  'seconds', 'incline', 'note', 'set_note', 'tempo', 'bands', 'set_color',
]

/** One CSV field, RFC 4180: quoted when it holds a comma, a quote or a line break. */
export function csvField(v) {
  if (v == null) return ''
  let s = String(v)
  // A name starting with = + - @ is a formula to a spreadsheet. The apostrophe marks it as text.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s
  return /[",\r\n]/.test(s) || /^\s|\s$/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

const line = cells => cells.map(csvField).join(',')
// The BOM is for Excel, which otherwise reads UTF-8 as the system code page.
const csvText = (header, rows) => '﻿' + [line(header), ...rows.map(line)].join('\r\n') + '\r\n'

const n = v => (Number.isFinite(+v) && v !== '' && v != null ? String(Math.round(+v * 1e6) / 1e6) : '')
const p2 = x => String(x).padStart(2, '0')
const stamp = ms => {
  if (!Number.isFinite(ms) || !ms) return ''
  const d = new Date(ms)
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`
}
const dayOf = w => (typeof w?.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.d) ? w.d : '')

/** A cardio set's distance, short enough for a spreadsheet and close enough that speed still reads back. */
function distanceKm(s) {
  const min = Number(s.min) || 0, speed = Number(s.speed) || 0
  const km = speed * min / 60
  if (!(km > 0)) return '0'
  const back = x => Math.round(x / (min / 60) * 100)
  for (let d = 2; d < 6; d++) {
    const r = Math.round(km * 10 ** d) / 10 ** d
    if (back(r) === Math.round(speed * 100)) return String(r)
  }
  return n(km)
}

const workoutsIn = (S, from, to) => (S.workouts || [])
  .filter(w => { const d = dayOf(w); return d && (!from || d >= from) && (!to || d <= to) })
  .sort((a, b) => (dayOf(a) === dayOf(b) ? (a.start || 0) - (b.start || 0) : dayOf(a) < dayOf(b) ? -1 : 1))

function exerciseFor(S, id) {
  const mine = (S.customEx || []).find(c => c && c.id === id)
  if (mine) return { ex: mine, name: mine.n || id }
  const ex = EXIDX[id] || null
  return { ex, name: ex ? capWords(ex.n) : id }
}

const noteOf = row => (typeof row?.note === 'string' ? row.note : '')

/**
 * Rows of the workout file. `from`/`to` limit it to a stretch of days. Only completed sets are
 * written: an unticked set never happened. A per-side set writes each finished side. A drop-set's
 * drops follow under the same set number. Tempo, bands and the colour tag are the ones already
 * stored on the set. The tag is written on every row of that set, including drops and sides.
 */
export function workoutRows(S, { from = null, to = null } = {}) {
  const unit = S.unit === 'lb' ? 'lb' : 'kg'
  const bandList = bandsOf(S)
  const rows = []
  for (const w of workoutsIn(S, from, to)) {
    const day = dayOf(w)
    const groups = new Map()
    const head = [day, stamp(w.start), w.end > w.start ? stamp(w.end) : '', w.name || '', w.note || '']
    for (const e of w.entries || []) {
      const { ex, name } = exerciseFor(S, e.id)
      if (e.sg && !groups.has(e.sg)) groups.set(e.sg, groups.size + 1)
      const exCells = [name, e.id, ex?.bp || '', e.sg ? groups.get(e.sg) : '']
      let no = 0, noteLeft = e.note || '', tagNow = ''
      const push = (cells, setNote = '', tempo = '', bands = '') => {
        rows.push([...head, ...exCells, ...cells, noteLeft, setNote, tempo, bands, tagNow])
        noteLeft = ''
      }
      const cardio = s => !(s.r > 0) && (s.min > 0 || s.speed > 0)
      for (const s of e.sets || []) {
        if (!hasCompletedWork(s)) continue
        no++
        tagNow = setTagCell(s)
        const type = isWarmupRow(s) ? 'warmup' : s.failure ? 'failure' : isRestPauseSet(s) ? 'restpause' : 'normal'
        let setNote = noteOf(s)
        const effort = x => [x.rpe != null ? n(x.rpe) : '', x.rir != null ? n(x.rir) : '']
        const one = (x, side) => {
          if (side && !x.done) return
          if (x.m > 0 && !(x.r > 0) && !(x.sec > 0)) {
            push([no, type, side, n(x.w || 0), unit, '', ...effort(x), n(Math.round(x.m) / 1000), '', ''], setNote)
            setNote = ''
            return
          }
          if (cardio(x) || (!side && cardio(s))) {
            const src = cardio(x) ? x : s
            push([no, type, side, '', unit, '', ...effort(src), distanceKm(src), n(Math.round((Number(src.min) || 0) * 60)), src.incline != null ? n(src.incline) : ''], setNote)
            setNote = ''
            return
          }
          const held = x.sec > 0 && !(x.r > 0)
          push([
            no, type, side, n(x.w || 0), unit, held ? '' : n(x.r || 0), ...effort(x), '',
            held ? n(x.sec) : '', '',
          ], setNote, held ? '' : tempoOf(e.target, s) || '', bandsCell(x.bands ? x : s, bandList))
          setNote = ''
          for (const d of dropsOf(x)) push([no, 'drop', side, n(d.w || 0), unit, n(d.r || 0), '', '', '', '', ''])
        }
        if (isSideSet(s)) { one(s.sides.L, 'L'); one(s.sides.R, 'R') }
        else one(s, '')
      }
    }
  }
  return rows
}

export const workoutsCSV = (S, range) => csvText(WORKOUT_COLUMNS, workoutRows(S, range))

/**
 * Body weight and measurements. Several weigh-ins on one day each get a row, the time in the
 * date cell; that day's measurements sit on the first row. Weight is in the profile's unit
 * (the header says which). Built-in measurements stay in centimetres, body fat in percent.
 */
export function bodyCSV(S, { from = null, to = null } = {}) {
  const unit = S.unit === 'lb' ? 'lb' : 'kg'
  const inside = d => d && (!from || d >= from) && (!to || d <= to)
  const days = new Map()
  const at = d => { if (!days.has(d)) days.set(d, { rs: [], m: null }); return days.get(d) }
  for (const b of S.bodyweight || []) {
    if (!inside(b?.d) || !(b.w > 0)) continue
    at(b.d).rs = readingsOf(b)
  }
  for (const m of S.measurements || []) if (inside(m?.d)) at(m.d).m = m
  const fields = MEASUREMENT_FIELDS.filter(f => [...days.values()].some(v => v.m && v.m[f.key] != null))
  const defs = new Map((S.customMeasurements || []).filter(c => c?.id).map(c => [c.id, c]))
  const custom = new Map()
  for (const v of days.values()) for (const o of v.m?.other || []) {
    if (!o?.id || o.value == null || custom.has(o.id)) continue
    const def = defs.get(o.id)
    custom.set(o.id, { name: def?.name || o.name || 'Other', unit: def?.unit || o.unit })
  }
  const header = ['date', 'weight_' + unit, ...fields.map(builtinCsvColumn),
    ...[...custom.values()].map(c => customCsvColumn(c.name, c.unit))]
  const rows = []
  for (const d of [...days.keys()].sort()) {
    const { rs, m } = days.get(d)
    const meas = [...fields.map(f => (m && m[f.key] != null ? n(m[f.key]) : '')),
      ...[...custom].map(([id, c]) => {
        const o = (m?.other || []).find(x => x?.id === id)
        return o?.value != null ? n(customDisplayValue(o.value, c.unit)) : ''
      })]
    if (!rs.length) { rows.push([d, '', ...meas]); continue }
    rs.forEach((r, i) => rows.push([r.at ? `${d} ${r.at}` : d, n(r.w), ...(i ? meas.map(() => '') : meas)]))
  }
  return csvText(header, rows)
}

/** What each file would hold, for the line under its button. */
export function csvCounts(S, range) {
  const from = range?.from, to = range?.to
  const inside = d => d && (!from || d >= from) && (!to || d <= to)
  return {
    workouts: workoutsIn(S, from, to).length,
    sets: workoutRows(S, range).length,
    weighIns: (S.bodyweight || []).filter(b => inside(b?.d) && b.w > 0).reduce((sum, b) => sum + readingsOf(b).length, 0),
    measurements: (S.measurements || []).filter(m => inside(m?.d)).length,
  }
}

/** The days a sheet choice covers. "all" is open on both sides. */
export function csvRange(kind, { from = null, to = null, today } = {}) {
  if (kind === 'custom') return { from: from || null, to: to || null }
  if (kind !== '4w' && kind !== '3m') return { from: null, to: null }
  const d = new Date((today || '1970-01-01') + 'T12:00:00')
  if (kind === '4w') d.setDate(d.getDate() - 27)
  else d.setMonth(d.getMonth() - 3)
  const start = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
  return { from: start, to: today || null }
}
