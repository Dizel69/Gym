import { create } from 'zustand'
import { uid } from '../lib/format.js'
import { beep, vibrate, restEnd } from '../lib/sound.js'
import { api } from '../lib/api.js'
import { t } from '../lib/i18n.js'
import { armRestPush, deviceId } from '../lib/push.js'
import { MOBILE, cancelRestNotification, scheduleRestNotification } from '../lib/mobile.js'
import { useStore } from './useStore.js'
import { cues, bindCueState } from '../lib/spoken-cues.js'

// Fire-and-forget: lets the server push a "rest over" alert if this tab gets suspended
// before the local timer completes. No-ops for guests / offline. The device id keeps the
// timer this browser's own: a desktop tab finishing its rest on screen used to cancel the
// alert the phone in the gym was waiting for, because the server held one timer per account.
// The Android app has no Web Push; it schedules a local notification instead.
const pushRestTimer = sec => { if (!MOBILE && useStore.getState().user) armRestPush(sec) }
const cancelPushRestTimer = () => { if (useStore.getState().user) api('/api/push/rest-timer/cancel', { method: 'POST', body: JSON.stringify({ deviceId: deviceId() }) }).catch(() => {}) }

const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window

// Set the moment the tab goes hidden, never cleared here — timerTick/workTick read and
// clear it themselves once they're running visible again. Lets a completion tick tell
// "the countdown hit zero while the app was actually open" from "it hit zero while
// backgrounded/closed and we're only just catching up now that it's open again" — the
// latter must skip beep/vibrate/flash/toast and rely solely on the push notification.
let pageHiddenAt = null
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) pageHiddenAt = Date.now() })
}

// The Push switch in Settings is the one place a granted permission is turned back off.
// "On" means this browser holds a push subscription (issue #239): a rest must not notify,
// and must not re-subscribe, while that switch is off. Asking is allowed only while the
// permission has never been decided, so the first rest can turn the alert on.
const restAlertsOn = async reg => {
  if (Notification.permission !== 'granted') return false
  try { return !!(await reg?.pushManager?.getSubscription?.()) } catch { return false }
}

const maybeRestNotification = async () => {
  if (!notificationsSupported()) return
  if (!document.hidden && document.visibilityState !== 'hidden') return
  try {
    const reg = await navigator.serviceWorker?.getRegistration?.()
    if (!(await restAlertsOn(reg))) return
    // Same tag as the server's push (api/push-messages.js): whichever lands second replaces the
    // first instead of stacking a second banner. No body — it only repeated the title.
    // Android Chrome forbids the Notification constructor (Illegal constructor) - the
    // service-worker registration path is the one that actually pops there.
    const opts = { tag: 'rest-timer', icon: 'icon-512.png' }
    if (reg?.showNotification) { reg.showNotification(t('Rest over — next set!'), opts); return }
    new Notification(t('Rest over — next set!'), opts)
  } catch {
    // Intentionally ignore: notification APIs vary by browser and policy in edge cases.
  }
}

let toastTm = null
let timerInt = null
let timerTick = null
let workInt = null
let workTick = null
let workDone = null
let restDone = null
let countInt = null
let countTick = null
let countGo = null

