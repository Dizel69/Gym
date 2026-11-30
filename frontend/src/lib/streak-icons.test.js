import { describe, expect, test } from 'vitest'
import { contrast, iconChoice, inkFor, pickValue, tintCss } from './streak-icons.js'

describe('streak flame', () => {
  test('nothing stored is the ordinary flame, and a real pick keeps its own colour', () => {
    expect(iconChoice({})).toBe(null)
    expect(iconChoice({ flameIcon: { k: 'icon', v: 'flame', c: '#ff8a1f' } })).toBe(null)
    expect(iconChoice({ flameIcon: { k: 'icon', v: 'heart', c: '#000000' } })).toEqual({ k: 'icon', v: 'heart', c: '#ff375f' })
    expect(pickValue({ k: 'emoji', v: '🌟 nice' }, () => '#ffd60a')).toEqual({ k: 'emoji', v: '🌟', c: '#ffd60a' })
    expect(pickValue({ k: 'emoji', v: 'bench' })).toBe(null)
  })

  test('the glow is that colour, and it stays readable on a light card and a dark one', () => {
    expect(tintCss({})).toBe('')
    const css = tintCss({ flameIcon: { k: 'icon', v: 'heart', c: '#ff375f' } })
    expect(css).toContain('--flame-glow:')
    expect(css).toContain('--streak-ink:')
    expect(contrast(inkFor('#ff375f', 'light'), '#ffffff')).toBeGreaterThanOrEqual(3)
    expect(contrast(inkFor('#ffd60a', 'dark'), '#1c1c1e')).toBeGreaterThanOrEqual(3)
  })
})
