// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Stats from './Stats.jsx'
import { bindUI } from '../components/ui.jsx'
import { useUI } from '../store/useUI.js'

const nav = vi.fn()
const S = {
  unit: 'kg', body: 'male', effort: 'none', targetW: null,
  bodyweight: [], routines: [],
  workouts: [{
    id: 'bench', d: '2026-01-22', start: Date.UTC(2026, 0, 22, 12), unit: 'kg',
    entries: [{ id: '0025', sets: [{ done: true, w: 80, r: 8 }] }],
  }],
}

vi.mock('../store/useStore.js', () => ({
  useStore: selector => selector({ S }),
}))
vi.mock('react-router-dom', () => ({ useNavigate: () => nav }))
vi.mock('../sheets.jsx', () => ({
  bwSheet: () => {}, goalSheet: () => {}, calendarSheet: () => {}, workoutDetailSheet: () => {},
  exerciseHistorySheet: () => {}, exerciseDetailSheet: () => {},
  WorkoutRow: () => React.createElement('div'), bwDeltaColor: () => 'inherit',
}))
vi.mock('../components/LineChart.jsx', () => ({ default: () => React.createElement('div') }))
vi.mock('../components/Heatmap.jsx', () => ({ default: () => React.createElement('div') }))
vi.mock('../components/Icon.jsx', () => ({ default: props => React.createElement('span', props) }))
vi.mock('../components/BodyMap.jsx', () => ({
  default: props => React.createElement('button', {
    'data-muscle': 'calves',
    onClick: () => props.onMuscle?.('calves'),
  }, 'Calves'),
  BodyMapLegend: () => React.createElement('div'),
}))

bindUI(useUI)
globalThis.IS_REACT_ACT_ENVIRONMENT = true

let host, root
beforeEach(() => {
  nav.mockClear()
  vi.useFakeTimers()
  vi.setSystemTime(Date.UTC(2026, 0, 22, 12))
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

describe('an untrained muscle', () => {
  it('opens the exercises for that muscle, and back can return to Stats', async () => {
    await act(async () => { root.render(React.createElement(Stats)) })
    const chip = host.querySelector('button.mchip.miss[data-muscle="calves"]')
    expect(chip).toBeTruthy()
    expect(chip.getAttribute('aria-label')).toBe('Exercises for Calves')
    await act(async () => { chip.click() })
    expect(nav).toHaveBeenCalledWith('/muscles?m=calves', { state: { from: '/stats' } })

    nav.mockClear()
    await act(async () => { host.querySelector('[data-muscle="calves"]').click() })
    const find = host.querySelector('[data-find-exercises="calves"]')
    expect(find).toBeTruthy()
    await act(async () => { find.click() })
    expect(nav).toHaveBeenCalledWith('/muscles?m=calves', { state: { from: '/stats' } })
  })
})
