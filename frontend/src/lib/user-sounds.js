// Sounds of one's own for the end of a rest.
//
//   S.sounds = [{ id, name, m }]   m: { kind: 'audio', hash, mime, size, dur }
//   S.restSound                    'u:<id>' when one of them ends the rest; absent means the usual beeps
//
// The file itself lives in lib/sound-store.js. A missing file, or a choice this build
// does not know, plays the usual three beeps. A timed hold uses the same sound.

export const SOUNDS_MAX = 8
export const NAME_MAX = 40
const HASH = /^[0-9a-f]{64}$/
const TONE_RE = /^u:[0-9a-f]{64}$/

const cleanName = n => String(n ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX)

function audioRef(m) {
  if (!m || typeof m !== 'object' || m.kind !== 'audio' || !HASH.test(m.hash || '')) return null
  const dur = Number(m.dur)
  return { kind: 'audio', hash: m.hash, mime: 'audio/wav', size: Number(m.size) || 0, dur: Number.isFinite(dur) ? dur : null }
}

/** The profile's own sounds as they may be used: each with a usable WAV ref, ids unique, at most eight. */
export function soundsOf(S) {
  const out = []
  const seen = new Set()
  for (const e of Array.isArray(S?.sounds) ? S.sounds : []) {
    // A clip for a spoken-cue moment (lib/voice-clips.js) lives in the same list, and is not a rest sound.
    if (!e || typeof e !== 'object' || typeof e.voice === 'string' || typeof e.id !== 'string' || !e.id || seen.has(e.id)) continue
    const m = audioRef(e.m)
    if (!m) continue
    seen.add(e.id)
    out.push({ id: e.id, name: cleanName(e.name) || 'Sound', m })
    if (out.length >= SOUNDS_MAX) break
  }
  return out
}

export const nameFromFile = name => cleanName(String(name || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_-]+/g, ' ')) || 'Sound'

export function addSound(s, { name, m }, id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)) {
  const list = Array.isArray(s.sounds) ? s.sounds : []
  if (soundsOf(s).length >= SOUNDS_MAX) return null
  const ref = audioRef(m)
  if (!ref) return null
  s.sounds = [...list, { id, name: cleanName(name) || 'Sound', m: ref }]
  return id
}

export function removeSound(s, id) {
  s.sounds = (Array.isArray(s.sounds) ? s.sounds : []).filter(e => e?.id !== id)
  if (s.restSound === 'u:' + id) delete s.restSound
  // A reminder that rang with it goes back to the phone's default (lib/reminder-sounds.js).
  if (s.reminderSounds && typeof s.reminderSounds === 'object') {
    const left = Object.fromEntries(Object.entries(s.reminderSounds).filter(([, v]) => v?.tone !== 'u:' + id))
    if (Object.keys(left).length) s.reminderSounds = left
    else delete s.reminderSounds
  }
}

/** What ends the rest: 'u:<id>' or '' for the usual beeps. A missing sound falls back. */
export function slotChoice(S) {
  const raw = S?.restSound
  if (typeof raw === 'string' && raw.startsWith('u:') && soundsOf(S).some(e => 'u:' + e.id === raw)) return raw
  return ''
}

export function setSlot(s, value) {
  if (!value) { delete s.restSound; return }
  s.restSound = value
}

export function slotSound(S) {
  const c = slotChoice(S)
  return c.startsWith('u:') ? soundsOf(S).find(e => 'u:' + e.id === c) || null : null
}

/** What the timer plays: 'u:<sha-256>', or '' for the usual beeps. */
export function toneFor(S) {
  const own = slotSound(S)
  return own ? 'u:' + own.m.hash : ''
}

export const isUserTone = tone => typeof tone === 'string' && TONE_RE.test(tone)
