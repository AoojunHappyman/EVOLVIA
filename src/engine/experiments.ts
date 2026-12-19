import { Engine } from './engine'
import { defaults } from './config'
import { collect } from './metrics'
import { hz, type WorldConfig } from './contracts'
type Arm = Partial<WorldConfig> & { shift?: boolean }
export const presets: Record<string, Record<string, Arm>> = {
  'ฐาน A / B / C': {
    'A เหมือนกัน': { variation: 0, mutation: 0 },
    'B หลากหลาย': { mutation: 0 },
    'C กลายพันธุ์': {},
  },
  'A · การกลายพันธุ์': { ปิด: { mutation: 0, variation: 0 }, เปิด: { variation: 0 } },
  'B · อาหาร': {
    อุดม: { abundance: 100, regeneration: 20 },
    ขาดแคลน: { abundance: 15, regeneration: 1 },
  },
  'C · อุณหภูมิ': { คงที่: {}, ร้อนขึ้น: { shift: true } },
  'D · คอขวด': { ควบคุม: {}, 'ลด 80%': { shockLoss: 80 } },
  'E · อัตราต่อยีน': { '1%': { mutation: 1 }, '5%': {}, '25%': { mutation: 25 } },
}
export type Batch = { id: number; preset: string; seed: number; runs: number; ticks: number }
export function validBatch(b: Batch) {
  return (
    !!b &&
    Number.isSafeInteger(b.id) &&
    b.id > 0 &&
    typeof b.preset === 'string' &&
    Object.hasOwn(presets, b.preset) &&
    Number.isInteger(b.seed) &&
    b.seed >= 0 &&
    b.seed <= 999999990 &&
    Number.isInteger(b.runs) &&
    b.runs >= 1 &&
    b.runs <= 10 &&
    Number.isInteger(b.ticks) &&
    b.ticks >= 60 &&
    b.ticks <= 10800
  )
}
export function run(
  seed: number,
  ticks: number,
  { shift, ...arm }: Arm = {},
  progress?: (n: number) => void,
) {
  const half = Math.floor(ticks / 2)
  const e = new Engine({ ...defaults, ...arm, seed, shockTick: arm.shockLoss ? half : 0 })
  const initial = collect(e)
  let before,
    after,
    recovery,
    low = initial.population,
    high = low,
    dropped = false
  for (let i = 1; i <= ticks && e.organisms.length; i++) {
    if (i === half) {
      if (!arm.shockLoss) before = collect(e)
      if (shift) e.update({ ...e.config, temperature: 58 })
    }
    const shock = e.step()
    if (shock) {
      before = shock.before
      after = shock.after
    } else if (i === half) after = collect(e)
    const n = e.organisms.length
    low = Math.min(low, n)
    high = Math.max(high, n)
    if ((shift || arm.shockLoss) && before && n < before.population) dropped = true
    if (before && dropped && n >= before.population) recovery ??= (i - half) / hz
    if (i % 300 === 0) progress?.(i)
  }
  const end = collect(e)
  return {
    seed,
    initial,
    before,
    after,
    end,
    low,
    high,
    recovery,
    lifespan: end.deaths ? e.life / end.deaths : null,
    efficiency: e.spent ? e.absorbed / e.spent : null,
    events: e.events.filter((v) => v.type === 'ENVIRONMENT' || v.type === 'POPULATION_EXTINCT'),
  }
}
export type Result = ReturnType<typeof run> & { arm: string }
export type Response = { id: number } & (
  { progress: number } | { results: Result[] } | { error: string }
)
export function batch(b: Batch, send: (v: Response) => void) {
  if (!validBatch(b)) throw Error('Invalid batch')
  const results: Result[] = [],
    arms = Object.entries(presets[b.preset])
  for (let i = 0; i < b.runs; i++)
    for (const [arm, c] of arms) {
      const row = run(b.seed + i, b.ticks, c, (n) =>
        send({ id: b.id, progress: (results.length + n / b.ticks) / (arms.length * b.runs) }),
      )
      results.push({ ...row, arm })
    }
  send({ id: b.id, results })
}
