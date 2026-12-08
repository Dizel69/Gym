import { describe, expect, it } from 'vitest'
import { offeredIcons } from './app-icon-variants.js'

describe('app icon variants', () => {
  it('offers Christmas only in December, and keeps one that is already on', () => {
    const june = offeredIcons(new Date('2026-06-01'), null).map(v => v.id)
    expect(june).not.toContain('christmas')
    expect(june).toContain('halloween')
    const worn = offeredIcons(new Date('2026-06-01'), 'christmas').map(v => v.id)
    expect(worn).toContain('christmas')
    const december = offeredIcons(new Date('2026-12-08'), null).map(v => v.id)
    expect(december).toContain('christmas')
  })
})
