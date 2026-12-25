// Which Stats cards drew anything on their last render. The Customize sheet leaves out a card
// that would show nothing today, and says so for one that was turned back on with nothing yet.
const live = { stats: new Map() }
const subs = new Set()
let version = 0

export function reportCard(page, id, has) {
  const m = live[page]
  if (!m || m.get(id) === has) return
  m.set(id, has)
  version++
  for (const f of subs) f()
}

export const cardLive = (page, id) => live[page]?.get(id)
export const liveVersion = () => version
export function subscribeLive(f) { subs.add(f); return () => subs.delete(f) }
export function resetLive() { for (const m of Object.values(live)) m.clear(); version++ }
