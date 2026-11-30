// Your own streak flame (Settings → Appearance → Streak flame): one of the app's icons or any
// emoji, in place of the drawn flame. Stored as S.flameIcon, missing means the ordinary flame.
//   { k: 'icon', v: '<Icon name>', c: '#rrggbb' }
//   { k: 'emoji', v: '<one emoji>', c: '#rrggbb' }
// `c` is the symbol's colour. The glow around it is worked out from that colour for light and
// dark (tintsFor). An emoji's colour is sampled on the device that picked it and stored with it.
// The home-screen widgets keep their own orange flame and do not read this.

export const FLAME_DEFAULT = '#ff8a1f'

export const FLAME_CHOICES = [
  { v: 'flame', c: FLAME_DEFAULT, def: true },
  { v: 'bolt', c: '#ffc93c' },
  { v: 'starFill', c: '#ffd60a' },
  { v: 'heart', c: '#ff375f' },
  { v: 'rocket', c: '#0a84ff' },
  { v: 'crown', c: '#f5b301' },
  { v: 'trophy', c: '#ffb020' },
  { v: 'sun', c: '#ff9f0a' },
  { v: 'dumbbell', c: '#30d158' },
  { v: 'kettlebell', c: '#bf5af2' },
]

export const EMOJI_IDEAS = ['🔥', '⚡️', '🌟', '💪', '🚀', '❤️', '🏆', '🌶️']

const HEX = /^#[0-9a-f]{6}$/i
const PICTO = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u

/** The first emoji in what was typed or pasted, or '' when there is none. */
export function firstEmoji (text) {
  const s = String(text ?? '').trim()
  if (!s) return ''
  const parts = typeof Intl !== 'undefined' && Intl.Segmenter
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map(x => x.segment)
    : Array.from(s)
  for (const g of parts) if (PICTO.test(g) && g.length <= 16) return g
  return ''
}

/** A stored flame, cleaned, or null for the ordinary flame. */
export function iconChoice (S) {
  const v = S?.flameIcon
  if (!v || typeof v !== 'object' || typeof v.v !== 'string') return null
  if (v.k === 'icon') {
    const ch = FLAME_CHOICES.find(x => x.v === v.v)
    if (!ch || ch.def) return null
    return { k: 'icon', v: ch.v, c: ch.c }
  }
  if (v.k === 'emoji') {
    const e = firstEmoji(v.v)
    if (!e || e !== v.v) return null
    return { k: 'emoji', v: e, c: HEX.test(v.c) ? v.c.toLowerCase() : FLAME_DEFAULT }
  }
  return null
}

const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const toHex = rgb => '#' + rgb.map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('')
const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
export const luminance = rgb => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
export function contrast (a, b) {
  const x = luminance(typeof a === 'string' ? toRgb(a) : a), y = luminance(typeof b === 'string' ? toRgb(b) : b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
function rgbToHsl ([r, g, b]) {
  r /= 255; g /= 255; b /= 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
  if (mx === mn) return [0, 0, l]
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
function hslToRgb ([h, s, l]) {
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [f(0) * 255, f(8) * 255, f(4) * 255]
}

const CARD = { dark: '#1c1c1e', light: '#ffffff' }
const INK_MIN = 3

/** The colour moved just far enough to stay readable on that theme's card. */
export function inkFor (hex, theme) {
  const base = HEX.test(hex) ? hex : FLAME_DEFAULT
  const card = CARD[theme === 'light' ? 'light' : 'dark']
  let [h, s, l] = rgbToHsl(toRgb(base))
  const step = theme === 'light' ? -0.02 : 0.02
  let rgb = toRgb(base)
  for (let i = 0; i < 60 && contrast(rgb, card) < INK_MIN; i++) {
    l = Math.max(0, Math.min(1, l + step))
    rgb = hslToRgb([h, s, l])
  }
  return toHex(rgb)
}

/** Ink, a wash and a glow for one colour, in both themes. */
export function tintsFor (hex) {
  const out = {}
  for (const theme of ['dark', 'light']) {
    const ink = inkFor(hex, theme)
    const [r, g, b] = toRgb(ink)
    out[theme] = {
      ink,
      soft: `rgba(${r},${g},${b},${theme === 'light' ? 0.12 : 0.16})`,
      glow: `rgba(${r},${g},${b},${theme === 'light' ? 0.22 : 0.3})`,
    }
  }
  return out
}

/** The stylesheet that replaces the flame's glow, or '' while the ordinary flame is on. */
export function tintCss (S) {
  const f = iconChoice(S)
  if (!f) return ''
  const t = tintsFor(f.c)
  const line = th => `--streak-ink:${t[th].ink};--flame-soft:${t[th].soft};--flame-glow:${t[th].glow};--flame-own:${f.c}`
  return `:root:not([data-theme="light"]){${line('dark')}}\n:root[data-theme="light"]{${line('light')}}`
}

/** The most common saturated hue in an RGBA buffer, or null when it is empty. */
export function dominantColor (px) {
  const buckets = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }))
  let grey = { w: 0, r: 0, g: 0, b: 0 }
  for (let i = 0; i + 3 < px.length; i += 4) {
    const a = px[i + 3] / 255
    if (a < 0.5) continue
    const rgb = [px[i], px[i + 1], px[i + 2]]
    const [h, s, l] = rgbToHsl(rgb)
    const sat = l < 0.08 || l > 0.95 ? 0 : s
    const into = sat < 0.18 ? grey : buckets[Math.floor(h / 30) % 12]
    const w = sat < 0.18 ? a : a * sat
    into.w += w; into.r += rgb[0] * w; into.g += rgb[1] * w; into.b += rgb[2] * w
  }
  const top = buckets.reduce((m, b) => (b.w > m.w ? b : m), { w: 0 })
  const pick = top.w > 0 && top.w >= grey.w * 0.15 ? top : grey
  if (!pick.w) return null
  return toHex([pick.r / pick.w, pick.g / pick.w, pick.b / pick.w])
}

export function sampleEmojiColor (emoji, makeCanvas = defaultCanvas) {
  const e = firstEmoji(emoji)
  if (!e) return null
  let px
  try {
    const cv = makeCanvas(40)
    const ctx = cv && cv.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.clearRect(0, 0, 40, 40)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.font = '32px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
    ctx.fillText(e, 20, 22)
    px = ctx.getImageData(0, 0, 40, 40).data
  } catch { return null }
  return dominantColor(px)
}
const defaultCanvas = size => {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas'); c.width = size; c.height = size; return c
}

/** What S.flameIcon becomes for a pick. The ordinary flame is stored as nothing. */
export function pickValue (pick, sample = sampleEmojiColor) {
  if (!pick) return null
  if (pick.k === 'icon') {
    const ch = FLAME_CHOICES.find(x => x.v === pick.v)
    return !ch || ch.def ? null : { k: 'icon', v: ch.v, c: ch.c }
  }
  const e = firstEmoji(pick.v)
  if (!e) return null
  return { k: 'emoji', v: e, c: sample(e) || FLAME_DEFAULT }
}
