// @vitest-environment happy-dom
// Plan is a library of complexes. A weekday header used to count "1 routine" / "2 routines";
// that schedule is gone, so the list has to show the saved complexes and no day names.
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Plan from './Plan.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const mocks = vi.hoisted(() => {
  const state = { S: null }
  state.snapshot = () => ({
    S: state.S,
    user: null,
    update: mut => {
      const next = structuredClone(state.S)
      mut(next)
      state.S = next
    },
  })
  return state
})
vi.mock('../store/useStore.js', () => {
  const useStore = selector => (selector ? selector(mocks.snapshot()) : mocks.snapshot())
  useStore.getState = mocks.snapshot
  return { useStore, DEF: { reminder: { time: '17:30' } }, hasData: () => false }
})
vi.mock('react-router-dom', () => ({ useNavigate: () => () => {} }))
vi.mock('../lib/mobile.js', () => ({ MOBILE: false, isAndroid: () => Promise.resolve(false), shareExport: vi.fn(), syncReminder: vi.fn() }))
vi.mock('../sheets.jsx', () => ({
  starterPlanSheet: vi.fn(), dayAssignSheet: vi.fn(), dayAddRoutineSheet: vi.fn(), planToolsSheet: vi.fn(),
}))

let host, root
beforeEach(() => {
  mocks.S = {
    unit: 'kg', workouts: [], exWeights: {}, week: {}, dayPlan: {},
    routines: [{ id: 'r1', name: 'Push', emoji: null, ex: [] }, { id: 'r2', name: 'Pull', emoji: null, ex: [] }],
  }
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const mount = () => act(() => root.render(<Plan />))

describe('Plan — saved complexes', () => {
  it('lists each complex and does not lay them out on weekdays', () => {
    mocks.S.week = { 1: ['r1'], 2: ['r1', 'r2'] }
    mount()
    const text = host.textContent
    expect(text).toContain('Push')
    expect(text).toContain('Pull')
    expect(text).not.toContain('Monday')
    expect(text).not.toContain('1 routine')
  })

  it('shows a muscle map on a complex that has exercises, and none on an empty one', () => {
    mocks.S.routines[0].ex = [{ id: '0025', sets: 3, reps: 5 }]
    mount()
    const maps = host.querySelectorAll('.bm-mini-wrap')
    expect(maps).toHaveLength(1)
    expect(maps[0].getAttribute('aria-hidden')).toBe('true')
  })
})
