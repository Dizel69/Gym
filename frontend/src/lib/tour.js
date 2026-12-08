// The app tour and its four tutorials (components/Tour.jsx). Offered once after the first
// setup, and again from Settings → About & updates → Tutorials. The record stays on this
// device (localStorage), never in the synced state.
//
// Adapted from upstream. This fork has no modules picker, no week-or-rotation switch and no
// Health Connect row, so those stops are not here. The four lesson names are the authors'.
import { useSyncExternalStore } from 'react'
import { t } from './i18n.js'

const KEY = 'gym_tour_v1'

export const STEPS = [
  { id: 'today', route: '/home', anchor: 'today' },
  { id: 'go-plan', route: '/home', anchor: 'tab-plan', go: '/plan' },
  { id: 'plan-views', route: '/plan', anchor: 'plan-new' },
  { id: 'plan-body', route: '/plan', anchor: 'plan-body', when: c => c.balance, optional: true },
  { id: 'go-library', route: '/plan', anchor: 'tab-library', go: '/library' },
  { id: 'lib-search', route: '/library', anchor: 'lib-search' },
  { id: 'lib-filters', route: '/library', anchor: 'lib-filters' },
  { id: 'start', route: '/library', anchor: 'start', intercept: true },
  { id: 'set', route: '/workout', anchor: 'set', sandbox: 'practice' },
  { id: 'tick', route: '/workout', anchor: 'tick', sandbox: 'practice', tap: true },
  { id: 'rest', route: '/workout', anchor: 'rest', sandbox: 'practice', when: c => c.rest, optional: true },
  { id: 'more', route: '/workout', anchor: 'workout-more', sandbox: 'practice' },
  { id: 'finish', route: '/workout', anchor: 'finish', sandbox: 'practice' },
  { id: 'go-stats', route: '/home', anchor: 'tab-stats', go: '/stats' },
  { id: 'stats', route: '/stats', anchor: 'stats-tiles' },
  { id: 'stats-body', route: '/stats', anchor: 'stats-body', when: c => c.balance, optional: true },
  { id: 'stats-records', route: '/stats', anchor: 'stats-records', when: c => c.workouts, optional: true },
  { id: 'go-home', route: '/stats', anchor: 'tab-home', go: '/home' },
  { id: 'go-settings', route: '/home', anchor: 'settings-gear', go: '/settings' },
  { id: 'units', route: '/settings', anchor: 'settings-units' },
  { id: 'look', route: '/settings', anchor: 'settings-look' },
  { id: 'data', route: '/settings', anchor: 'settings-data' },
  { id: 'done', route: null, anchor: null },
]

const routineOf = c => c.S?.routines?.find(r => r.id === c.made)
const inSettings = c => /^\/settings(\/|$)/.test(c.path || '')

const PLAN = [
  { id: 'p-intro', route: null, anchor: null },
  { id: 'p-go', route: null, anchor: 'tab-plan', go: '/plan' },
  { id: 'p-new', route: '/plan', anchor: 'plan-new', go: /^\/plan\/r\/[^/]+$/, sandbox: 'plan' },
  { id: 'p-name', route: c => '/plan/r/' + c.made, anchor: 'routine-name', open: true, sandbox: 'plan' },
  { id: 'p-add', route: c => '/plan/r/' + c.made, anchor: 'routine-add', open: true, sandbox: 'plan', until: c => c.sheets > 0 },
  { id: 'p-pick', route: c => '/plan/r/' + c.made, anchor: null, free: true, sheet: true, sandbox: 'plan',
    until: c => !c.sheets && (routineOf(c)?.ex.length || 0) > 0, lost: c => !c.sheets && !routineOf(c)?.ex.length, back: 'p-add' },
  { id: 'p-row', route: c => '/plan/r/' + c.made, anchor: 'routine-ex', sandbox: 'plan', optional: true },
  { id: 'p-save', route: c => '/plan/r/' + c.made, anchor: null, sandbox: 'plan', commit: true },
  { id: 'p-back', route: c => '/plan/r/' + c.made, anchor: 'routine-back', go: '/plan' },
  { id: 'p-done', route: null, anchor: null },
]