export const useUI = create((set, get) => ({
  sheets: [],          // { id, render:(close)=>JSX, kind:'sheet'|'center', locked }
  toastMsg: '',
  toastAction: null,   // { label, run } while a toast offers Undo
  countIn: null,       // 3, 2, 1 before a hold that starts itself — { left, total, endsAt, label }
  timer: null,         // rest countdown between sets — { left, total, endsAt, forIdx }
                       // forIdx: index of the active entry whose set started the rest (undefined when unknown)
  work: null,          // work countdown DURING a timed set (issue #16) — { left, total, endsAt, label }
  timerFlashId: 0,     // changing the id retriggers the theme-blink visual alert

  flashTimer() {
    if (!useStore.getState().S.timerFlash) return
    set(s => ({ timerFlashId: s.timerFlashId + 1 }))
  },

  openSheet(render, { kind = 'sheet', locked = false } = {}) {
    const id = uid()
    set(s => ({ sheets: [...s.sheets, { id, render, kind, locked }] }))
    const close = () => get().closeSheet(id)
    return { id, close, lock: v => set(s => ({ sheets: s.sheets.map(x => x.id === id ? { ...x, locked: v } : x) })) }
  },
  closeSheet(id) { set(s => ({ sheets: s.sheets.filter(x => x.id !== id) })) },
  closeAll() { set({ sheets: [] }) },

  // A toast is 2.2 s of text. With an action (`{ action: 'Undo', onAction }`) it stays 6 s and
  // shows the action as a button. A new toast replaces the one showing, action and all.
  toast(msg, { action, onAction } = {}) {
    const withAction = !!(action && typeof onAction === 'function')
    clearTimeout(toastTm)
    set({ toastMsg: msg, toastAction: withAction ? { label: action, run: onAction } : null })
    toastTm = setTimeout(() => set({ toastMsg: '', toastAction: null }), withAction ? 6000 : 2200)
  },
  runToastAction() {
    const act = get().toastAction
    if (!act) return
    clearTimeout(toastTm)
    set({ toastMsg: '', toastAction: null })
    act.run()
  },

  startRest(sec, forIdx, onDone) {
    get().stopRest()
    // Rest timer set to Off. Stopping and returning rather than starting a zero-length timer
    // keeps every caller honest: the four places that start a rest do not each need to know.
    restDone = typeof onDone === 'function' ? onDone : null
    if (!(sec > 0)) { restDone = null; return }
    const endsAt = Date.now() + sec * 1000
    set({ timer: { left: sec, total: sec, endsAt, forIdx } })
    pushRestTimer(sec)
    scheduleRestNotification(endsAt)
    cues.restStarted(forIdx)
    timerTick = () => {
      const tm = get().timer
      if (!tm || tm.ready) return
      const left = Math.max(0, Math.round((tm.endsAt - Date.now()) / 1000))
      const seenLive = !document.hidden && pageHiddenAt === null
      if (!document.hidden) pageHiddenAt = null
      if (left === tm.left) return
      const snd = useStore.getState().S.sound
      if (left <= 0) {
        if (seenLive) {
          restEnd(snd, useStore.getState().S)
          vibrate([200, 100, 200]); get().flashTimer()
          cues.restOver()
        }
        const cb = restDone
        restDone = null
        // A hold that starts itself takes the screen instead of Ready. Hidden, the phone
        // was not here for the 3, 2, 1, so the rest ends as it always did — and the bar
        // stays on Ready so the overtime is there when the app comes back.
        if (seenLive && cb && cb()) {
          // Hidden: the native alert is what reaches another app. Cancelling it here
          // races the alarm and leaves Telegram silent. On screen, the beep is enough.
          get().stopRest({ keepAlert: !seenLive })
          return
        }
        // The rest is over, and the bar stays: Ready, then how long since it ended (#1979).
        // The countdown stops here. The overtime clock is the bar's own once-a-second tick.
        if (timerInt) clearInterval(timerInt); timerInt = null
        if (timerTick) document.removeEventListener('visibilitychange', timerTick); timerTick = null
        cancelPushRestTimer()
        // On screen the beep already sounded, so the native alert can go. Hidden, it is
        // the only thing that rings a rest that ran out while the app was away.
        if (seenLive) cancelRestNotification()
        set({ timer: { ...tm, left: 0, ready: true } })
        // The toast stays even when the rest ran out while the app was hidden: a guest, or anyone
        // without push permission, gets no notification, and a countdown that silently vanishes
        // on reopen reads like a bug. Only the loud parts (beep, vibration, flash) are gated.
        get().toast(t('Rest over — next set!'))
        maybeRestNotification()
        return
      }
      if (left <= 5) beep(snd, 660, 0.1)
      if (seenLive) cues.restLeft(left, tm.total)
      set({ timer: { ...tm, left } })
    }
    timerInt = setInterval(timerTick, 1000)
    document.addEventListener('visibilitychange', timerTick)
  },
  addRest(sec) {
    const tm = get().timer
    if (!tm) return
    // A rest that already ran out has nothing left to add to. +15 starts a fresh rest of that
    // length; taking time off dismisses Ready, the same as Skip.
    if (tm.ready) {
      if (sec > 0) get().startRest(sec, tm.forIdx)
      else get().stopRest()
      return
    }
    const left = tm.left + sec
    // taking off more than is left means "I'm ready now" — same as skipping, and it keeps a
    // negative duration out of both the progress bar and the server-side push schedule
    if (left <= 0) { get().stopRest(); return }
    const endsAt = tm.endsAt + sec * 1000
    set({ timer: { ...tm, left, total: tm.total + sec, endsAt } })
    pushRestTimer(left)
    scheduleRestNotification(endsAt)
  },
  // The active list changed shape (an exercise removed or inserted at `at`): keep the rest
  // pointing at the same exercise. Returns nothing; the caller decides whether to stop instead.
  shiftRestOwner(at, delta) {
    const tm = get().timer
    if (!tm || !(tm.forIdx >= at)) return
    set({ timer: { ...tm, forIdx: tm.forIdx + delta } })
  },
  // Skip means "I'm ready". A following hold counts in; anything else just ends the rest.
  skipRest() {
    const cb = restDone
    get().stopRest()
    if (cb) cb()
  },
  stopRest({ keepAlert = false } = {}) {
    if (timerInt) clearInterval(timerInt); timerInt = null
    if (timerTick) document.removeEventListener('visibilitychange', timerTick); timerTick = null
    restDone = null
    if (get().timer) cancelPushRestTimer()
    if (!keepAlert) cancelRestNotification()
    set({ timer: null })
  },

  // 3, 2, 1, then `onGo`. Cancel drops it and starts nothing.
  startCountIn(label, onGo) {
    get().stopCountIn()
    get().stopRest()
    const total = 3
    const endsAt = Date.now() + total * 1000
    countGo = typeof onGo === 'function' ? onGo : null
    set({ countIn: { left: total, total, endsAt, label: label || '' } })
    const snd0 = useStore.getState().S.sound
    beep(snd0, 660, 0.1)
    if (typeof document === 'undefined' || !document.hidden) cues.count(total)
    countTick = () => {
      const c = get().countIn
      if (!c) return
      const left = Math.max(0, Math.ceil((c.endsAt - Date.now()) / 1000))
      if (left === c.left) return
      const snd = useStore.getState().S.sound
      if (left <= 0) {
        const go = countGo
        if (typeof document === 'undefined' || !document.hidden) cues.go()
        get().stopCountIn()
        if (go) go()
        return
      }
      beep(snd, 660, 0.1)
      if (typeof document === 'undefined' || !document.hidden) cues.count(left)
      set({ countIn: { ...c, left } })
    }
    countInt = setInterval(countTick, 200)
  },
  goNow() {
    const go = countGo
    get().stopCountIn()
    if (go) go()
  },
  stopCountIn() {
    if (countInt) clearInterval(countInt); countInt = null
    countTick = null
    countGo = null
    if (get().countIn) set({ countIn: null })
  },

  /* ---- work timer (issue #16) ----
     Times the set itself, not the recovery after it. Kept separate from the rest timer on
     purpose: the two mean opposite things, they must never run together, and a work set is
     something you are watching — so it gets no server push (that endpoint says "rest over",
     and a plank does not need a notification you are staring at anyway).
     `onDone(elapsedSec)` is called both when the countdown reaches zero and on an early
     finish; the elapsed time is what actually gets logged, so stopping at 0:38 of a 0:45
     hold records 0:38 rather than crediting the full target. */
  startWork(sec, label, onDone) {
    get().stopWork()
    get().stopCountIn()
    get().stopRest()
    const total = Math.max(1, Math.round(sec) || 1)
    const endsAt = Date.now() + total * 1000
    workDone = onDone
    set({ work: { left: total, total, endsAt, label } })
    workTick = () => {
      const wk = get().work
      if (!wk) return
      const left = Math.max(0, Math.round((wk.endsAt - Date.now()) / 1000))
      const seenLive = !document.hidden && pageHiddenAt === null
      if (!document.hidden) pageHiddenAt = null
      if (left === wk.left) return
      const snd = useStore.getState().S.sound
      if (left <= 0) {
        if (seenLive) {
          restEnd(snd, useStore.getState().S)
          vibrate([200, 100, 200]); get().flashTimer()
        }
        const done = workDone
        get().stopWork()
        if (done) done(wk.total)
        return
      }
      if (left <= 3) {
        beep(snd, 660, 0.1)
        if (seenLive && left >= 1) cues.count(left)
      }
      set({ work: { ...wk, left } })
    }
    workInt = setInterval(workTick, 1000)
    document.addEventListener('visibilitychange', workTick)
  },
  // Ended the hold early — log what was actually held.
  finishWorkEarly() {
    const wk = get().work
    if (!wk) return
    const elapsed = Math.max(1, wk.total - wk.left)
    const done = workDone
    vibrate(30)
    get().stopWork()
    if (done) done(elapsed)
  },
  // Abandon without logging anything.
  stopWork() {
    if (workInt) clearInterval(workInt); workInt = null
    if (workTick) document.removeEventListener('visibilitychange', workTick); workTick = null
    workDone = null
    set({ work: null })
  }
}))

// Spoken cues read whether they are on, and the running workout, from the store.
bindCueState(() => useStore.getState()?.S)
