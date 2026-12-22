import { hz, type Point, type WorldConfig } from './contracts'
export function random(seed: number) {
  return Object.assign(() => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296, {
    state: () => seed >>> 0,
  })
}
export class Clock {
  private fraction = 0
  advance(ms: number, speed: number) {
    this.fraction += Math.max(0, Math.min(ms, 100)) * speed * hz
    const count = Math.floor(this.fraction / 1000)
    this.fraction -= count * 1000
    return count
  }
}
export const terrain = {
  grass: { growth: 1, pace: 1, cost: 1 },
  forest: { growth: 0.78, pace: 0.84, cost: 1.18 },
  desert: { growth: 0.14, pace: 0.9, cost: 1.65 },
  water: { growth: 0, pace: 0, cost: 0 },
}
export type Land = keyof typeof terrain
export function landscape({ width, height, seed }: WorldConfig) {
  const r = random(seed ^ 789)
  const lake = {
    x: width * (0.3 + 0.4 * r()),
    y: height * (0.28 + 0.44 * r()),
    radius: Math.min(width, height) * (0.11 + r() * 0.07),
  }
  const phase = r() * 6.28
  function at(x: number, y: number): Land {
    if (
      x < 0 ||
      x >= width ||
      y < 0 ||
      y >= height ||
      (x - lake.x) ** 2 + (y - lake.y) ** 2 <= lake.radius ** 2
    )
      return 'water'
    const u = x / width,
      v = y / height
    const band = u + 0.095 * Math.sin(v * 10 + phase) + 0.04 * Math.sin(v * 23 + u * 4)
    return band < 0.31 ? 'forest' : band > 0.8 ? 'desert' : 'grass'
  }
  // Segment-to-circle distance prevents crossing the lake, even near a tangent.
  function clear(a: Point, b: Point) {
    const x = b.x - a.x,
      y = b.y - a.y
    const t = Math.min(
      1,
      Math.max(0, ((lake.x - a.x) * x + (lake.y - a.y) * y) / (x * x + y * y || 1)),
    )
    return (
      (a.x + t * x - lake.x) ** 2 + (a.y + t * y - lake.y) ** 2 > lake.radius ** 2 &&
      b.x >= 0 &&
      b.y >= 0 &&
      b.x < width &&
      b.y < height
    )
  }
  function spawn(rand: () => number, food = false) {
    for (let i = 0; i < 64; i++) {
      const x = rand() * width,
        y = rand() * height,
        land = at(x, y)
      if (land !== 'water' && (!food || rand() < terrain[land].growth)) return { x, y }
    }
    return { x: width * 0.5, y: height * 0.01 }
  }
  return { at, clear, spawn, lake }
}
