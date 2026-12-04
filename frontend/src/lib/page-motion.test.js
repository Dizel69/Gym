import { describe, expect, it } from 'vitest'
import { pageMotion } from './page-motion.js'

describe('settings slides in from the right', () => {
  it('pushes when settings opens, and when a page opens inside it', () => {
    expect(pageMotion('/home', '/settings', 'PUSH')).toBe('push')
    expect(pageMotion('/settings', '/settings/workout', 'PUSH')).toBe('push')
    expect(pageMotion('/settings/workout', '/settings/advanced', 'PUSH')).toBe('push')
  })

  it('pops only when the history step is a return', () => {
    expect(pageMotion('/settings/workout', '/settings', 'POP')).toBe('pop')
    expect(pageMotion('/settings/advanced', '/settings/workout', 'POP')).toBe('pop')
    expect(pageMotion('/settings', '/home', 'POP')).toBe('pop')
    expect(pageMotion('/settings/workout', '/settings', 'PUSH')).toBe('fade')
  })

  it('leaves every other route on the fade', () => {
    expect(pageMotion('/home', '/plan', 'PUSH')).toBe('fade')
    expect(pageMotion('/plan', '/plan/r/1', 'PUSH')).toBe('fade')
    expect(pageMotion(null, '/settings', 'PUSH')).toBe('fade')
  })
})
