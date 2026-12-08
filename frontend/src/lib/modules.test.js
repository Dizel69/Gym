import { describe, expect, it } from 'vitest'
import { effortOf } from './history.js'
import { MODULE_IDS, isOn, applyPreset, setModule, presetOf, moduleStates } from './modules.js'

const fresh = { workouts: [], checkIn: true }

describe('modules', () => {
  it('leaves every area on until someone decides', () => {
    for (const id of MODULE_IDS) expect(isOn(fresh, id)).toBe(true)
    expect(isOn({ checkIn: false }, 'checkin')).toBe(false)
    expect(isOn({ modules: { checkin: true }, checkIn: false }, 'checkin')).toBe(true)
  })

  it('a preset writes every area, and one switch leaves the rest', () => {
    const s = { checkIn: true }
    applyPreset(s, 'training')
    expect(moduleStates(s).effort).toBe(true)
    expect(moduleStates(s).body).toBe(false)
    expect(moduleStates(s).motivation).toBe(false)
    expect(s.checkIn).toBe(false)
    expect(presetOf(s)).toBe('training')
    setModule(s, 'body', true)
    expect(isOn(s, 'body')).toBe(true)
    expect(presetOf(s)).toBe('custom')
  })

  it('everything is the full set', () => {
    const s = {}
    applyPreset(s, 'all')
    expect(presetOf(s)).toBe('all')
    expect(MODULE_IDS.every(id => isOn(s, id))).toBe(true)
  })

  it('hides the effort column while that area is off, and keeps the choice', () => {
    expect(effortOf({ effort: 'rir', modules: { effort: false } })).toBe('none')
    expect(effortOf({ effort: 'rir' })).toBe('rir')
  })
})
