import type { WorldSnapshot, SimulationMetrics, Organism } from './contracts'
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
const r = random(52)
const int = (n: number) => Math.floor(r() * n)
const organisms: Organism[] = []
// Normalized microscope field. Keep specimens apart for pointer selection.
while (organisms.length < 32) {
  const x = 6 + int(89),
    y = 9 + int(83)
  if (organisms.some((o) => Math.hypot(o.x - x, o.y - y) < 11)) continue
  organisms.push({
    version: 1,
    x,
    y,
    kind: [0, 1, 0, 2, 3, 1, 0][organisms.length % 7],
    id: 'ORG-' + (1001 + organisms.length),
    age: 10 + int(200),
    generation: 1 + int(6),
    energy: 40 + int(60),
    genome: {
      version: 1,
      speed: 1 + int(40) / 10,
      vision: 20 + int(70),
      metabolism: 1 + int(19) / 10,
      size: 10 + int(13),
    },
  })
}
export const demo: WorldSnapshot = {
  version: 1,
  organisms,
  food: Array.from({ length: 348 }, () => ({
    version: 1,
    x: r() * 100,
    y: r() * 100,
    energy: r(),
  })),
}
export const metrics: SimulationMetrics = {
  version: 1,
  population: 120,
  food: 348,
  energy: 76.4,
  births: 38,
  deaths: 12,
  diversity: 0.82,
  tick: 0,
}
