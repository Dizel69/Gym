// @vitest-environment happy-dom
// The tour's practice copy must not land in localStorage or replace the real journal.
import { afterEach, describe, expect, it } from 'vitest'
import { useStore } from './useStore.js'

const KEY = 'gym_state_v1'

describe('tour sandbox', () => {
  const real = () => JSON.parse(JSON.stringify(useStore.getState().S))
  let saved
  afterEach(() => {
    if (useStore.getState().tourSandbox) useStore.getState().leaveTourSandbox()
    if (saved) useStore.setState({ S: saved, tourSandbox: false })
  })

  it('keeps the practice copy out of storage and puts the real journal back', () => {
    saved = real()
    const before = localStorage.getItem(KEY)
    useStore.getState().enterTourSandbox(s => {
      s.workouts = [...(s.workouts || []), { id: 'tour-pretend' }]
    })
    useStore.getState().update(s => { s.workouts.push({ id: 'tour-more' }) })
    expect(useStore.getState().tourSandbox).toBe(true)
    expect(useStore.getState().S.workouts.some(w => w.id === 'tour-more')).toBe(true)
    expect(localStorage.getItem(KEY)).toBe(before)
    useStore.getState().leaveTourSandbox()
    expect(useStore.getState().tourSandbox).toBe(false)
    expect(useStore.getState().S.workouts.some(w => w.id === 'tour-more' || w.id === 'tour-pretend')).toBe(false)
    expect(localStorage.getItem(KEY)).toBe(before)
  })
})
