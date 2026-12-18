import { it, expect } from 'vitest'
import type { WorldSnapshot } from '@/engine/contracts'
import { Motion, turn } from './motion'

function frame(tick: number): WorldSnapshot {
  return { version: 1, tick, organisms: [], food: [] }
}

it('rotates by the shortest path across the heading wrap', () => {
  const halfway = turn(Math.PI - 0.15, -Math.PI + 0.15, 0.5)
  expect(halfway).toBeCloseTo(Math.PI)
})
it('smooths uneven one- and two-tick packets without predicting past the worker', () => {
  const motion = new Motion()
  let cursor = 0,
    latest = 0
  for (let ms = 0; ms <= 1200; ms += 10) {
    if (ms % 50 === 0) {
      latest = Math.floor(ms * 0.03)
      motion.push(frame(latest))
    }
    const { from, to, t } = motion.sample(ms, 1)
    const value = from.tick + (to.tick - from.tick) * t
    expect(value).toBeGreaterThanOrEqual(cursor)
    expect(value).toBeLessThanOrEqual(latest)
    if (ms >= 200) expect(value - cursor).toBeCloseTo(0.3, 1)
    cursor = value
  }
  expect(motion.sample(1900, 1).t).toBe(1)
})
it('discards old frames on reset and handles playback at 5x', () => {
  const motion = new Motion()
  motion.push(frame(120))
  motion.sample(0, 1)
  motion.push(frame(0))
  expect(motion.sample(20, 5).to.tick).toBe(0)
  motion.push(frame(8))
  motion.sample(70, 5)
  motion.push(frame(15))
  const { from, to, t } = motion.sample(120, 5)
  expect(from.tick).toBe(0)
  expect(to.tick).toBe(8)
  expect(t).toBeGreaterThan(0)
  expect(t).toBeLessThan(1)
})
