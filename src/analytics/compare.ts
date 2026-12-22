import { run } from '../engine/experiments'
import { defaults } from '../engine/config'
import type { WorldConfig } from '../engine/contracts'
import { describe, interval } from './stats'
export const pairs: Record<string, [Partial<WorldConfig>, Partial<WorldConfig>]> = {
  'Rules → Neural': [{}, { controller: 'neural' }],
  'Neural 0 → 3%': [
    { controller: 'neural', brainRate: 0 },
    { controller: 'neural', brainRate: 3 },
  ],
  'อาหารน้อย → สมดุล': [{ abundance: 15, regeneration: 1 }, {}],
  'ยีน 0 → 25%': [{ mutation: 0 }, { mutation: 25 }],
  'Random → Rules': [{ controller: 'random' }, {}],
  'เริ่ม 50 → 100': [{ population: 50 }, {}],
}
export function compare(
  name: string,
  iterations = 1000,
  progress = (n: number) => {
    void n
  },
) {
  if (
    !Object.hasOwn(pairs, name) ||
    !Number.isInteger(iterations) ||
    iterations < 100 ||
    iterations > 10000
  )
    throw Error('ชุดทดลองไม่ถูกต้อง')
  const runs = []
  for (let i = 0; i < 5; i++) {
    const seed = 48291 + i
    const outcomes = pairs[name].map((arm) => {
      const r = run(seed, 1800, arm)
      return {
        seed,
        tick: r.end.tick,
        population: r.end.population,
        births: r.end.births,
        deaths: r.end.deaths,
        success: r.end.success,
        efficiency: r.efficiency,
        recovery: r.recovery ?? null,
        extinct: Number(!r.end.population),
      }
    })
    runs.push({
      seed,
      a: outcomes[0],
      b: outcomes[1],
      delta: outcomes[1].population - outcomes[0].population,
    })
    progress((i + 1) * 19)
  }
  const delta = runs.map((r) => r.delta)
  return {
    name,
    iterations,
    seed: 42,
    horizon: 1800,
    config: pairs[name].map((a) => ({ ...defaults, ...a })),
    runs,
    a: describe(runs.map((r) => r.a.population)),
    b: describe(runs.map((r) => r.b.population)),
    difference: describe(delta),
    ci95: interval(delta, iterations),
  }
}
