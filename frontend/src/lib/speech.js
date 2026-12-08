// The voice behind spoken timer cues (lib/spoken-cues.js).
//
// A browser uses the Web Speech API. The Android app has no speechSynthesis in its WebView,
// so it hands the line to the phone's own voice (SpeechPlugin), which asks music to turn down
// for a moment and then lets it back up. Neither pauses other audio.
import { MOBILE } from './mobile.js'
import { dateLocale } from './i18n-core.js'

const SPEECH_RATES = { slow: 0.8, normal: 1, fast: 1.25 }

/** The speed a profile speaks at (1 is normal). The old Slow/Normal/Fast field still counts. */
export const voiceOpts = S => ({
  rate: SPEECH_RATES[S?.speechRate] || 1,
  pitch: 1,
  voice: '',
})

export const speechLang = (loc = dateLocale()) => String(loc || 'en-GB').split('-u-')[0]

const webSpeech = () => (typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function'
  ? window.speechSynthesis : null)

/** Whether this device can say a line. The phone app can; a browser can when it has a voice. */
export const speechSupported = () => MOBILE || !!webSpeech()

async function speakNative(text, { rate = 1, pitch = 1, queue = true } = {}) {
  const { registerPlugin } = await import('@capacitor/core')
  const Speech = registerPlugin('Speech')
  await Speech.speak({ text, lang: speechLang(), rate, pitch, flush: queue === false })
  return true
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
    u.lang = speechLang()
    u.rate = opts.rate > 0 ? opts.rate : 1
    u.pitch = opts.pitch > 0 ? opts.pitch : 1
    synth.speak(u)
    return Promise.resolve(true)
  } catch {
    return Promise.resolve(false)
  }
}
