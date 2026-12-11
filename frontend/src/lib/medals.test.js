import { describe, expect, it } from 'vitest'
import { medalCase } from './medals.js'

const now = new Date(2026, 10, 8, 12)

function month(ym, n, volume, records) {
  return Array.from({ length: n }, (_, i) => ({
    id: ym + '-' + i,
    d: ym + '-' + String(Math.min(i + 1, 28)).padStart(2, '0'),
    prs: i === 0 ? Array.from({ length: records }, (_, k) => 'ex-' + k) : [],
    entries: [{ id: '0025', sets: [{ w: i === 0 ? volume : 0, r: 1, done: true }] }],
  }))
}

describe('medalCase', () => {
  it('shows rewards from the first month that earned a medal', () => {
    expect(medalCase({ workouts: [] }, now)).toBeNull()
    const box = medalCase({ workouts: month('2026-11', 4, 1000, 1) }, now)
    expect(box.champions).toEqual([
      { id: 'workouts', ym: '2026-11', value: 4, tier: 1 },
      { id: 'volume', ym: '2026-11', value: 1000, tier: 1 },
      null,
    ])
    expect(box.shelf).toEqual([])
  })

  it('turns gold for the latest month that closed the goal, and a tie is enough', () => {
    const box = medalCase({
      workouts: [
        ...month('2026-10', 4, 10000, 0),
        ...month('2026-11', 4, 20000, 0),
      ],
    }, now)
    expect(box.champions[0]).toEqual({ id: 'workouts', ym: '2026-11', value: 4, tier: 3 })
    expect(box.champions[1]).toEqual({ id: 'volume', ym: '2026-11', value: 20000, tier: 3 })
  })

  it('keeps a shelf medal only when every goal of that month is closed', () => {
    const S = {
      workouts: [
        ...month('2026-09', 4, 10000, 2),
        ...month('2026-10', 4, 20000, 2),
        ...month('2026-11', 6, 12000, 2),
      ],
    }
    const box = medalCase(S, now)
    expect(box.champions[0]).toMatchObject({ id: 'workouts', ym: '2026-11', value: 6, tier: 3 })
    expect(box.champions[1]).toMatchObject({ id: 'volume', ym: '2026-10', value: 20000, tier: 3 })
    expect(box.champions[2]).toMatchObject({ id: 'records', ym: '2026-11', value: 2, tier: 3 })
    expect(box.shelf.map(medal => medal.ym)).toEqual(['2026-10'])
  })

  it('leaves the shelf empty when one goal of the month is missed', () => {
    const box = medalCase({
      workouts: [
        ...month('2026-10', 10, 20000, 2),
        ...month('2026-11', 12, 10000, 0),
      ],
    }, now)
    expect(box.champions[0]).toMatchObject({ ym: '2026-11', value: 12, tier: 3 })
    expect(box.champions[1]).toMatchObject({ ym: '2026-10', value: 20000, tier: 1 })
    expect(box.shelf).toEqual([])
  })
})
