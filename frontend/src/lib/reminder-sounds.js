// A sound for the workout-day reminder (Settings → Reminders → Sounds, Android app).
// Adapted from upstream's per-kind reminder channels. This fork has one reminder:
// the planned workout day. Check-ins, the gym-arrival reminder and the timer's
// built-in tones are not here.
//
//   S.reminderSounds = { workout? }, one of
//     { tone: 'none' }                 silent (the notification still shows)
//     { tone: 'u:<id>' }               a sound of one's own (lib/user-sounds.js)
//     { tone: 'sys', uri, name }       one of the phone's sounds
//   Absent means the phone's default notification sound.
//
// Android ties a notification's sound to a channel that cannot change, so each
// choice is its own channel (ReminderSoundPlugin.java). A sound of one's own is
// the WAV already kept on this device (lib/sound-store.js); it is copied into the
// app's files before the channel is made, because the system plays it while the
// app is closed. A phone sound picked here means nothing on another phone.
import { soundsOf } from './user-sounds.js'
import { t } from './i18n-core.js'

export const REMINDER_KINDS = ['workout']
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const OWN = /^u:[0-9a-f]{64}$/

/** What `kind` is set to, cleaned, or null for the phone's default. */
export function reminderSoundOf(S, kind) {
  if (!REMINDER_KINDS.includes(kind)) return null
  const v = isMap(S?.reminderSounds) ? S.reminderSounds[kind] : null
  if (!isMap(v) || typeof v.tone !== 'string') return null
  if (v.tone === 'none') return { tone: 'none' }
  if (v.tone === 'sys') return typeof v.uri === 'string' && /^(content|android\.resource|file):\/\//.test(v.uri) ? { tone: 'sys', uri: v.uri, name: String(v.name || '').slice(0, 80) } : null
  if (v.tone.startsWith('u:')) return soundsOf(S).some(e => 'u:' + e.id === v.tone) ? { tone: v.tone } : null
  return null
}

/** Sets `kind` on a store draft; null goes back to the phone's default. */
export function setReminderSound(s, kind, choice) {
  if (!REMINDER_KINDS.includes(kind)) return
  const map = { ...(isMap(s.reminderSounds) ? s.reminderSounds : {}) }
  const tone = choice?.tone
  if (!choice) delete map[kind]
  else if (tone === 'none' || (typeof tone === 'string' && tone.startsWith('u:'))) map[kind] = { tone }
  else if (tone === 'sys' && typeof choice.uri === 'string') map[kind] = { tone: 'sys', uri: choice.uri, name: choice.name || '' }
  else return
  if (Object.keys(map).length) s.reminderSounds = map
  else delete s.reminderSounds
}

const CHANNEL_COPY = {
  workout: () => [t('Workout day reminder'), t('Reminds you at this time on days that have a routine planned.')],
}

/**
 * What the native side needs for `kind`'s channel, or null for the phone's default.
 * A sound of one's own goes by its file's hash.
 */
export function channelSpec(S, kind) {
  const c = reminderSoundOf(S, kind)
  if (!c) return null
  const [name, description] = CHANNEL_COPY[kind]()
  if (c.tone.startsWith('u:')) {
    const own = soundsOf(S).find(e => 'u:' + e.id === c.tone)
    if (!OWN.test('u:' + (own?.m?.hash || ''))) return null
    return { kind, tone: 'u:' + own.m.hash, name, description }
  }
  return { kind, tone: c.tone, ...(c.tone === 'sys' ? { uri: c.uri } : {}), name, description }
}

// Copies the WAV out of this device's sound store into the app's files, where the
// notification channel can read it. Tests replace it.
let placeOwn = async hash => {
  const { soundStore } = await import('./sound-store.js')
  const blob = await soundStore.get(hash)
  if (!blob) throw new Error('no file')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  const { Filesystem, Directory } = await import('@capacitor/filesystem')
  await Filesystem.mkdir({ path: 'reminder-sounds', directory: Directory.Data, recursive: true }).catch(() => {})
  await Filesystem.writeFile({ path: 'reminder-sounds/u-' + hash + '.wav', data: btoa(bin), directory: Directory.Data })
}
/** Test seam: where a sound of one's own is written for the notification. */
export function _setOwnFileWriter(fn) { placeOwn = fn }

let pluginP = null
const plugin = () => pluginP || (pluginP = (async () => {
  const { Capacitor, registerPlugin } = await import('@capacitor/core')
  if (Capacitor.getPlatform() !== 'android') return null
  return { ReminderSound: registerPlugin('ReminderSound') }
})().catch(() => null))

/** Whether this phone can give the reminder its own sound (the Android app). */
export async function reminderSoundsBuilt() {
  return !!(await plugin())
}

const made = new Map()
let lastByKind = {}

/**
 * The channel id `kind`'s notifications go on, or null for the default one.
 * Makes the channel the first time; back on the default, takes ours away.
 */
export async function reminderChannel(S, kind) {
  const p = await plugin()
  if (!p) return null
  const spec = channelSpec(S, kind)
  const key = spec ? JSON.stringify(spec) : null
  try {
    if (!spec) {
      if (lastByKind[kind] !== null) { lastByKind[kind] = null; await p.ReminderSound.reset({ kind }) }
      return null
    }
    if (spec.tone.startsWith('u:')) await placeOwn(spec.tone.slice(2))
    lastByKind[kind] = key
    if (made.has(key)) return made.get(key)
    const r = await p.ReminderSound.channel(spec)
    const id = typeof r?.channelId === 'string' && r.channelId ? r.channelId : null
    made.set(key, id)
    return id
  } catch {
    return null
  }
}

/** Android's sound picker: { uri, name } or null when nothing was picked. */
export async function pickPhoneSound(current = null) {
  const p = await plugin()
  if (!p) return null
  try {
    const r = await p.ReminderSound.pick(current ? { uri: current } : {})
    return r?.uri ? { uri: r.uri, name: r.title || '' } : null
  } catch { return null }
}

/** Plays one of the phone's sounds once (null: the default notification sound). */
export async function previewPhoneSound(uri = null) {
  const p = await plugin()
  if (!p) return
  try { await p.ReminderSound.preview(uri ? { uri } : {}) } catch { /* the sound is gone */ }
}

export function _resetReminderSounds() { pluginP = null; made.clear(); lastByKind = {} }
