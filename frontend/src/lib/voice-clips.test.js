import { describe, expect, test } from 'vitest'
import { soundsOf, addSound, SOUNDS_MAX } from './user-sounds.js'
import { voiceClipsOf, addVoiceClip, removeVoiceClip, pickClip, allVoiceClips, wavStillUsed, CLIPS_PER_MOMENT } from './voice-clips.js'
import { shapeSound, RATE } from './sound-ingest.js'

const H = 'a'.repeat(64)
const H2 = 'b'.repeat(64)
const ref = (hash = H) => ({ kind: 'audio', hash, mime: 'audio/wav', size: 4000, dur: 1.5 })

describe('voice clips', () => {
  test('a clip is not a rest sound and does not fill the eight slots', () => {
    const s = { sounds: [] }
    addVoiceClip(s, 'restOver', { name: 'Yo', m: ref() }, 'v1')
    expect(soundsOf(s)).toEqual([])
    for (let i = 0; i < SOUNDS_MAX; i++) addSound(s, { name: 'n' + i, m: ref(H2) }, 'id' + i)
    expect(soundsOf(s)).toHaveLength(SOUNDS_MAX)
    expect(voiceClipsOf(s, 'restOver')).toHaveLength(1)
    expect(allVoiceClips(s)).toHaveLength(1)
    expect(wavStillUsed(s, H)).toBe(true)
  })

  test('at most three clips per moment, and a bad ref is refused', () => {
    const s = { sounds: [] }
    for (let i = 0; i < CLIPS_PER_MOMENT + 1; i++) addVoiceClip(s, 'tenLeft', { name: 'c' + i, m: ref() }, 'v' + i)
    expect(voiceClipsOf(s, 'tenLeft')).toHaveLength(CLIPS_PER_MOMENT)
    expect(addVoiceClip(s, 'record', { name: 'no', m: { kind: 'image', hash: H } })).toBe(null)
    expect(voiceClipsOf(s, 'nope')).toEqual([])
  })

  test('removing a clip leaves rest sounds alone', () => {
    const s = { sounds: [] }
    const rest = addSound(s, { name: 'Gong', m: ref(H2) }, 's1')
    addVoiceClip(s, 'record', { name: 'Yes', m: ref() }, 'v1')
    removeVoiceClip(s, rest)
    expect(soundsOf(s)).toHaveLength(1)
    removeVoiceClip(s, 'v1')
    expect(voiceClipsOf(s, 'record')).toEqual([])
    expect(soundsOf(s)).toHaveLength(1)
  })

  test('one clip is picked from the moment', () => {
    const s = { sounds: [] }
    addVoiceClip(s, 'restStart', { name: 'A', m: ref() }, 'v1')
    addVoiceClip(s, 'restStart', { name: 'B', m: ref(H2) }, 'v2')
    expect(pickClip(s, 'restStart', () => 0).id).toBe('v1')
    expect(pickClip(s, 'restStart', () => 0.9).id).toBe('v2')
    expect(pickClip(s, 'restOver')).toBe(null)
  })

  test('a clip is cut at 10 seconds', () => {
    const tone = Float32Array.from({ length: 20 * RATE }, (_, i) => 0.4 * Math.sin(i / 5))
    expect(shapeSound(tone, RATE, 10).length).toBe(10 * RATE)
  })
})
