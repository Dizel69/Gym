// The voice behind spoken timer cues (lib/spoken-cues.js).
//
// A browser uses the Web Speech API. The Android app has no speechSynthesis in its WebView,
// so it hands the line to the phone's own voice (SpeechPlugin), which asks music to turn down
// for a moment and then lets it back up. Neither pauses other audio.
//
// The voice (Settings → Timer alerts → Voice) is one of this device's voices for the app
// language, or the system default. Voices differ per device, so the pick stays on this
// device (VOICE_KEY) and is never synced. A missing voice falls back to the default.
// Speed and pitch are numbers in S (speechRateN, speechPitch, 0.5 to 2, 1 is normal) and
// sync with the profile. `speechRate` (slow, normal, fast) is still written for an older app.
import { MOBILE } from './mobile.js'
import { dateLocale } from './i18n-core.js'

export const SPEECH_RATES = { slow: 0.8, normal: 1, fast: 1.25 }
export const speechRateOf = S => (S?.speechRate in SPEECH_RATES ? S.speechRate : 'normal')
export const SPEECH_MIN = 0.5
export const SPEECH_MAX = 2
const clampSpeech = n => Math.round(Math.min(SPEECH_MAX, Math.max(SPEECH_MIN, n)) * 100) / 100
const okNum = v => typeof v === 'number' && Number.isFinite(v)

/** The speed a profile speaks at, as a number (1 is normal). The old Slow/Normal/Fast field still counts. */
export const speechRateNum = S => (okNum(S?.speechRateN) ? clampSpeech(S.speechRateN) : SPEECH_RATES[speechRateOf(S)])
/** The pitch a profile speaks at (1 is normal). */
export const speechPitchNum = S => (okNum(S?.speechPitch) ? clampSpeech(S.speechPitch) : 1)

/** Sets the speed on a store draft, and the old Slow/Normal/Fast field an older app reads. */
export function setSpeechRate(s, n) {
  if (!okNum(n)) return
  s.speechRateN = clampSpeech(n)
  s.speechRate = s.speechRateN < 0.9 ? 'slow' : s.speechRateN > 1.12 ? 'fast' : 'normal'
}
export function setSpeechPitch(s, n) { if (okNum(n)) s.speechPitch = clampSpeech(n) }

const VOICE_KEY = 'og_speech_voice'
/** The voice picked on this device ('' for the system's default). */
export function pickedVoice() {
  try { return String(localStorage.getItem(VOICE_KEY) || '') } catch { return '' }
}
export function setPickedVoice(id) {
  try { if (id) localStorage.setItem(VOICE_KEY, String(id)); else localStorage.removeItem(VOICE_KEY) } catch { /* private mode: the default voice */ }
}

/** What speak() needs from a profile: { rate, pitch, voice }. */
export const voiceOpts = S => ({ rate: speechRateNum(S), pitch: speechPitchNum(S), voice: pickedVoice() })

export const speechLang = (loc = dateLocale()) => String(loc || 'en-GB').split('-u-')[0]

const webSpeech = () => (typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function'
  ? window.speechSynthesis : null)

/** Whether this device can say a line. The phone app can; a browser can when it has a voice. */
export const speechSupported = () => MOBILE || !!webSpeech()

const normLang = l => String(l || '').replace('_', '-').toLowerCase()
/** Whether a voice (`lang` as the engine gives it) speaks `lang`: the same language, any region. */
export const voiceSpeaks = (vLang, lang) => {
  const a = normLang(vLang), b = normLang(lang)
  if (!a || !b) return false
  return a === b || a.split('-')[0] === b.split('-')[0]
}

function voiceFor(synth, lang, picked = '') {
  let voices = []
  try { voices = synth.getVoices() || [] } catch { return null }
  if (picked) {
    const own = voices.find(v => v.voiceURI === picked || v.name === picked)
    if (own && voiceSpeaks(own.lang, lang)) return own
  }
  const base = lang.split('-')[0].toLowerCase()
  const exact = voices.filter(v => (v.lang || '').toLowerCase().replace('_', '-') === lang.toLowerCase())
  const same = exact.length ? exact : voices.filter(v => (v.lang || '').toLowerCase().startsWith(base))
  return same.find(v => v.default) || same.find(v => v.localService) || same[0] || null
}

async function speechPlugin() {
  const { registerPlugin } = await import('@capacitor/core')
  return registerPlugin('Speech')
}

