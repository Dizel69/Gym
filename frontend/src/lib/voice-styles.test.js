import { afterEach, describe, expect, test } from 'vitest'
import {
  cueStyleOf, linesFor, pickLine, setOwnLines, startOwnFrom, hasOwnLines, ownLines, sampleLine, _resetPicks, LINES_MAX,
} from './voice-styles.js'

afterEach(() => { _resetPicks() })

describe('cue styles', () => {
  test('plain keeps the old facts and says nothing extra at the start of a rest', () => {
    expect(cueStyleOf({})).toBe('plain')
    expect(linesFor({}, 'restStart')).toEqual([])
    expect(linesFor({}, 'tenLeft')).toEqual(['10 seconds'])
    expect(linesFor({}, 'restOver')).toEqual(['Rest is over'])
    expect(linesFor({}, 'lastSet')).toEqual([])
    expect(linesFor({}, 'record')).toEqual([])
    expect(sampleLine({})).toBe('Rest is over')
  })

  test('a pack has two lines, and the same one is not picked twice in a row', () => {
    const S = { cueStyle: 'calm' }
    expect(linesFor(S, 'restOver')).toHaveLength(2)
    const first = pickLine(S, 'restOver', () => 0)
    const second = pickLine(S, 'restOver', () => 0)
    expect(first).not.toBe(second)
    expect(linesFor(S, 'restOver')).toContain(first)
    expect(linesFor(S, 'restOver')).toContain(second)
  })

  test('editing a pack copies every moment into own lines', () => {
    const s = { cueStyle: 'hype' }
    setOwnLines(s, 'restOver', ['Go on then'])
    expect(s.cueStyle).toBe('own')
    expect(ownLines(s, 'restOver')).toEqual(['Go on then'])
    expect(ownLines(s, 'tenLeft').length).toBe(2)
    expect(hasOwnLines(s)).toBe(true)
  })

  test('own lines are trimmed, capped, and blanks dropped', () => {
    const s = {}
    startOwnFrom(s, 'plain')
    setOwnLines(s, 'record', ['  Nice  ', '', 'x'.repeat(200), ...Array.from({ length: 10 }, (_, i) => 'line ' + i)])
    expect(ownLines(s, 'record')[0]).toBe('Nice')
    expect(ownLines(s, 'record')[1]).toHaveLength(120)
    expect(ownLines(s, 'record')).toHaveLength(LINES_MAX)
  })
})
