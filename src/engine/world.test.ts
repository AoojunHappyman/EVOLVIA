import { it, expect } from 'vitest'
import { Clock, landscape, random } from './world'
import { defaults } from './config'
import { SpatialGrid } from './grid'
it('accumulates fixed ticks and drops excess delays', () => {
  const clock = new Clock()
  expect(clock.advance(20, 1)).toBe(0)
  expect(clock.advance(20, 1)).toBe(1)
  expect(clock.advance(100000, 5)).toBe(15)
})
it('creates reproducible terrain, safe spawns and rejects lake crossings', () => {
  const a = landscape(defaults),
    b = landscape({ ...defaults }),
    r = random(12)
  expect(a.lake).toEqual(b.lake)
  expect(a.lake).not.toEqual(landscape({ ...defaults, seed: 9 }).lake)
  for (let i = 0; i < 1000; i++) {
    const p = a.spawn(r, i % 2 === 0)
    expect(a.at(p.x, p.y)).not.toBe('water')
  }
  const { x, y, radius } = a.lake
  expect(a.clear({ x: x - 2 * radius, y }, { x: x + 2 * radius, y })).toBe(false)
  expect(a.at(-1, 0)).toBe('water')
})
it('queries exact radii across cell edges, moves and removes', () => {
  const g = new SpatialGrid(50),
    p = { x: 49, y: 49 },
    q = { x: 51, y: 51 }
  g.put(p)
  g.put(q)
  expect(g.near(p, 3)).toEqual([p, q])
  expect(g.near(p, 2)).toEqual([p])
  q.x = 160
  g.put(q)
  expect(g.near(p, 3)).toEqual([p])
  g.remove(q)
  expect(g.near(q, 1)).toEqual([])
})
