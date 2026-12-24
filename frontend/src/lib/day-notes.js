// A note on a day you did not train: sick, travelling, injured, a rest day, or a line of your own.
// Sick, travel and injured notes can keep a missed week in the streak (lib/streak-excuse.js).
// A rest-day note does not: that week was a choice.
//
// Stored per day:
//   S.dayNotes = { '2026-10-08': { tag: 'sick', text: 'Flu, back Monday', _ts }, … }
//
// Each day is one entry with the time it was last written, so two devices that each noted a
// different day keep both, and the same day keeps the later note. Taking a note away is a
// stamped empty entry (`{ _ts }`), not a deleted key: a delete would come back from the other
// device on the next sync.
//
// Only today and the days before can take a note. A note on a future day would read as
// permission to skip it.
import { NOTE_MAX } from './history.js'
import { todayISO } from './format.js'

export const DAY_NOTE_TAGS = ['sick', 'travel', 'rest', 'injured']
export const DAY_NOTE_LABEL = { sick: 'Sick', travel: 'Travelling', rest: 'Rest day', injured: 'Injured' }
export const DAY_NOTE_ICON = { sick: 'cloud', travel: 'globe', rest: 'moon', injured: 'warning' }

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const ISO = /^\d{4}-\d{2}-\d{2}$/

/** A stored entry read back: { tag, text } with the junk left out, or null for none or a cleared one. */
export function readDayNote(entry) {
  if (!isMap(entry)) return null
  const tag = DAY_NOTE_TAGS.includes(entry.tag) ? entry.tag : null
  const text = typeof entry.text === 'string' ? entry.text.trim().slice(0, NOTE_MAX) : ''
  return tag || text ? { tag, text } : null
}

/** The note on `iso`, or null. */
export const dayNoteOf = (S, iso) => readDayNote(isMap(S?.dayNotes) ? S.dayNotes[iso] : null)

/** Whether `iso` can take a note at all: a real date, today or earlier. */
export const canNoteDay = (iso, today = todayISO()) => ISO.test(String(iso || '')) && iso <= today

/**
 * S.dayNotes with `iso` set to `note` ({ tag, text }), stamped `now`. An empty note is written
 * as a cleared entry, so the removal syncs.
 */
export function withDayNote(map, iso, note, now = Date.now()) {
  const clean = readDayNote(note)
  const entry = clean ? { ...(clean.tag ? { tag: clean.tag } : {}), ...(clean.text ? { text: clean.text } : {}), _ts: now } : { _ts: now }
  return { ...(isMap(map) ? map : {}), [iso]: entry }
}

/** Later stamp wins for the same day. A cleared entry stays, so the other copy cannot revive it. */
export function mergeDayNotes(a, b) {
  const out = { ...(isMap(a) ? a : {}) }
  if (!isMap(b)) return out
  for (const [iso, entry] of Object.entries(b)) {
    const have = out[iso]
    if (!have || (Number(entry?._ts) || 0) >= (Number(have?._ts) || 0)) out[iso] = entry
  }
  return out
}
