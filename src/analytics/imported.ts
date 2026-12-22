import { z } from 'zod'
import { describe, interval } from './stats'
import { valid } from '../engine/config'
import type { WorldConfig } from '../engine/contracts'
const result = z.object({
  seed: z.int().nonnegative(),
  population: z.int().nonnegative(),
  tick: z.int().nonnegative(),
})
const config = z.custom<WorldConfig>((v) => !!v && typeof v === 'object' && valid(v as WorldConfig))
const experiment = z.object({
  name: z.string().max(120),
  config: z.tuple([config, config]),
  horizon: z.int().positive(),
  runs: z
    .array(z.object({ seed: z.int(), a: result, b: result }))
    .min(1)
    .max(1000),
})
export function imported(input: unknown) {
  const file = z
    .object({ studies: z.array(experiment).max(20).optional(), comparison: experiment.optional() })
    .parse(input)
  const studies = file.studies ?? (file.comparison ? [file.comparison] : [])
  if (!studies.length) throw Error('ไม่มีผลเปรียบเทียบ')
  return studies.map((study) => {
    const seeds = new Set<number>()
    for (const row of study.runs) {
      if (
        seeds.has(row.seed) ||
        [row.a, row.b].some(
          (arm) =>
            arm.seed !== row.seed ||
            arm.tick > study.horizon ||
            (arm.population > 0 && arm.tick !== study.horizon),
        )
      )
        throw Error('คู่ Seed หรือระยะเวลาไม่ตรงกัน')
      seeds.add(row.seed)
    }
    const delta = study.runs.map((r) => r.b.population - r.a.population)
    return {
      name: study.name,
      horizon: study.horizon,
      n: seeds.size,
      A: describe(study.runs.map((r) => r.a.population))!.mean,
      B: describe(study.runs.map((r) => r.b.population))!.mean,
      delta: describe(delta)!.mean,
      ci95: interval(delta)?.join(' … '),
    }
  })
}
