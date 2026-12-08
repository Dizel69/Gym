// Spoken cues (Settings → Timer alerts, off until turned on): the timer says what it knows,
// so the phone can stay in a pocket while the screen is on.
//
//   rest starts      the next set: "Set 3, 80 kilos, 8 reps" (the exercise's name first when
//                    the next set belongs to another exercise)
//   10 s to go       "10 seconds" (rests of 20 seconds or more)
//   rest over        "Rest is over"
//   timed holds      "3", "2", "1", "Go!" through the count-in, and "3", "2", "1" at the end
//
// In the app's language, through lib/speech.js. Only while a workout runs and the page is on
// screen. A locked phone keeps the end tone and the notification it already had.
import { isWarmupRow, isSideSet } from './workout-model.js'
import { modeOf, supersetUnits } from './history.js'
import { fmtNum } from './format.js'
import { t, getLang, exerciseNameFor } from './i18n-core.js'
import { EXIDX } from './exercises.js'
import { speak, voiceOpts } from './speech.js'

/** Whether cues are on for this profile, and a workout is running. */
export const cuesOn = S => S?.spokenCues === true && !!S?.active

function setNumber(sets, i) {
  const warm = isWarmupRow(sets[i])
  const n = sets.slice(0, i + 1).filter(x => isWarmupRow(x) === warm).length
  return isSideSet(sets[i]) ? Math.ceil(n / 2) : n
}

const notDone = s => !!s && !(isSideSet(s) ? s.sides.L.done && s.sides.R.done : s.done)

/** The set that comes after a rest started by entry `forIdx`. `{ idx, i }` or null. */
export function nextSetAfter(active, forIdx) {
  const entries = active?.entries || []
  if (!entries.length) return null
  const firstOpen = idx => {
    const i = (entries[idx]?.sets || []).findIndex(notDone)
    return i >= 0 ? { idx, i } : null
  }
  const at = Number.isInteger(forIdx) && forIdx >= 0 && forIdx < entries.length ? forIdx : (active.cur || 0)
  const unit = supersetUnits(entries).find(u => u.includes(at)) || [at]
  if (unit.length > 1) {
    const k = unit.indexOf(at)
    for (let j = 1; j <= unit.length; j++) {
      const hit = firstOpen(unit[(k + j) % unit.length])
      if (hit) return hit
    }
  } else {
    const hit = firstOpen(at)
    if (hit) return hit
  }
  for (let j = 1; j < entries.length; j++) {
    const hit = firstOpen((at + j) % entries.length)
    if (hit) return hit
  }
  return null
}

// Russian needs three forms. English is one against the rest, and the "few" key is that rest.
function ruForm(n) {
  const n10 = Math.abs(Math.trunc(n)) % 10
  const n100 = Math.abs(Math.trunc(n)) % 100
  if (n10 === 1 && n100 !== 11) return 'one'
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return 'few'
  return 'many'
}
function countWord(n, one, few, many) {
  const shown = fmtNum(n)
  if (getLang() === 'ru') {
    const form = ruForm(n)
    return t(form === 'one' ? one : form === 'few' ? few : many, shown)
  }
  return t(Math.abs(n) === 1 ? one : few, shown)
}

const weightWords = (w, unit) => (unit === 'lb'
  ? countWord(w, '{0} pound', '{0} pounds', '{0} pounds many')
  : countWord(w, '{0} kilo', '{0} kilos', '{0} kilograms'))

/** What to say for set `i` of `entry`. `name` goes first when the set is another exercise's. */
export function setCueText(S, entry, i, { name = null } = {}) {
  const s = entry?.sets?.[i]
  if (!s) return ''
  const unit = S?.unit === 'lb' ? 'lb' : 'kg'
  const mode = modeOf({ ...(entry.target || {}), id: entry.id })
  const parts = [isWarmupRow(s) ? t('Warm-up') : t('Set {0}', setNumber(entry.sets, i))]
  const w = Number(s.w) || 0
  if (mode === 'cardio') {
    const min = Number(s.min) || 0
    if (min > 0) parts.push(countWord(min, '{0} minute', '{0} minutes', '{0} minutes many'))
  } else if (mode === 'time') {
    if (w > 0) parts.push(weightWords(w, unit))
    const sec = Number(s.sec ?? entry.target?.sec) || 0
    if (sec > 0) parts.push(countWord(sec, '{0} second', '{0} seconds', '{0} seconds many'))
  } else if (isSideSet(s)) {
    if (w > 0) parts.push(weightWords(w, unit))
    const r = Number(s.sides?.L?.r) || 0
    if (r > 0) parts.push(countWord(r, '{0} rep per side', '{0} reps per side', '{0} reps per side many'))
  } else {
    if (w > 0) parts.push(weightWords(w, unit))
    const r = Number(s.r) || 0
    if (r > 0) parts.push(countWord(r, '{0} rep', '{0} reps', '{0} reps many'))
  }
  const line = parts.join(', ')
  return name ? `${name}. ${line}` : line
}

/** The line said when a rest starts after a set of entry `forIdx`, or '' when nothing is left. */
export function restStartText(S, forIdx) {
  const next = nextSetAfter(S?.active, forIdx)
  if (!next) return ''
  const entry = S.active.entries[next.idx]
  const other = next.idx !== forIdx
  const ex = EXIDX[entry.id]
  const name = other ? ((ex ? exerciseNameFor(ex) : (entry.n || '')) || null) : null
  return setCueText(S, entry, next.i, { name })
}

/** The line the Settings row says when tried. */
export const sampleCue = (unit = 'kg') => [t('Set {0}', 3), weightWords(unit === 'lb' ? 185 : 80, unit), countWord(8, '{0} rep', '{0} reps', '{0} reps many')].join(', ')

let readStore = null
/** useUI hands over how to read the profile. */
export function bindCueState(get) { readStore = get }

const live = () => {
  const S = readStore?.()
  return cuesOn(S) && !(typeof document !== 'undefined' && document.hidden) ? S : null
}

// Heard even when the end-of-rest beep is off: spoken cues are their own switch.
const say = (S, text, opts = {}) => {
  if (!text) return
  speak(text, { ...voiceOpts(S), onSilent: true, ...opts }).catch?.(() => {})
}

export const cues = {
  /** A rest began after a set of entry `forIdx`: say the next set. */
  restStarted(forIdx) {
    const S = live()
    if (!S) return
    say(S, restStartText(S, forIdx))
  },
  /** 10 s before the end, once, on rests long enough for it to help. */
  restLeft(left, total) {
    if (left === 10 && total >= 20) {
      const S = live()
      if (S) say(S, t('10 seconds'))
    }
  },
  /** The rest ran out on screen. */
  restOver() {
    const S = live()
    if (S) say(S, t('Rest is over'))
  },
  /** A count-in or the end of a hold: a number, cutting off whatever is still being said. */
  count(n) {
    if (n >= 1 && n <= 3) {
      const S = live()
      if (S) say(S, String(n), { queue: false })
    }
  },
  /** The count-in is over and the hold begins. */
  go() {
    const S = live()
    if (S) say(S, t('Go!'), { queue: false })
  },
}
