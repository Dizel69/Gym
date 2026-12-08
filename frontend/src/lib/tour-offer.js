// When the first-run question ("Want a 1-minute tour?") or "Finish the tour?" may open:
// once the app is idle, so it never covers a sheet the person just opened.
import { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { tourState, openTour, readTour, shouldOffer, resumeAt } from './tour.js'

export const OFFER_SETTLE_MS = 1200
export const OFFER_QUIET_MS = 1500
const STUCK_MS = 5000
const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'keydown', 'wheel', 'scroll', 'hashchange', 'popstate']

export function offerDue(st = useStore.getState()) {
  if (!st.S || st.S.active) return null
  const rec = readTour()
  const at = resumeAt(rec)
  if (at) return { kind: 'resume', at }
  const synced = !st.user || (st.sync?.status === 'ok' && st.sync.lastSynced > 0)
  return shouldOffer(rec, st.S, { synced }) ? { kind: 'offer' } : null
}

const inField = () => {
  const a = typeof document !== 'undefined' ? document.activeElement : null
  return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || '') || !!a.isContentEditable)
}
const dialogOpen = () => typeof document !== 'undefined' && !!document.querySelector('[aria-modal="true"], [role="alertdialog"]')

export function offerBlocked(touch, now = Date.now()) {
  if (tourState()) return 'tour'
  if (useStore.getState().S?.active || /^#\/workout/.test(globalThis.location?.hash || '')) return 'workout'
  if (useUI.getState().sheets.length) return 'sheet'
  if (dialogOpen()) return 'dialog'
  if (inField()) return 'field'
  if (touch?.down && now - touch.at < STUCK_MS) return 'finger'
  if (touch && now - touch.at < OFFER_QUIET_MS) return 'busy'
  return ''
}

export function watchTourOffer({ onAsked, settle = OFFER_SETTLE_MS } = {}) {
  let stopped = false
  let tm = null
  const touch = { at: -Infinity, down: 0 }
  const stamp = e => {
    touch.at = Date.now()
    if (e?.type === 'pointerdown') touch.down += 1
    else if (e?.type === 'pointerup' || e?.type === 'pointercancel') touch.down = Math.max(0, touch.down - 1)
  }
  const opts = { capture: true, passive: true }
  for (const ev of EVENTS) window.addEventListener(ev, stamp, opts)
  let sheets = useUI.getState().sheets
  const unsub = useUI.subscribe(s => {
    if (s.sheets !== sheets) { sheets = s.sheets; touch.at = Date.now() }
  })
  const stop = () => {
    stopped = true
    clearTimeout(tm)
    for (const ev of EVENTS) window.removeEventListener(ev, stamp, opts)
    unsub()
  }
  const again = ms => { tm = setTimeout(check, Math.max(50, ms)) }
  function check() {
    if (stopped) return
    const due = offerDue()
    if (!due) return
    const why = offerBlocked(touch)
    if (why) { again(why === 'busy' ? touch.at + OFFER_QUIET_MS - Date.now() : OFFER_QUIET_MS); return }
    openTour(due)
    onAsked?.()
    stop()
  }
  tm = setTimeout(check, settle)
  return stop
}

export function useTourOffer(ready) {
  const asked = useRef(false)
  const S = useStore(s => s.S)
  const synced = useStore(s => !s.user || (s.sync?.status === 'ok' && s.sync.lastSynced > 0))
  const due = ready && !asked.current && !!S && !!offerDue()
  useEffect(() => {
    if (!due || asked.current) return
    return watchTourOffer({ onAsked: () => { asked.current = true } })
  }, [due, synced])
}