const madeEx = c => (c.S?.customEx?.length || 0) > (c.entry.customEx || 0)
const CUSTOM = [
  { id: 'c-intro', route: null, anchor: null },
  { id: 'c-go', route: null, anchor: 'tab-library', go: '/library' },
  { id: 'c-new', route: '/library', anchor: 'lib-new', open: true, until: c => c.sheets > 0 },
  { id: 'c-name', route: '/library', anchor: 'cx-name', open: true, sheet: true, lost: c => !c.sheets, back: 'c-new' },
  { id: 'c-bp', route: '/library', anchor: 'cx-bp', open: true, sheet: true, lost: c => !c.sheets, back: 'c-new' },
  { id: 'c-eq', route: '/library', anchor: 'cx-eq', open: true, sheet: true, lost: c => !c.sheets, back: 'c-new' },
  { id: 'c-save', route: '/library', anchor: 'cx-save', open: true, sheet: true, until: madeEx, lost: c => !c.sheets && !madeEx(c), back: 'c-new' },
  { id: 'c-done', route: null, anchor: null },
]

const EDIT = [
  { id: 'e-intro', route: null, anchor: null, sandbox: 'edit' },
  { id: 'e-go-home', route: null, anchor: 'tab-home', go: '/home', sandbox: 'edit' },
  { id: 'e-weighins', route: '/home', anchor: 'home-weighins', open: true, sandbox: 'edit', optional: true, until: c => c.sheets > 0 },
  { id: 'e-weighin', route: '/home', anchor: 'weighin-del', sheet: true, sandbox: 'edit', optional: true },
  { id: 'e-go-stats', route: '/home', anchor: 'tab-stats', go: '/stats', sandbox: 'edit' },
  { id: 'e-history', route: '/stats', anchor: 'stats-history', go: '/history', sandbox: 'edit' },
  { id: 'e-past', route: '/history', anchor: 'history-add', sandbox: 'edit' },
  { id: 'e-row', route: '/history', anchor: 'history-row', open: true, sandbox: 'edit', until: c => c.sheets > 0 },
  { id: 'e-edit', route: '/history', anchor: 'wd-edit', sheet: true, sandbox: 'edit', lost: c => !c.sheets, back: 'e-row' },
  { id: 'e-note', route: '/history', anchor: 'wd-note', sheet: true, sandbox: 'edit', optional: true, lost: c => !c.sheets, back: 'e-row' },
  { id: 'e-options', route: '/history', anchor: 'wd-options', sheet: true, sandbox: 'edit', lost: c => !c.sheets, back: 'e-row' },
  { id: 'e-back', route: '/history', anchor: 'history-back', go: '/stats', sandbox: 'edit' },
  { id: 'e-measure', route: '/stats', anchor: 'stats-measure', sandbox: 'edit' },
  { id: 'e-routines', route: '/stats', anchor: 'tab-plan', sandbox: 'edit' },
  { id: 'e-cant', route: null, anchor: null, sandbox: 'edit' },
  { id: 'e-done', route: null, anchor: null },
]

const BACKUP = [
  { id: 'b-intro', route: null, anchor: null },
  { id: 'b-up', route: null, anchor: 'sp-back', go: '/settings', skip: c => !/^\/settings\/./.test(c.path || '') },
  { id: 'b-go-home', route: null, anchor: 'tab-home', go: '/home', skip: inSettings },
  { id: 'b-go-settings', route: null, anchor: 'settings-gear', go: '/settings' },
  { id: 'b-data', route: '/settings', anchor: 'settings-data', go: '/settings/data' },
  { id: 'b-export', route: '/settings/data', anchor: 'data-export' },
  { id: 'b-apps', route: '/settings/data', anchor: 'data-apps' },
  { id: 'b-import', route: '/settings/data', anchor: 'data-import' },
  { id: 'b-auto', route: '/settings/data', anchor: 'data-auto', optional: true },
  { id: 'b-up2', route: '/settings/data', anchor: 'sp-back', go: '/settings' },
  { id: 'b-sync', route: '/settings', anchor: 'settings-account' },
  { id: 'b-done', route: null, anchor: null },
]

export const FLOWS = { tour: STEPS, plan: PLAN, custom: CUSTOM, edit: EDIT, backup: BACKUP }
export const TUTORIALS = ['plan', 'custom', 'edit', 'backup']
export const TUTORIAL_COPY = {
  plan: () => [t('Build your first plan'), t('Name a routine, add exercises, give it a day')],
  custom: () => [t('Create your own exercise'), t('Name, muscles, equipment and a photo')],
  edit: () => [t('Edit your data'), t('Workouts, weigh-ins and what can be fixed')],
  backup: () => [t('Export & import'), t('Backups, spreadsheets, other apps and sync')],
}

