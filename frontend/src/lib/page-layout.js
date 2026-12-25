// Stats is yours to arrange. A card can be shown, folded to one line, or hidden, and moved
// among the other cards of its own part. The parts themselves move too (upstream 1.4.7, #1833):
// Overview, Body, Lifts, Effort. Home stays as it is until that page gets the same sheet.
//
// Stored with the rest of the profile:
//   S.layout = { stats: { order: [ids], hidden: [ids], folded: [ids] } }
//   S.statsSectionOrder = ['lifts', 'overview', 'body', 'effort']
// The part order is its own field. An older copy that rewrites S.layout.stats from the three
// lists it knows would drop a field it had never seen.
// Nothing stored is the page as it always was. An unknown id is ignored. A card missing from
// `order` (new in this version) keeps its built-in place.
//
// `needs` is the module the card belongs to. With it off the card is not offered.

import { isOn } from './modules.js'

export const PAGES = {
  stats: [
    { id: 'totals', label: 'Totals', group: 'overview' },
    { id: 'activity', label: 'Activity — last 12 months', group: 'overview' },
    { id: 'month', label: 'Your month', group: 'overview', needs: 'motivation' },
    { id: 'recent', label: 'Recent workouts', group: 'overview' },
    { id: 'rewards', label: 'Rewards', group: 'overview', needs: 'motivation' },
    { id: 'muscles', label: 'Muscle balance', group: 'body' },
    { id: 'weekly', label: 'Sets this week', group: 'body' },
    { id: 'links', label: 'Measurements', group: 'body', needs: 'body' },
    { id: 'strength', label: 'Strength levels', group: 'lifts', needs: 'strength' },
    { id: 'time', label: 'Time per exercise', group: 'effort' },
    { id: 'charts', label: 'Charts:', group: 'effort' },
  ],
}

export const groupOf = c => c?.group

export const GROUP_LABELS = { overview: 'Overview', body: 'Body', lifts: 'Lifts', effort: 'Effort' }

const list = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : [])

export const STATS_SECTIONS = Object.keys(GROUP_LABELS)
const storedSections = S => [...new Set(list(S?.statsSectionOrder).filter(id => STATS_SECTIONS.includes(id)))]

/** The four parts in drawing order. A part the stored order lacks keeps its built-in place. */
export function statsSectionOrder(S) {
  const order = storedSections(S)
  if (!order.length) return [...STATS_SECTIONS]
  const out = [...order]
  STATS_SECTIONS.forEach((id, i) => {
    if (out.includes(id)) return
    let at = 0
    for (let j = i - 1; j >= 0; j--) {
      const k = out.indexOf(STATS_SECTIONS[j])
      if (k >= 0) { at = k + 1; break }
    }
    out.splice(at, 0, id)
  })
  return out
}

export const sortSections = (S, ids) => statsSectionOrder(S).filter(id => ids.includes(id))

function storeSections(s, order) {
  if (order.every((id, i) => id === STATS_SECTIONS[i])) delete s.statsSectionOrder
  else s.statsSectionOrder = order
}

/** Puts part `id` where `targetId` is, among the parts `offered`. The rest keep their places. */
export function placeSection(s, offered, id, targetId) {
  const order = statsSectionOrder(s)
  const peers = order.filter(x => offered.includes(x))
  const from = peers.indexOf(id), to = peers.indexOf(targetId)
  if (from < 0 || to < 0 || from === to) return false
  peers.splice(from, 1)
  peers.splice(to, 0, id)
  let k = 0
  storeSections(s, order.map(x => (offered.includes(x) ? peers[k++] : x)))
  return true
}

export function moveSection(s, offered, id, dir) {
  const peers = statsSectionOrder(s).filter(x => offered.includes(x))
  const other = peers[peers.indexOf(id) + dir]
  return !!other && peers.includes(id) && placeSection(s, offered, id, other)
}

export function layoutOf(S, page) {
  const known = new Set((PAGES[page] || []).map(c => c.id))
  const raw = (S && S.layout && S.layout[page]) || {}
  const only = v => [...new Set(list(v).filter(id => known.has(id)))]
  const hidden = only(raw.hidden)
  return { order: only(raw.order), hidden, folded: only(raw.folded).filter(id => !hidden.includes(id)) }
}

export function cardState(S, page, id) {
  const l = layoutOf(S, page)
  return l.hidden.includes(id) ? 'hidden' : l.folded.includes(id) ? 'folded' : 'shown'
}

export function orderedCards(S, page) {
  const cards = PAGES[page] || []
  const { order } = layoutOf(S, page)
  if (!order.length) return cards
  const byId = new Map(cards.map(c => [c.id, c]))
  const out = order.map(id => byId.get(id)).filter(Boolean)
  cards.forEach((c, i) => {
    if (order.includes(c.id)) return
    let at = 0
    for (let j = i - 1; j >= 0; j--) {
      const k = out.indexOf(cards[j])
      if (k >= 0) { at = k + 1; break }
    }
    out.splice(at, 0, c)
  })
  return out
}

export function arrange(S, page, ids) {
  const have = new Set(ids)
  const { hidden } = layoutOf(S, page)
  return orderedCards(S, page).map(c => c.id).filter(id => have.has(id) && !hidden.includes(id))
}

export function groupHidden(S, page, group) {
  const { hidden } = layoutOf(S, page)
  const mine = (PAGES[page] || []).filter(c => groupOf(c) === group)
  return mine.length > 0 && mine.every(c => hidden.includes(c.id))
}

export function isCustom(S, page) {
  const l = layoutOf(S, page)
  return l.order.length > 0 || l.hidden.length > 0 || l.folded.length > 0 || (page === 'stats' && storedSections(S).length > 0)
}

function slot(s, page) {
  const l = layoutOf(s, page)
  s.layout = { ...(s.layout && typeof s.layout === 'object' && !Array.isArray(s.layout) ? s.layout : {}), [page]: l }
  return l
}

export function setCardState(s, page, id, state) {
  const l = slot(s, page)
  l.hidden = l.hidden.filter(x => x !== id)
  l.folded = l.folded.filter(x => x !== id)
  if (state === 'hidden') l.hidden.push(id)
  if (state === 'folded') l.folded.push(id)
}

export function moveCard(s, page, id, dir) {
  const all = orderedCards(s, page)
  const me = all.find(c => c.id === id)
  if (!me) return false
  const peers = all.filter(c => groupOf(c) === groupOf(me))
  const i = peers.indexOf(me), other = peers[i + dir]
  if (!other) return false
  const ids = all.map(c => c.id)
  const a = ids.indexOf(id), b = ids.indexOf(other.id)
  ids[a] = other.id; ids[b] = id
  slot(s, page).order = ids
  return true
}

export function placeCard(s, page, id, targetId) {
  const ids = orderedCards(s, page).map(c => c.id)
  const a = ids.indexOf(id), b = ids.indexOf(targetId)
  if (a < 0 || b < 0 || a === b) return false
  ids.splice(a, 1)
  ids.splice(b, 0, id)
  slot(s, page).order = ids
  return true
}

export function resetLayout(s, page) {
  if (page === 'stats') delete s.statsSectionOrder
  if (!s.layout || typeof s.layout !== 'object') return
  const { [page]: _gone, ...rest } = s.layout
  s.layout = rest
}

/** Cards the Customize sheet may list: the module is on. */
export function offeredCards(S, page) {
  return orderedCards(S, page).filter(c => !c.needs || isOn(S, c.needs))
}
