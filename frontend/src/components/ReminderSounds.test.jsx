// @vitest-environment happy-dom
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ReminderSounds, { ReminderSoundSheet } from './ReminderSounds.jsx'

const HASH = 'a'.repeat(64)
const mocks = vi.hoisted(() => ({
  S: null,
  update: null,
  playUserTone: vi.fn(),
}))

vi.mock('../store/useStore.js', () => {
  const snap = () => ({
    S: mocks.S,
    update: mocks.update,
  })
  const useStore = selector => selector ? selector(snap()) : snap()
  useStore.getState = snap
  return { useStore }
})
vi.mock('../lib/sound.js', () => ({ unlock: vi.fn(), playUserTone: mocks.playUserTone }))
vi.mock('../lib/reminder-sounds.js', async importOriginal => {
  const real = await importOriginal()
  return { ...real, reminderSoundsBuilt: async () => true, pickPhoneSound: async () => null, previewPhoneSound: async () => {} }
})

globalThis.IS_REACT_ACT_ENVIRONMENT = true
let host, root
beforeEach(() => {
  mocks.S = {
    sounds: [{ id: 's1', name: 'Gong', m: { kind: 'audio', hash: HASH, mime: 'audio/wav', size: 4000, dur: 1.5 } }],
  }
  mocks.update = mut => { const next = structuredClone(mocks.S); mut(next); mocks.S = next }
  mocks.playUserTone.mockClear()
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('reminder sounds on the phone', () => {
  it('shows the workout reminder and plays a sound of one\'s own', async () => {
    await act(async () => { root.render(React.createElement(ReminderSounds, { built: true })) })
    expect(host.textContent).toContain('Workout day reminder')
    expect(host.textContent).toContain('Phone default')

    await act(async () => { root.render(React.createElement(ReminderSoundSheet, { close() {} })) })
    const gong = [...host.querySelectorAll('.lrow')].find(r => r.querySelector('.lrow-t')?.textContent === 'Gong')
    expect(gong).toBeTruthy()
    await act(async () => { gong.click() })
    expect(mocks.S.reminderSounds).toEqual({ workout: { tone: 'u:s1' } })
    expect(mocks.playUserTone).toHaveBeenCalledWith(true, 'u:' + HASH)
  })
})
