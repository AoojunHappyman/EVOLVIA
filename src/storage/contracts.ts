import { z } from 'zod'
import type { WorldConfig } from '../engine/contracts'
import { valid, defaults } from '../engine/config'
import { missions } from '../engine/missions'
export const engineVersion = '5.5.0'
const config = z.custom<WorldConfig>(
  (c) =>
    !!c &&
    typeof c === 'object' &&
    Object.keys(c).every((k) => Object.hasOwn(defaults, k)) &&
    valid(c as WorldConfig),
)
const tick = z.int().nonnegative()
const edit = z.discriminatedUnion('type', [
  z.object({ tick, type: z.literal('ASSIST'), power: z.enum(['food', 'cool']) }),
  z.object({ tick, type: z.literal('UPDATE_CONFIG'), config }),
])
export type Edit = z.infer<typeof edit>
export const checkpoint = z
  .object({
    schema: z.literal(1),
    engine: z.literal(engineVersion),
    initial: config,
    tick,
    mission: z
      .int()
      .min(0)
      .max(missions.length - 1)
      .nullable(),
    speed: z.number().refine((n) => [0.5, 1, 2, 5].includes(n)),
    edits: z.array(edit).max(100000),
    rng: z.int().nonnegative(),
    state: z.string().min(1),
    population: tick,
    births: tick,
    deaths: tick,
    dots: z.array(z.tuple([z.number(), z.number()])).max(5000),
  })
  .refine((v) =>
    v.edits.every(
      (e, i) =>
        e.tick <= v.tick &&
        (!i || v.edits[i - 1].tick <= e.tick) &&
        (v.mission === null) === (e.type === 'UPDATE_CONFIG'),
    ),
  )
export type Checkpoint = z.infer<typeof checkpoint>
export const recordSchema = z.object({
  id: z.uuid(),
  experimentId: z.uuid(),
  experimentName: z.string().trim().min(1).max(100).optional(),
  runId: z.uuid(),
  name: z.string().trim().min(1).max(80),
  started: z.iso.datetime(),
  updated: z.iso.datetime(),
  ended: z.iso.datetime().nullable(),
  phase: z.enum(['PAUSED', 'EXTINCT', 'FINISHED']),
  favorite: z
    .string()
    .regex(/^ORG-\d+$/)
    .optional(),
  point: checkpoint,
})
export type Saved = z.infer<typeof recordSchema>
export function decode(input: unknown) {
  const legacy = checkpoint.safeParse(input)
  if (legacy.success) {
    const time = new Date().toISOString()
    return recordSchema.parse({
      id: crypto.randomUUID(),
      experimentId: crypto.randomUUID(),
      runId: crypto.randomUUID(),
      name: 'นำเข้าจุดบันทึก',
      started: time,
      updated: time,
      ended: null,
      phase: legacy.data.population ? 'PAUSED' : 'EXTINCT',
      point: legacy.data,
    })
  }
  return recordSchema.parse(input)
}
