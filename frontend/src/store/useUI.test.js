// @vitest-environment happy-dom
// useUI pulls in api.js, which reads navigator.userAgent at module scope.
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest'
import { useUI } from './useUI.js'
import { useStore } from './useStore.js'

// "Off" has to hold at the timer itself, not at the four places that start one — the same
// reason the rest-after-a-set rule is a shared condition rather than four copies.
describe('rest timer set to Off', () => {
  beforeEach(() => { vi.useFakeTimers(); useUI.setState({ timer: null }) })
  afterEach(() => { useUI.getState().stopRest(); vi.useRealTimers() })

  it('starts nothing', () => {
    useUI.getState().startRest(0)
    expect(useUI.getState().timer).toBe(null)
  })

  it('stops a rest that is already running', () => {
    useUI.getState().startRest(90)
    expect(useUI.getState().timer).not.toBe(null)
    useUI.getState().startRest(0)
    expect(useUI.getState().timer).toBe(null)
  })

  it('still runs for a real duration', () => {
    useUI.getState().startRest(90)
    expect(useUI.getState().timer.total).toBe(90)
  })
})

describe('opt-in timer screen flash', () => {
  let originalSettings

  beforeEach(() => {
    vi.useFakeTimers()
    originalSettings = useStore.getState().S
    useStore.setState({ S: { ...originalSettings, sound: false, timerFlash: false } })
    useUI.setState({ timer: null, work: null, timerFlashId: 0 })
  })

  afterEach(() => {
    useUI.getState().stopRest()
    useUI.getState().stopWork()
    useStore.setState({ S: originalSettings })
    vi.useRealTimers()
  })

  it('stays off unless enabled in Settings', () => {
    useUI.getState().startRest(1)
    vi.advanceTimersByTime(1000)
    expect(useUI.getState().timerFlashId).toBe(0)
  })

  it('flashes when the rest timer finishes', () => {
    useStore.setState({ S: { ...useStore.getState().S, timerFlash: true } })
    useUI.getState().startRest(1)
    vi.advanceTimersByTime(1000)
    expect(useUI.getState().timerFlashId).toBe(1)
  })

  it('flashes when a timed exercise finishes', () => {
    useStore.setState({ S: { ...useStore.getState().S, timerFlash: true } })
    useUI.getState().startWork(1, 'Plank', vi.fn())
    vi.advanceTimersByTime(1000)
    expect(useUI.getState().timerFlashId).toBe(1)
  })

  const goHidden = () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }
  const goVisible = () => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }
  afterEach(() => goVisible())   // leave document.hidden the way every other test expects it

  it('does not flash a rest that expires while the app is hidden, even once reopened', () => {
    useStore.setState({ S: { ...useStore.getState().S, timerFlash: true } })
    useUI.getState().startRest(90)
    goHidden()
    vi.setSystemTime(Date.now() + 91_000)   // deadline passes with no ticks — the app was actually closed/suspended
    goVisible()                             // reopening re-fires visibilitychange, which is how the bug used to trigger
    expect(useUI.getState().timerFlashId).toBe(0)
    expect(useUI.getState().timer?.ready).toBe(true)
    expect(useUI.getState().timer?.left).toBe(0)
  })

  it('does not flash a timed exercise that finishes while the app is hidden', () => {
    useStore.setState({ S: { ...useStore.getState().S, timerFlash: true } })
    useUI.getState().startWork(90, 'Plank', vi.fn())
    goHidden()
    vi.setSystemTime(Date.now() + 91_000)
    goVisible()
    expect(useUI.getState().timerFlashId).toBe(0)
    expect(useUI.getState().work).toBe(null)
  })

  it('still flashes a rest that expires normally while the app stays visible', () => {
    useStore.setState({ S: { ...useStore.getState().S, timerFlash: true } })
    useUI.getState().startRest(1)
    vi.advanceTimersByTime(1000)
    expect(useUI.getState().timerFlashId).toBe(1)
  })
})

describe('hold that starts itself', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useUI.setState({ timer: null, work: null, countIn: null, toastMsg: '' })
  })
  afterEach(() => {
    useUI.getState().stopCountIn()
    useUI.getState().stopRest()
    vi.useRealTimers()
  })

  it('counts 3, 2, 1 and then starts the hold, with no rest-over toast', () => {
    const go = vi.fn()
    useUI.getState().startRest(1, 0, () => {
      useUI.getState().startCountIn('Plank', go)
      return true
    })
    vi.advanceTimersByTime(1000)
    expect(useUI.getState().toastMsg).toBe('')
    expect(useUI.getState().timer).toBe(null)
    expect(useUI.getState().countIn.left).toBe(3)
    vi.advanceTimersByTime(3000)
    expect(go).toHaveBeenCalledOnce()
    expect(useUI.getState().countIn).toBe(null)
  })

  it('skip starts the count-in immediately', () => {
    useUI.getState().startRest(30, 0, () => {
      useUI.getState().startCountIn('Plank', () => {})
      return true
    })
    useUI.getState().skipRest()
    expect(useUI.getState().timer).toBe(null)
    expect(useUI.getState().countIn.left).toBe(3)
  })

  it('still toasts when nothing takes over', () => {
    useUI.getState().startRest(1, 0, () => false)
    vi.advanceTimersByTime(1000)
    expect(useUI.getState().toastMsg).toBe('Rest over — next set!')
    expect(useUI.getState().countIn).toBe(null)
    expect(useUI.getState().timer?.ready).toBe(true)
  })
})

describe('rest that has run out', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useUI.setState({ timer: null, work: null, countIn: null, toastMsg: '' })
  })
  afterEach(() => {
    useUI.getState().stopRest()
    vi.useRealTimers()
  })

  it('stays on Ready instead of disappearing', () => {
    useUI.getState().startRest(1, 3)
    vi.advanceTimersByTime(1000)
    expect(useUI.getState().timer).toMatchObject({ left: 0, ready: true, forIdx: 3 })
    vi.advanceTimersByTime(23_000)
    expect(useUI.getState().timer?.ready).toBe(true)
  })

  it('skip dismisses Ready and does not start a hold that already had its chance', () => {
    const go = vi.fn(() => false)
    useUI.getState().startRest(1, 0, go)
    vi.advanceTimersByTime(1000)
    expect(go).toHaveBeenCalledOnce()
    useUI.getState().skipRest()
    expect(useUI.getState().timer).toBe(null)
    expect(go).toHaveBeenCalledOnce()
  })

  it('+15 after Ready starts a fresh rest of that length', () => {
    useUI.getState().startRest(1, 2)
    vi.advanceTimersByTime(1000)
    useUI.getState().addRest(15)
    expect(useUI.getState().timer).toMatchObject({ left: 15, total: 15, forIdx: 2 })
    expect(useUI.getState().timer.ready).toBeFalsy()
  })

  it('−15 after Ready dismisses the bar', () => {
    useUI.getState().startRest(1, 0)
    vi.advanceTimersByTime(1000)
    useUI.getState().addRest(-15)
    expect(useUI.getState().timer).toBe(null)
  })
})
