// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RestTimer from './RestTimer.jsx'
import { useUI } from '../store/useUI.js'
import { useStore } from '../store/useStore.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

vi.mock('../lib/sound.js', () => ({
  beep: vi.fn(), vibrate: vi.fn(), restEnd: vi.fn(),
}))

let host, root, originalS

beforeEach(() => {
  vi.useFakeTimers()
  originalS = useStore.getState().S
  useStore.setState({ S: { ...originalS, sound: false } })
  useUI.setState({ timer: null, work: null, countIn: null })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.render(null))
  useUI.getState().stopRest()
  useUI.getState().stopWork()
  useStore.setState({ S: originalS })
  host.remove()
  vi.useRealTimers()
})

const mount = () => act(() => root.render(<RestTimer />))

describe('RestTimer Ready and overtime', () => {
  it('keeps the bar after zero, with Ready under the overtime clock', () => {
    act(() => useUI.getState().startRest(1, 0))
    mount()
    act(() => vi.advanceTimersByTime(1000))
    expect(host.querySelector('#timer.ready .t').textContent).toBe('+0:00')
    expect(host.querySelector('#timer .lbl').textContent).toBe('Ready!')
    expect(host.querySelector('#timer .lbl').getAttribute('role')).toBe('status')
    act(() => vi.advanceTimersByTime(23_000))
    expect(host.querySelector('#timer .t').textContent).toBe('+0:23')
    act(() => vi.advanceTimersByTime(60_000))
    expect(host.querySelector('#timer .t').textContent).toBe('+1:23')
  })

  it('Skip dismisses Ready', () => {
    act(() => useUI.getState().startRest(1, 0))
    mount()
    act(() => vi.advanceTimersByTime(1000))
    act(() => host.querySelector('#timer .skip').click())
    expect(useUI.getState().timer).toBe(null)
    expect(host.querySelector('#timer')).toBe(null)
  })
})
