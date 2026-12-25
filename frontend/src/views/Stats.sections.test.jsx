// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Stats from './Stats.jsx'

const mocks = vi.hoisted(() => ({ S: null }))
vi.mock('../store/useStore.js', () => ({ useStore: selector => selector({ S: mocks.S, update: () => {} }) }))
vi.mock('react-router-dom', () => ({ useNavigate: () => () => {} }))
vi.mock('../sheets.jsx', () => ({
  calendarSheet: () => {}, workoutDetailSheet: () => {}, exerciseDetailSheet: () => {},
  WorkoutRow: () => null, bwDeltaColor: () => 'inherit',
}))
vi.mock('../components/LineChart.jsx', () => ({ default: () => null }))
vi.mock('../components/Heatmap.jsx', () => ({ default: () => null }))
vi.mock('../components/BodyMap.jsx', () => ({ default: () => null, BodyMapLegend: () => null }))

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const start = Date.now() - 2 * 86400000
const workout = {
  id: 'w1', d: new Date(start).toISOString().slice(0, 10), start, end: start + 3600000, name: 'Push',
  entries: [{ id: '0025', sets: [{ w: 60, r: 5, done: true }] }],
}
let root, host
afterEach(() => { act(() => root.unmount()); host.remove() })

function mount(order) {
  mocks.S = {
    body: 'male', effort: 'none', unit: 'kg', targetW: null, bodyweight: [], routines: [],
    exWeights: {}, workouts: [workout], ...(order ? { statsSectionOrder: order } : {}),
  }
  host = document.createElement('div'); document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(<Stats />))
}

describe('stats sections', () => {
  it('draws the parts in the built-in order', () => {
    mount()
    const parts = [...host.querySelectorAll('[data-stats-sect]')].map(x => x.dataset.statsSect)
    expect(parts[0]).toBe('overview')
    expect(parts.indexOf('body')).toBeGreaterThan(parts.indexOf('overview'))
    expect(parts).toContain('effort')
    expect(host.querySelector('[data-tour="stats-tiles"]')).toBeTruthy()
    expect(host.querySelector('[data-tour="stats-records"]')).toBeTruthy()
  })

  it('draws the parts in the stored order', () => {
    mount(['effort', 'lifts', 'body', 'overview'])
    const parts = [...host.querySelectorAll('[data-stats-sect]')].map(x => x.dataset.statsSect)
    expect(parts[0]).toBe('effort')
    expect(parts.indexOf('overview')).toBe(parts.length - 1)
    expect(host.querySelector('#stats-effort h2').textContent).toBe('Effort')
  })
})
