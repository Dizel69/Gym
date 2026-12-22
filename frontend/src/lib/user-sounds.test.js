// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { audibleRange, shapeSound, encodeWav, ingestSoundFile, RATE, MAX_SEC, PEAK } from './sound-ingest.js'
import { soundsOf, addSound, removeSound, slotChoice, setSlot, slotSound, toneFor, nameFromFile, isUserTone, SOUNDS_MAX } from './user-sounds.js'
import { restEnd, playUserTone, _setOwnSoundSource } from './sound.js'

const H = 'a'.repeat(64)
const H2 = 'b'.repeat(64)
const ref = (hash = H) => ({ kind: 'audio', hash, mime: 'audio/wav', size: 4000, dur: 1.5 })
const tone = (sec, amp = 0.5) => Float32Array.from({ length: Math.round(sec * RATE) }, (_, i) => amp * Math.sin(i / 5))
const silence = sec => new Float32Array(Math.round(sec * RATE))
const cat = (...xs) => { const out = new Float32Array(xs.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of xs) { out.set(x, o); o += x.length } return out }

describe('the sound ingest', () => {
  it('trims the silence at both ends and brings the peak up', () => {
    const x = cat(silence(1), tone(0.5, 0.2), silence(2))
    const [a, b] = audibleRange(x)
    expect(a / RATE).toBeGreaterThan(0.98)
    expect(b / RATE).toBeLessThan(1.52)
    const y = shapeSound(x)
    expect(y.length / RATE).toBeLessThan(0.53)
    expect(Math.max(...y.map(Math.abs))).toBeCloseTo(PEAK, 3)
  })

  it('cuts a long one at 30 s and finds nothing in silence', () => {
    const y = shapeSound(tone(45))
    expect(y.length).toBe(MAX_SEC * RATE)
    expect(Math.abs(y[y.length - 1])).toBeLessThan(0.01)
    expect(shapeSound(silence(3))).toBe(null)
  })

  it('writes a 16-bit mono WAV', () => {
    const w = encodeWav(Float32Array.from([0, 1, -1]))
    const d = new DataView(w.buffer)
    expect(String.fromCharCode(...w.slice(0, 4))).toBe('RIFF')
    expect(d.getUint16(20, true)).toBe(1)
    expect(d.getUint16(22, true)).toBe(1)
    expect(d.getUint32(24, true)).toBe(RATE)
    expect(d.getUint16(34, true)).toBe(16)
    expect([d.getInt16(44, true), d.getInt16(46, true), d.getInt16(48, true)]).toEqual([0, 32767, -32767])
  })

  it('keeps a hash the profile can remember, and refuses a big or silent file', async () => {
    const out = await ingestSoundFile({ size: 1000 }, { decode: async () => cat(silence(0.2), tone(1.2)) })
    expect(out.media).toMatchObject({ kind: 'audio', mime: 'audio/wav', dur: 1.2 })
    expect(out.media.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(out.blob.size).toBe(out.media.size)
    await expect(ingestSoundFile({ size: 20 * 1024 * 1024 })).rejects.toMatchObject({ code: 'too-large' })
    await expect(ingestSoundFile({ size: 10 }, { decode: async () => silence(1) })).rejects.toMatchObject({ code: 'silent' })
  })
})

describe('a sound of one\'s own', () => {
  it('only usable sounds count, at most eight', () => {
    const S = { sounds: [{ id: 'a', name: '  Gong  ', m: ref() }, { id: 'a', name: 'dup', m: ref() }, { id: 'b', name: 'x', m: { ...ref(), kind: 'image' } }, null] }
    expect(soundsOf(S)).toEqual([{ id: 'a', name: 'Gong', m: ref() }])
    const s = { sounds: [] }
    for (let i = 0; i < SOUNDS_MAX + 2; i++) addSound(s, { name: 'n' + i, m: ref() }, 'id' + i)
    expect(soundsOf(s)).toHaveLength(SOUNDS_MAX)
    expect(nameFromFile('my_gong-sound.mp3')).toBe('my gong sound')
  })

  it('the rest plays the chosen file, and removing it goes back to the usual beeps', () => {
    const s = { sounds: [] }
    const id = addSound(s, { name: 'Gong', m: ref() })
    expect(slotChoice(s)).toBe('')
    expect(toneFor(s)).toBe('')
    setSlot(s, 'u:' + id)
    expect(toneFor(s)).toBe('u:' + H)
    expect(slotSound(s).name).toBe('Gong')
    removeSound(s, id)
    expect(toneFor(s)).toBe('')
    expect(s.restSound).toBeUndefined()
    expect(isUserTone('u:' + H)).toBe(true)
    expect(isUserTone('u:xyz')).toBe(false)
  })

  it('a voice clip in the same list is not a rest sound', () => {
    const S = { sounds: [{ id: 'a', name: 'Gong', m: ref() }, { id: 'v', name: 'Yo', voice: 'restOver', m: ref(H2) }] }
    expect(soundsOf(S).map(e => e.id)).toEqual(['a'])
  })

  it('a missing sound plays the usual beeps', () => {
    expect(toneFor({ restSound: 'u:gone' })).toBe('')
    expect(toneFor({ restSound: 'u:gone', sounds: [{ id: 'x', name: 'x', m: ref() }] })).toBe('')
  })
})

describe('playing one in the page', () => {
  it('decodes the file once; without the file the usual beeps play', async () => {
    const started = []
    const ctx = {
      state: 'running', currentTime: 0, destination: {}, resume: async () => {}, suspend: async () => {},
      decodeAudioData: vi.fn(async () => ({ duration: 1 })),
      createBufferSource: () => ({ connect() {}, start: t => started.push(t) }),
      createOscillator: () => {
        const o = { frequency: { value: 0 }, type: '', connect() {}, start() { started.push('beep') }, stop() {} }
        return o
      },
      createGain: () => ({ connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } }),
    }
    window.AudioContext = function () { return ctx }
    _setOwnSoundSource(async h => (h === H ? { blob: new Blob([new Uint8Array(10)]) } : null))
    expect(await playUserTone(true, 'u:' + H)).toBe(true)
    expect(await playUserTone(true, 'u:' + H)).toBe(true)
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(1)
    expect(started.filter(x => x !== 'beep')).toHaveLength(2)
    expect(await playUserTone(true, 'u:' + H2)).toBe(false)
    restEnd(true, { restSound: 'u:gone' })
    expect(started.filter(x => x === 'beep').length).toBeGreaterThanOrEqual(3)
    restEnd(false, { sounds: [{ id: 'a', name: 'Gong', m: ref() }], restSound: 'u:a' })
    expect(await playUserTone(false, 'u:' + H)).toBe(false)
  })
})
