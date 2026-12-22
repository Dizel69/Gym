// Voice clips of one's own (Settings → Timer alerts → Voice): a recording or a file per
// moment of the spoken cues (lib/voice-styles.js MOMENTS), played instead of that moment's line.
//
// They live in the same list as rest sounds, S.sounds, with the moment in `voice`:
//   { id, name, m, voice: 'restOver' }
// soundsOf leaves them out, so they are not rest-sound slots and do not count toward the
// eight rest sounds. The WAV stays on this device (lib/sound-store.js). It is not uploaded
// and it does not travel to another phone.
//
// The same ingest as a rest sound (lib/sound-ingest.js), cut at CLIP_SEC, at most
// CLIPS_PER_MOMENT per moment, one picked at random each time.
import { MOMENTS } from './voice-styles.js'

export const CLIPS_PER_MOMENT = 3
export const CLIP_SEC = 10
const NAME_MAX = 40
const HASH = /^[0-9a-f]{64}$/
const cleanName = n => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)

function audioRef(m) {
  if (!m || typeof m !== 'object' || m.kind !== 'audio' || !HASH.test(m.hash || '')) return null
  const dur = Number(m.dur)
  return { kind: 'audio', hash: m.hash, mime: 'audio/wav', size: Number(m.size) || 0, dur: Number.isFinite(dur) ? dur : null }
}

/** A moment's clips as they may be played: { id, name, m } with a usable audio ref. */
export function voiceClipsOf(S, moment) {
  if (!MOMENTS.includes(moment)) return []
  const out = []
  const seen = new Set()
  for (const e of Array.isArray(S?.sounds) ? S.sounds : []) {
    if (!e || typeof e !== 'object' || e.voice !== moment || typeof e.id !== 'string' || !e.id || seen.has(e.id)) continue
    const m = audioRef(e.m)
    if (!m) continue
    seen.add(e.id)
    out.push({ id: e.id, name: cleanName(e.name) || 'Clip', m })
    if (out.length >= CLIPS_PER_MOMENT) break
  }
  return out
}

/** Every voice clip of the profile, all moments. */
export const allVoiceClips = S => MOMENTS.flatMap(m => voiceClipsOf(S, m))

/** Whether a WAV hash is still named by a rest sound or a voice clip. */
export function wavStillUsed(S, hash) {
  if (!hash) return false
  return allVoiceClips(S).some(c => c.m.hash === hash)
}

/** Adds a clip to a store draft; its id, or null when the moment has its CLIPS_PER_MOMENT already. */
export function addVoiceClip(s, moment, { name, m }, id = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)) {
  if (!MOMENTS.includes(moment) || voiceClipsOf(s, moment).length >= CLIPS_PER_MOMENT) return null
  const ref = audioRef(m)
  if (!ref) return null
  s.sounds = [...(Array.isArray(s.sounds) ? s.sounds : []), { id, name: cleanName(name) || 'Clip', m: ref, voice: moment }]
  return id
}

export function removeVoiceClip(s, id) {
  s.sounds = (Array.isArray(s.sounds) ? s.sounds : []).filter(e => !(e?.id === id && typeof e.voice === 'string'))
}

/** One of a moment's clips at random; null when it has none. */
export function pickClip(S, moment, rnd = Math.random) {
  const list = voiceClipsOf(S, moment)
  if (!list.length) return null
  return list[Math.min(list.length - 1, Math.floor(rnd() * list.length))]
}
