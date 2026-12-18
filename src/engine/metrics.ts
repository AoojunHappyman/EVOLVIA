import { hz, type SimulationMetrics } from './contracts'
import type { Engine } from './engine'
export function collect(e?: Engine): SimulationMetrics {
  const m: SimulationMetrics = {
    version: 1,
    tick: e?.tick ?? 0,
    elapsed: (e?.tick ?? 0) / hz,
    population: e?.organisms.length ?? 0,
    food: e?.food.size ?? 0,
    births: e?.births ?? 0,
    deaths: e ? e.causes.OLD_AGE + e.causes.STARVATION : 0,
    energy: 0,
    age: 0,
    speed: 0,
    vision: 0,
    generation: 0,
    behaviors: { WANDERING: 0, RESTING: 0, REPRODUCING: 0, SEEKING_FOOD: 0, EATING: 0, DEAD: 0 },
    causes: e ? { ...e.causes } : { OLD_AGE: 0, STARVATION: 0 },
    generations: {},
  }
  for (const o of e?.organisms ?? []) {
    m.energy += (100 * o.energy) / o.maxEnergy
    m.age += o.age / hz
    m.speed += Math.hypot(o.velocity.x, o.velocity.y)
    m.vision += o.genome.vision
    m.generation = Math.max(m.generation, o.generation)
    m.behaviors[o.behavior]++
    m.generations[o.generation] = (m.generations[o.generation] ?? 0) + 1
  }
  for (const key of ['energy', 'age', 'speed', 'vision'] as const)
    m[key] = Number((m[key] / (m.population || 1)).toFixed(2))
  return m
}
