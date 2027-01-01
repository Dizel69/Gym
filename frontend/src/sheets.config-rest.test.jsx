// @vitest-environment happy-dom
// The rest wheel opens on this exercise's rest, or on the rest that applies, not on the
// general timer from settings when the exercise already has its own.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { EXDB } from './lib/exercises.js'
import { useStore } from './store/useStore.js'
import { useUI } from './store/useUI.js'
import { exConfigSheet, setRestSheet } from './sheets.jsx'

const ex = EXDB.find(e => e.id === '0009')
const mounted = []

function renderTop() {
  const sheet = useUI.getState().sheets.at(-1)
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  act(() => root.render(sheet.render(() => useUI.getState().closeSheet(sheet.id))))
  return host
}
const restRow = host => [...host.querySelectorAll('.lrow')].find(r => r.querySelector('.lrow-t')?.textContent === 'Rest for this exercise')
const save = host => [...host.querySelectorAll('button')].find(b => /^(save|add to routine)$/i.test(b.textContent.trim()))
const done = wheel => act(() => [...wheel.querySelectorAll('button')].find(b => b.textContent === 'Done').click())

describe('exercise rest wheel', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    useUI.setState({ sheets: [] })
    useStore.setState(s => ({ S: { ...s.S, unit: 'kg', restSec: 90 } }))
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }) })

  it('opens on the default rest that applies when the exercise has none of its own', () => {
    exConfigSheet(ex, { sets: 3, reps: 10, weight: 40, mode: 'reps' }, vi.fn())
    const host = renderTop()
    expect(restRow(host).querySelector('.lrow-v').textContent).toBe('Default (1:30)')
    act(() => restRow(host).click())
    expect(renderTop().querySelector('.dw-read').textContent).toBe('1:30')
  })

  it('opens on this exercise’s own rest, not on the settings timer', () => {
    const onSave = vi.fn()
    exConfigSheet(ex, { sets: 3, reps: 10, weight: 40, mode: 'reps', restSec: 150 }, onSave)
    const host = renderTop()
    expect(restRow(host).querySelector('.lrow-v').textContent).toBe('2:30')
    act(() => restRow(host).click())
    const wheel = renderTop()
    expect(wheel.querySelector('h3').textContent).toBe('Rest for this exercise')
    expect(wheel.querySelector('.dw-read').textContent).toBe('2:30')
    done(wheel)
    act(() => save(host).click())
    expect(onSave.mock.calls[0][0].restSec).toBe(150)
  })

  it('Done on the default rest leaves the exercise without a rest of its own', () => {
    const onSave = vi.fn()
    exConfigSheet(ex, { sets: 3, reps: 10, weight: 40, mode: 'reps' }, onSave)
    const host = renderTop()
    act(() => restRow(host).click())
    done(renderTop())
    act(() => save(host).click())
    expect('restSec' in onSave.mock.calls[0][0]).toBe(false)
    expect('restOff' in onSave.mock.calls[0][0]).toBe(false)
  })
})

describe('set rest wheel', () => {
  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    useUI.setState({ sheets: [] })
    document.body.innerHTML = ''
  })
  afterEach(() => { act(() => { mounted.splice(0).forEach(root => root.unmount()) }) })

  it('opens on the seconds this set already rests, not on 0:00', () => {
    const onDone = vi.fn()
    setRestSheet({ value: 150, onDone })
    const wheel = renderTop()
    expect(wheel.querySelector('h3').textContent).toBe('Rest after this set')
    expect(wheel.querySelector('.dw-read').textContent).toBe('2:30')
    done(wheel)
    expect(onDone).toHaveBeenCalledWith(150)
  })
})
