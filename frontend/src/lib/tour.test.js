// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  FLOWS, STEPS, TUTORIALS, TUTORIAL_COPY, tourSteps, stepFrom, indexOfStep, routeOf, reached, passOver,
  shouldOffer, resumeAt, readTour, noteStep, markOffered, markResumeAsked, markTourDone, markTutorialDone, tutorialDone,
  startTour, openTour, closeTour, tourState, tourRunning, tourBack,
} from './tour.js'

const fresh = { workouts: [], routines: [], active: null }

beforeEach(() => localStorage.removeItem('gym_tour_v1'))
afterEach(() => { closeTour(); localStorage.removeItem('gym_tour_v1') })

describe('steps', () => {
  it('runs Home, Plan, Library, the workout, Stats, Settings and a closing card, in that order', () => {
    const routes = tourSteps({}).map(s => s.route).filter((r, i, all) => r !== all[i - 1])
    expect(routes).toEqual(['/home', '/plan', '/library', '/workout', '/home', '/stats', '/home', '/settings', null])
    expect(tourSteps({}).at(-1)).toMatchObject({ id: 'done', anchor: null })
  })

  it('never jumps between screens: each change of screen is a stop on the real control that leads there', () => {
    for (const [flow, steps] of Object.entries(FLOWS)) {
      steps.forEach((s, i) => {
        if (s.go) expect(s.anchor, flow + ' ' + s.id).toBeTruthy()
        const prev = steps[i - 1]
        if (!prev || s.sandbox === 'practice' || prev.sandbox === 'practice') return
        const a = routeOf(prev, { made: 'r1' }), b = routeOf(s, { made: 'r1' })
        if (a && b && a !== b) expect(reached(prev, b) || prev.id === 'p-save', flow + ': ' + prev.id + ' → ' + s.id).toBe(true)
      })
    }
    expect(STEPS.filter(s => s.go).map(s => s.anchor)).toEqual(['tab-plan', 'tab-library', 'tab-stats', 'tab-home', 'settings-gear'])
    expect(STEPS.find(s => s.id === 'start')).toMatchObject({ anchor: 'start', intercept: true, route: '/library' })
  })

  it('keeps the authors’ four lesson names', () => {
    expect(TUTORIALS).toEqual(['plan', 'custom', 'edit', 'backup'])
    expect(TUTORIAL_COPY.plan()).toEqual(['Build your first plan', 'Name a routine, add exercises, give it a day'])
    expect(TUTORIAL_COPY.custom()).toEqual(['Create your own exercise', 'Name, muscles, equipment and a photo'])
    expect(TUTORIAL_COPY.edit()).toEqual(['Edit your data', 'Workouts, weigh-ins and what can be fixed'])
    expect(TUTORIAL_COPY.backup()).toEqual(['Export & import', 'Backups, spreadsheets, other apps and sync'])
    for (const f of TUTORIALS) {
      const steps = tourSteps({}, f)
      expect(steps[0], f).toMatchObject({ anchor: null, route: null })
      expect(steps.at(-1), f).toMatchObject({ anchor: null })
      expect(new Set(steps.map(s => s.id)).size).toBe(steps.length)
    }
  })

  it('the plan is built in a copy right up to its Save, and only what comes after is real', () => {
    const steps = tourSteps({}, 'plan')
    const save = steps.findIndex(s => s.commit)
    const first = steps.findIndex(s => s.sandbox === 'plan')
    expect(steps[first].id).toBe('p-new')
    expect(steps.slice(first, save + 1).every(s => s.sandbox === 'plan')).toBe(true)
    expect(steps.slice(save + 1).some(s => s.sandbox)).toBe(false)
  })

  it('the data tutorial runs on its pretend copy all the way, and the backup one only points', () => {
    const edit = tourSteps({}, 'edit')
    expect(edit.slice(0, -1).every(s => s.sandbox === 'edit')).toBe(true)
    expect(edit.at(-1).sandbox).toBeUndefined()
    const backup = tourSteps({}, 'backup')
    expect(backup.some(s => s.open || s.tap || s.free || s.sandbox)).toBe(false)
  })

  it('walks the workout sheet: edit, the note, then the date', () => {
    const sheet = tourSteps({}, 'edit').filter(s => s.back === 'e-row')
    expect(sheet.map(s => [s.id, s.anchor])).toEqual([['e-edit', 'wd-edit'], ['e-note', 'wd-note'], ['e-options', 'wd-options']])
    expect(sheet.every(s => s.sheet)).toBe(true)
  })

  it('leaves out what a profile has nothing to show for, and keeps it for one that has', () => {
    const empty = tourSteps({}).map(s => s.id)
    expect(empty).not.toContain('plan-body')
    expect(empty).not.toContain('stats-records')
    expect(empty).not.toContain('rest')
    const full = tourSteps({ rest: true, balance: true, workouts: true }).map(s => s.id)
    expect(full).toEqual(STEPS.map(s => s.id))
  })

  it('only the workout stops run on the practice session, and they sit together', () => {
    const steps = tourSteps({ rest: true })
    const idx = steps.map((s, i) => (s.sandbox === 'practice' ? i : -1)).filter(i => i >= 0)
    expect(idx.length).toBeGreaterThan(3)
    expect(idx.at(-1) - idx[0] + 1).toBe(idx.length)
    expect(steps.filter(s => s.sandbox === 'practice').every(s => s.route === '/workout')).toBe(true)
  })

  it('moves one stop at a time and says when it runs off either end', () => {
    const steps = tourSteps({})
    expect(stepFrom(steps, 0, 1)).toBe(1)
    expect(stepFrom(steps, 0, -1)).toBe(-1)
    expect(stepFrom(steps, steps.length - 1, 1)).toBe(-1)
    expect(indexOfStep(steps, 'lib-search')).toBe(steps.findIndex(s => s.id === 'lib-search'))
    expect(indexOfStep(steps, 'plan-body')).toBe(0)
  })
})