export function tourSteps(ctx = {}, flow = 'tour') {
  return (FLOWS[flow] || STEPS).filter(s => !s.when || s.when(ctx))
}

export function stepFrom(steps, i, dir) {
  const j = i + dir
  return j >= 0 && j < steps.length ? j : -1
}

export function indexOfStep(steps, id) {
  const i = steps.findIndex(s => s.id === id)
  return i < 0 ? 0 : i
}

export const routeOf = (step, ctx = {}) => (typeof step.route === 'function' ? step.route(ctx) : step.route)

export function reached(step, path) {
  if (!step.go || !path) return false
  return step.go instanceof RegExp ? step.go.test(path) : path === step.go
}

export function passOver(step, ctx) {
  if (step.skip) return !!step.skip(ctx)
  return !!step.go && reached(step, ctx.path)
}

export const SAMPLE_ROUTINE_ID = 'tour-sample'
export const SAMPLE_WORKOUT_ID = 'tour-sample-workout'

const GAP = 12, EDGE = 16
export function placeCard(hole, card, { vw, vh, top = 0, bottom = 0 }) {
  const minTop = top + EDGE, maxTop = Math.max(minTop, vh - bottom - EDGE - card.h)
  const clampTop = y => Math.min(maxTop, Math.max(minTop, y))
  const left = Math.round(Math.min(Math.max(EDGE, vw - EDGE - card.w), Math.max(EDGE, hole ? hole.left + hole.width / 2 - card.w / 2 : (vw - card.w) / 2)))
  if (!hole) return { top: Math.round(clampTop((vh - card.h) / 2)), left, side: 'center', arrow: null }
  const arrow = Math.round(Math.min(card.w - 22, Math.max(22, hole.left + hole.width / 2 - left)))
  const below = vh - bottom - EDGE - (hole.top + hole.height + GAP)
  const above = hole.top - GAP - minTop
  if (below >= card.h) return { top: Math.round(hole.top + hole.height + GAP), left, side: 'below', arrow }
  if (above >= card.h) return { top: Math.round(hole.top - GAP - card.h), left, side: 'above', arrow }
  return below >= above
    ? { top: Math.round(clampTop(hole.top + hole.height + GAP)), left, side: 'below', arrow: null }
    : { top: Math.round(clampTop(hole.top - GAP - card.h)), left, side: 'above', arrow: null }
}

export function visiblePart(r, view, min = 16) {
  if (!r || !(r.width > 0) || !(r.height > 0)) return null
  const top = Math.max(r.top, view.top), bottom = Math.min(r.top + r.height, view.bottom)
  const left = Math.max(r.left, 0), right = Math.min(r.left + r.width, view.vw)
  if (bottom - top < Math.min(min, r.height) || right - left < Math.min(min, r.width)) return null
  return { top, left, width: right - left, height: bottom - top }
}

export function readTour() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} }
}
function writeTour(patch) {
  const next = { ...readTour(), ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private mode: asked again next time */ }
  return next
}

export const noteStep = id => writeTour({ at: id, resumeAsked: false })
export const markTourDone = () => writeTour({ done: Date.now(), at: null })
export const markOffered = () => writeTour({ offered: Date.now() })
export const markResumeAsked = () => writeTour({ resumeAsked: true })
export const markTutorialDone = flow => writeTour({ tutorials: { ...(readTour().tutorials || {}), [flow]: Date.now() } })
export const tutorialDone = (flow, record = readTour()) => !!record.tutorials?.[flow]

export function shouldOffer(record, S, { synced = true } = {}) {
  if (!S || record.offered || record.done || record.at) return false
  return synced && !S.active && !(S.workouts || []).length
}

export function resumeAt(record) {
  return record.at && !record.done && !record.resumeAsked ? record.at : null
}

let state = null
const subs = new Set()
const emit = () => { for (const f of subs) f() }
const subscribe = f => { subs.add(f); return () => subs.delete(f) }

export const tourState = () => state
export const tourRunning = () => state?.kind === 'run'
export function openTour(next) { state = next; emit() }
export function closeTour() { if (state) { state = null; emit() } }
export const startTour = (at = null, flow = 'tour') => openTour(flow === 'tour' ? { kind: 'run', at } : { kind: 'run', at, flow })

export const useTour = () => useSyncExternalStore(subscribe, tourState, tourState)

export function tourBack() {
  if (!state) return false
  if (state.kind === 'run' && !state.flow) markTourDone()
  closeTour()
  return true
}