async function speakNative(text, { rate = 1, pitch = 1, voice = '', queue = true } = {}) {
  const Speech = await speechPlugin()
  await Speech.speak({ text, lang: speechLang(), rate, pitch, voice: voice || '', flush: queue === false })
  return true
}

async function voicesNative() {
  if (!MOBILE) return null
  try {
    const Speech = await speechPlugin()
    const res = await Speech.voices()
    return Array.isArray(res?.voices) ? res.voices : null
  } catch { return null }
}

async function hushNative() {
  if (!MOBILE) return
  try { await (await speechPlugin()).hush() } catch { /* nothing to stop */ }
}

/** Say `text`. `queue: false` cuts off whatever is still being said. Resolves false when it cannot. */
export function speak(text, opts = {}) {
  if (!text) return Promise.resolve(false)
  if (MOBILE) return speakNative(text, opts).catch(() => false)
  const synth = webSpeech()
  if (!synth) return Promise.resolve(false)
  try {
    if (opts.queue === false) synth.cancel()
    const u = new SpeechSynthesisUtterance(String(text))
    const lang = speechLang()
    u.lang = lang
    u.rate = opts.rate > 0 ? opts.rate : 1
    u.pitch = opts.pitch > 0 ? opts.pitch : 1
    const v = voiceFor(synth, lang, opts.voice || '')
    if (v) u.voice = v
    synth.speak(u)
    return Promise.resolve(true)
  } catch {
    return Promise.resolve(false)
  }
}

function webVoices(synth, wait = 1500) {
  let now = []
  try { now = synth.getVoices() || [] } catch { return Promise.resolve([]) }
  if (now.length || typeof synth.addEventListener !== 'function') return Promise.resolve(now)
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); try { synth.removeEventListener('voiceschanged', done) } catch { /* */ } try { resolve(synth.getVoices() || []) } catch { resolve([]) } }
    const timer = setTimeout(done, wait)
    synth.addEventListener('voiceschanged', done)
  })
}

const regionName = (tag, ui) => {
  const region = String(tag || '').split(/[-_]/)[1]
  if (!region || !/^[a-z]{2}$|^\d{3}$/i.test(region)) return ''
  try { return new Intl.DisplayNames([ui || 'en'], { type: 'region' }).of(region.toUpperCase()) || '' } catch { return region.toUpperCase() }
}

/**
 * A voice's name as the picker shows it. Android names its voices by code ("en-us-x-nfh-local"):
 * those read as the region and the code. A real name stays.
 */
export function voiceLabel(v, ui = speechLang()) {
  const name = String(v?.name || v?.id || '')
  const code = /^([a-z]{2,3})[-_]([a-z0-9]{2,4})[-_]x[-_]([a-z0-9]+)(?:[-_](?:local|network))?$/i.exec(name)
  if (code) return [regionName(name, ui), code[3].toUpperCase()].filter(Boolean).join(' · ')
  if (/^[a-z]{2,3}[-_][a-z0-9]{2,4}[-_]language$/i.test(name)) return regionName(name, ui) || name
  return name
}

/**
 * The voices this device has for `lang`, as [{ id, name, lang, online }], exact region first.
 * The phone's own list in the app, the browser's elsewhere.
 */
export async function listVoices({ lang = speechLang() } = {}) {
  let raw = []
  if (MOBILE) raw = (await voicesNative()) || []
  if (!raw.length) {
    const synth = webSpeech()
    if (synth) raw = (await webVoices(synth)).map(v => ({ id: v.voiceURI || v.name, name: v.name, lang: v.lang, online: v.localService === false }))
  }
  const seen = new Set()
  const out = []
  for (const v of raw) {
    if (!v || typeof v.id !== 'string' || !v.id || seen.has(v.id)) continue
    if (!voiceSpeaks(v.lang, lang)) continue
    seen.add(v.id)
    const quality = v.quality === 'enhanced' || v.quality === 'premium' ? v.quality : null
    out.push({ id: v.id, name: String(v.name || v.id), lang: String(v.lang || ''), online: v.online === true, ...(quality ? { quality } : {}) })
  }
  const exact = v => (normLang(v.lang) === normLang(lang) ? 0 : 1)
  return out.sort((a, b) => exact(a) - exact(b) || a.name.localeCompare(b.name))
}

/** Stops speaking, and drops what was still waiting to be said. */
export function hush() {
  hushNative()
  try { webSpeech()?.cancel() } catch { /* nothing to stop */ }
}
