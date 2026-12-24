import { describe, expect, it } from 'vitest'
import { NOTE_MAX } from './history.js'
import { canNoteDay, dayNoteOf, mergeDayNotes, readDayNote, withDayNote } from './day-notes.js'

describe('day notes', () => {
  it('reads a tag, a line, or both, and drops junk', () => {
    expect(readDayNote({ tag: 'sick', _ts: 1 })).toEqual({ tag: 'sick', text: '' })
    expect(readDayNote({ text: '  Flight  ', _ts: 1 })).toEqual({ tag: null, text: 'Flight' })
    expect(readDayNote({ tag: 'travel', text: 'Lisbon' })).toEqual({ tag: 'travel', text: 'Lisbon' })
    expect(readDayNote({ tag: 'hungover', text: '   ' })).toBeNull()
    expect(readDayNote({ _ts: 5 })).toBeNull()
    expect(readDayNote({ text: 'x'.repeat(NOTE_MAX + 50) }).text).toHaveLength(NOTE_MAX)
  })

  it('writes a stamped note and clears it without deleting the day', () => {
    const m = withDayNote({}, '2026-10-02', { tag: 'sick', text: ' flu ' }, 10)
    expect(m['2026-10-02']).toEqual({ tag: 'sick', text: 'flu', _ts: 10 })
    const cleared = withDayNote(m, '2026-10-02', null, 11)
    expect(cleared['2026-10-02']).toEqual({ _ts: 11 })
    expect(dayNoteOf({ dayNotes: cleared }, '2026-10-02')).toBeNull()
  })

  it('only today and earlier days can take a note', () => {
    expect(canNoteDay('2026-10-08', '2026-10-08')).toBe(true)
    expect(canNoteDay('2026-10-07', '2026-10-08')).toBe(true)
    expect(canNoteDay('2026-10-09', '2026-10-08')).toBe(false)
  })

  it('keeps both devices notes, and a later clear beats an older note', () => {
    const phone = withDayNote({}, '2026-10-01', { tag: 'sick' }, 90)
    const desk = withDayNote({}, '2026-10-02', { tag: 'travel' }, 20)
    expect(mergeDayNotes(phone, desk)).toMatchObject({
      '2026-10-01': { tag: 'sick', _ts: 90 },
      '2026-10-02': { tag: 'travel', _ts: 20 },
    })
    const cleared = withDayNote({}, '2026-10-01', null, 80)
    const stale = withDayNote({}, '2026-10-01', { tag: 'sick' }, 40)
    expect(dayNoteOf({ dayNotes: mergeDayNotes(cleared, stale) }, '2026-10-01')).toBeNull()
  })
})
