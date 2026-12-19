import { describe, expect, it } from 'vitest'
import RAW from './body-paths.js'
import GEO, { LAT_INDEX } from './back-regions.js'

describe('the split back', () => {
  it('moves the lat paths out of the mid-back and leaves every other path in place', () => {
    for (const body of ['male', 'female']) {
      const raw = RAW[body].back.p['upper-back']
      const geo = GEO[body].back.p
      const lat = new Set(LAT_INDEX[body])
      expect(geo.lats).toEqual(LAT_INDEX[body].map(i => raw[i]))
      expect(geo['upper-back']).toEqual(raw.filter((_, i) => !lat.has(i)))
      expect(GEO[body].front.p.lats).toBeUndefined()
      expect(GEO[body].front.p['front-deltoid']).toEqual(RAW[body].front.p['front-deltoid'])
    }
  })
})
