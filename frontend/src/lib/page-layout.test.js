import { describe, expect, it } from 'vitest'
import {
  PAGES, arrange, cardState, groupHidden, isCustom, layoutOf, moveCard, orderedCards,
  placeCard, placeSection, resetLayout, setCardState, sortSections, statsSectionOrder, moveSection,
} from './page-layout.js'

const ids = () => PAGES.stats.map(c => c.id)

describe('stats layout', () => {
  it('nothing stored is the page as it always was', () => {
    expect(arrange({}, 'stats', ids())).toEqual(ids())
    expect(statsSectionOrder({})).toEqual(['overview', 'body', 'lifts', 'effort'])
    expect(isCustom({}, 'stats')).toBe(false)
  })

  it('hides and folds a card, and a hidden card is not also folded', () => {
    const s = {}
    setCardState(s, 'stats', 'activity', 'hidden')
    setCardState(s, 'stats', 'time', 'folded')
    expect(cardState(s, 'stats', 'activity')).toBe('hidden')
    expect(arrange(s, 'stats', ids())).not.toContain('activity')
    setCardState(s, 'stats', 'time', 'hidden')
    expect(layoutOf(s, 'stats').folded).toEqual([])
  })

  it('a card stays inside its own part', () => {
    const s = {}
    expect(moveCard(s, 'stats', 'charts', 1)).toBe(false)
    expect(moveCard(s, 'stats', 'charts', -1)).toBe(true)
    expect(orderedCards(s, 'stats').filter(c => c.group === 'effort').map(c => c.id)).toEqual(['charts', 'time'])
  })

  it('a part with every card hidden is gone, and reset brings it back', () => {
    const s = {}
    for (const c of PAGES.stats.filter(c => c.group === 'effort')) setCardState(s, 'stats', c.id, 'hidden')
    expect(groupHidden(s, 'stats', 'effort')).toBe(true)
    resetLayout(s, 'stats')
    expect(groupHidden(s, 'stats', 'effort')).toBe(false)
    expect(isCustom(s, 'stats')).toBe(false)
  })

  it('moves whole sections and drops an unknown id; the built-in order is not stored', () => {
    const s = {}
    const offered = ['overview', 'body', 'lifts', 'effort']
    expect(placeSection(s, offered, 'lifts', 'overview')).toBe(true)
    expect(statsSectionOrder(s)).toEqual(['lifts', 'overview', 'body', 'effort'])
    expect(sortSections(s, ['overview', 'lifts'])).toEqual(['lifts', 'overview'])
    expect(statsSectionOrder({ statsSectionOrder: ['lifts', 'nope', 'lifts', 'overview'] })).toEqual(['lifts', 'effort', 'overview', 'body'])
    expect(moveSection(s, offered, 'lifts', -1)).toBe(false)
    expect(moveSection(s, offered, 'lifts', 1)).toBe(true)
    expect(moveSection(s, offered, 'lifts', 1)).toBe(true)
    expect('statsSectionOrder' in s).toBe(false)
  })

  it('a card edit does not undo a section move, and reset clears both', () => {
    const s = {}
    placeSection(s, ['overview', 'body', 'lifts', 'effort'], 'effort', 'overview')
    setCardState(s, 'stats', 'recent', 'hidden')
    expect(statsSectionOrder(s)[0]).toBe('effort')
    expect(cardState(s, 'stats', 'recent')).toBe('hidden')
    resetLayout(s, 'stats')
    expect(statsSectionOrder(s)).toEqual(['overview', 'body', 'lifts', 'effort'])
    expect(cardState(s, 'stats', 'recent')).toBe('shown')
  })

  it('puts a dragged card where it was dropped', () => {
    const s = {}
    expect(placeCard(s, 'stats', 'recent', 'totals')).toBe(true)
    expect(orderedCards(s, 'stats').map(c => c.id).slice(0, 2)).toEqual(['recent', 'totals'])
    expect(placeCard(s, 'stats', 'recent', 'recent')).toBe(false)
  })
})
