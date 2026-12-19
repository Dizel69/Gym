// The generated body drawing keeps the lats inside "upper-back". The tall paths reach the
// waist; those are the lats. The short ones above them stay the mid-back. body-paths.js
// is not edited: the split is by path index, the same indices the original map uses.
import PATHS from './body-paths.js'

const LAT_INDEX = {
  male: [1, 5],
  female: [1, 3],
}

function splitBack(view, body) {
  const list = view?.p?.['upper-back']
  if (!list) return view
  const lat = new Set(LAT_INDEX[body] || [])
  const lats = []
  const upper = []
  list.forEach((d, i) => (lat.has(i) ? lats : upper).push(d))
  return { ...view, p: { ...view.p, lats, 'upper-back': upper } }
}

export function splitLats(paths = PATHS) {
  const out = {}
  for (const [body, views] of Object.entries(paths)) {
    out[body] = { ...views, back: splitBack(views.back, body) }
  }
  return out
}

export { LAT_INDEX }
export default splitLats()