describe('the record on this device', () => {
  it('asks once, on a first setup only', () => {
    expect(shouldOffer(readTour(), fresh)).toBe(true)
    markOffered()
    expect(shouldOffer(readTour(), fresh)).toBe(false)
  })

  it('never asks a profile that has logged workouts, one mid-workout, or a copy still syncing', () => {
    expect(shouldOffer({}, { ...fresh, workouts: [{ id: 'w' }] })).toBe(false)
    expect(shouldOffer({}, { ...fresh, active: { id: 'a' } })).toBe(false)
    expect(shouldOffer({}, fresh, { synced: false })).toBe(false)
  })

  it('a tour closed halfway is offered to finish once, then not again', () => {
    noteStep('stats')
    expect(resumeAt(readTour())).toBe('stats')
    markResumeAsked()
    expect(resumeAt(readTour())).toBe(null)
    noteStep('look')
    expect(resumeAt(readTour())).toBe('look')
    markTourDone()
    expect(resumeAt(readTour())).toBe(null)
    expect(shouldOffer(readTour(), fresh)).toBe(false)
  })

  it('keeps no record in the synced state, only in this browser', () => {
    const before = new Set(Object.keys(localStorage))
    noteStep('today')
    expect(Object.keys(localStorage).filter(k => !before.has(k))).toEqual(['gym_tour_v1'])
    expect(readTour().at).toBe('today')
  })
})

describe('open or not', () => {
  it('Settings starts it from the top, whatever the record says', () => {
    markTourDone()
    startTour()
    expect(tourState()).toEqual({ kind: 'run', at: null })
    expect(tourRunning()).toBe(true)
  })

  it('a tutorial opens by name and is ticked off on its own record', () => {
    startTour(null, 'plan')
    expect(tourState()).toEqual({ kind: 'run', at: null, flow: 'plan' })
    expect(tutorialDone('plan')).toBe(false)
    markTutorialDone('plan')
    markTutorialDone('edit')
    expect(tutorialDone('plan')).toBe(true)
    expect(tutorialDone('custom')).toBe(false)
    expect(Object.keys(readTour().tutorials)).toEqual(['plan', 'edit'])
  })

  it('back closes a tutorial without touching the tour’s own record', () => {
    noteStep('stats')
    openTour({ kind: 'run', at: null, flow: 'custom' })
    expect(tourBack()).toBe(true)
    expect(readTour().done).toBeUndefined()
    expect(resumeAt(readTour())).toBe('stats')
  })

  it('back closes it, and a running tour closed by back counts as seen', () => {
    expect(tourBack()).toBe(false)
    openTour({ kind: 'run', at: 'plan-views' })
    expect(tourBack()).toBe(true)
    expect(tourState()).toBe(null)
    expect(readTour().done).toBeGreaterThan(0)
  })
})

describe('ways to another screen', () => {
  const step = id => Object.values(FLOWS).flat().find(s => s.id === id)
  it('is reached on its path, or one its pattern matches', () => {
    expect(reached(step('go-plan'), '/plan')).toBe(true)
    expect(reached(step('go-plan'), '/plan/r/x')).toBe(false)
    expect(reached(step('p-new'), '/plan/r/abc')).toBe(true)
    expect(reached(step('p-new'), '/plan')).toBe(false)
    expect(reached(step('today'), '/home')).toBe(false)
  })
  it('is passed over when that screen is on already, or by its own rule', () => {
    expect(passOver(step('c-go'), { path: '/library' })).toBe(true)
    expect(passOver(step('c-go'), { path: '/home' })).toBe(false)
    expect(passOver(step('b-up'), { path: '/settings' })).toBe(true)
    expect(passOver(step('b-up'), { path: '/settings/about' })).toBe(false)
  })
  it('the new routine’s own screen is worked out from the one the tour made', () => {
    expect(routeOf(step('p-name'), { made: 'r9' })).toBe('/plan/r/r9')
    expect(routeOf(step('today'))).toBe('/home')
  })
})
