// A sound for the workout-day reminder (lib/reminder-sounds.js).
import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ platform: 'android', calls: [], placed: [] }))
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => h.platform },
  registerPlugin: () => new Proxy({}, {
    get: (_, prop) => prop === 'then' ? undefined : async arg => {
      h.calls.push([prop, arg])
      if (prop === 'channel') return { channelId: 'reminder-' + arg.kind + '-0000abcd' }
      if (prop === 'pick') return { uri: 'content://media/internal/audio/media/7', title: 'Tri-tone' }
      return {}
    },
  }),
}))

const HASH = 'a'.repeat(64)
const S0 = { sounds: [{ id: 's1', name: 'Gong', m: { kind: 'audio', hash: HASH, mime: 'audio/wav', size: 4000, dur: 1.5 } }] }

let m
beforeEach(async () => {
  vi.resetModules()
  h.platform = 'android'; h.calls = []; h.placed = []
  m = await import('./reminder-sounds.js')
  m._setOwnFileWriter(async hash => { h.placed.push(hash) })
})

describe('reminder sounds', () => {
  it('keeps only choices that still mean something', () => {
    const s = structuredClone(S0)
    expect(m.reminderSoundOf(s, 'workout')).toBe(null)
    m.setReminderSound(s, 'workout', { tone: 'bell' })
    m.setReminderSound(s, 'checkin', { tone: 'u:s1' })
    expect(s.reminderSounds).toBeUndefined()
    m.setReminderSound(s, 'workout', { tone: 'u:s1' })
    m.setReminderSound(s, 'workout', { tone: 'sys', uri: 'content://media/1', name: 'Ping' })
    m.setReminderSound(s, 'rest', { tone: 'none' })
    expect(Object.keys(s.reminderSounds)).toEqual(['workout'])
    expect(m.reminderSoundOf(s, 'workout')).toEqual({ tone: 'sys', uri: 'content://media/1', name: 'Ping' })
    expect(m.reminderSoundOf({ reminderSounds: { workout: { tone: 'u:gone' } }, sounds: S0.sounds }, 'workout')).toBe(null)
    expect(m.reminderSoundOf({ reminderSounds: { workout: { tone: 'sys', uri: 'javascript:1' } } }, 'workout')).toBe(null)
    expect(m.reminderSoundOf({ reminderSounds: { workout: { tone: 'chime' } } }, 'workout')).toBe(null)
    m.setReminderSound(s, 'workout', null)
    expect(s.reminderSounds).toBeUndefined()
  })

  it('names the native side the file hash of one\'s own sound', () => {
    const s = { ...structuredClone(S0), reminderSounds: { workout: { tone: 'u:s1' } } }
    expect(m.channelSpec(s, 'workout')).toMatchObject({ kind: 'workout', tone: 'u:' + HASH, name: 'Workout day reminder' })
    expect(m.channelSpec({ reminderSounds: { workout: { tone: 'none' } } }, 'workout')).toMatchObject({ kind: 'workout', tone: 'none' })
    expect(m.channelSpec(S0, 'workout')).toBe(null)
  })

  it('makes a channel once per choice, writes the file, and resets a kind that went back to default', async () => {
    const s = { ...structuredClone(S0), reminderSounds: { workout: { tone: 'u:s1' } } }
    expect(await m.reminderChannel(s, 'workout')).toBe('reminder-workout-0000abcd')
    expect(await m.reminderChannel(s, 'workout')).toBe('reminder-workout-0000abcd')
    expect(h.calls.filter(c => c[0] === 'channel')).toHaveLength(1)
    expect(h.placed).toEqual([HASH, HASH])
    expect(await m.reminderChannel({}, 'workout')).toBe(null)
    expect(await m.reminderChannel({}, 'workout')).toBe(null)
    expect(h.calls.filter(c => c[0] === 'reset')).toEqual([['reset', { kind: 'workout' }]])
    expect(await m.pickPhoneSound()).toEqual({ uri: 'content://media/internal/audio/media/7', name: 'Tri-tone' })
  })

  it('does nothing off the Android app', async () => {
    h.platform = 'web'
    vi.resetModules()
    m = await import('./reminder-sounds.js')
    expect(await m.reminderSoundsBuilt()).toBe(false)
    expect(await m.reminderChannel({ reminderSounds: { workout: { tone: 'none' } } }, 'workout')).toBe(null)
    expect(h.calls).toEqual([])
  })

  it('a deleted sound of one\'s own takes the reminder back to default', async () => {
    const { removeSound } = await import('./user-sounds.js')
    const s = { ...structuredClone(S0), reminderSounds: { workout: { tone: 'u:s1' } } }
    removeSound(s, 's1')
    expect(s.reminderSounds).toBeUndefined()
    expect(m.reminderSoundOf(s, 'workout')).toBe(null)
  })
})
