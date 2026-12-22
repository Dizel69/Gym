// A sound of one's own for the end of a rest (Settings → Timer alerts). Whatever was picked
// (MP3, M4A, WAV, OGG, whatever this browser decodes) is mixed down to mono, resampled,
// trimmed of silence, cut at 30 s and written as a 16-bit WAV. The bytes stay on this
// device (lib/sound-store.js), the same way progress photos do.
import { sha256 } from './update.js'

export const RATE = 22050
export const MAX_SEC = 30
export const RAW_MAX_MB = 15
export const PEAK = 0.9
const THRESHOLD = 0.01
const KEEP = 0.01
const FADE = 0.05
const MB = 1024 * 1024

export class SoundError extends Error {
  constructor(code, extra = {}) {
    super(code)
    this.name = 'SoundError'
    this.code = code
    Object.assign(this, extra)
  }
}

/** [start, end) of the part of `x` louder than the threshold, with a little quiet kept either side. */
export function audibleRange(x, rate = RATE, threshold = THRESHOLD) {
  let a = 0, b = x.length - 1
  while (a < x.length && Math.abs(x[a]) < threshold) a++
  if (a >= x.length) return null
  while (b > a && Math.abs(x[b]) < threshold) b--
  const pad = Math.round(KEEP * rate)
  return [Math.max(0, a - pad), Math.min(x.length, b + 1 + pad)]
}

/** The samples trimmed, cut at `maxSec` (with a fade) and brought up to PEAK. Null when silent. */
export function shapeSound(x, rate = RATE, maxSec = MAX_SEC) {
  const r = audibleRange(x, rate)
  if (!r) return null
  let out = x.slice(r[0], Math.min(r[1], r[0] + Math.round(maxSec * rate)))
  if (r[1] - r[0] > out.length) {
    const n = Math.min(out.length, Math.round(FADE * rate))
    for (let i = 0; i < n; i++) out[out.length - 1 - i] *= i / n
  }
  let max = 0
  for (const v of out) max = Math.max(max, Math.abs(v))
  if (max > 0) { const k = PEAK / max; out = Float32Array.from(out, v => v * k) }
  return out
}

/** 16-bit mono PCM WAV of `x` (-1..1) at `rate`. */
export function encodeWav(x, rate = RATE) {
  const data = x.length * 2
  const buf = new ArrayBuffer(44 + data)
  const v = new DataView(buf)
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + data, true); str(8, 'WAVE')
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, data, true)
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), true)
  return new Uint8Array(buf)
}

export async function decodeToMono(file, { Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext } = {}) {
  if (typeof Offline !== 'function') throw new SoundError('unreadable')
  const bytes = await file.arrayBuffer()
  let decoded
  try {
    const probe = new Offline(1, 1, RATE)
    decoded = await new Promise((resolve, reject) => {
      const p = probe.decodeAudioData(bytes.slice(0), resolve, reject)
      if (p && typeof p.then === 'function') p.then(resolve, reject)
    })
  } catch { throw new SoundError('unreadable') }
  if (!decoded || !(decoded.length > 0)) throw new SoundError('unreadable')
  const frames = Math.max(1, Math.ceil(Math.min(decoded.duration, MAX_SEC + 10) * RATE))
  const ctx = new Offline(1, frames, RATE)
  const src = ctx.createBufferSource()
  src.buffer = decoded
  src.connect(ctx.destination)
  src.start(0)
  const out = await ctx.startRendering()
  return out.getChannelData(0)
}

/**
 * A picked file → { media, blob, dur }. Throws SoundError.
 * `media` is what the profile remembers; `blob` is the WAV for this device.
 */
export async function ingestSoundFile(file, { decode = decodeToMono, maxSec = MAX_SEC } = {}) {
  if (!file) throw new SoundError('unreadable')
  if (file.size > RAW_MAX_MB * MB) throw new SoundError('too-large', { mb: RAW_MAX_MB })
  const mono = await decode(file)
  const shaped = shapeSound(mono, RATE, maxSec)
  if (!shaped) throw new SoundError('silent')
  const wav = encodeWav(shaped)
  const blob = new Blob([wav], { type: 'audio/wav' })
  const hash = await sha256(await blob.arrayBuffer())
  const dur = Math.round(shaped.length / RATE * 10) / 10
  const media = { kind: 'audio', hash, mime: 'audio/wav', size: blob.size, dur }
  return { media, blob, dur }
}
