import type { Network } from './neural'
import { Engine } from './engine'
import { defaults } from './config'
import { collect } from './metrics'
import { hz, type WorldConfig } from './contracts'
const neural = { controller: 'neural', mutation: 0 } as const
type Arm = Partial<WorldConfig> & { shift?: boolean; fresh?: boolean }
export const presets: Record<string, Record<string, Arm>> = {
  'ฐาน A / B / C': {
    'A เหมือนกัน': { variation: 0, mutation: 0 },
    'B หลากหลาย': { mutation: 0 },
    'C กลายพันธุ์': {},
  },
  'AI A · เปรียบเทียบตัวควบคุม': {
    Random: { controller: 'random', mutation: 0 },
    Rules: { mutation: 0 },
    Neural: { ...neural, brainRate: 0 },
    Evolution: neural,
  },
  'AI B · อัตรากลายพันธุ์สมอง': Object.fromEntries(
    [0, 1, 3, 15].map((brainRate) => [brainRate + '%', { ...neural, brainRate }]),
  ),
  'AI C · กายภาพเหมือนกัน': {
    Neural: { ...neural, variation: 0, brainRate: 0 },
    Evolution: { ...neural, variation: 0 },
  },
  'AI D · เปลี่ยนอุณหภูมิ': {
    Neural: { ...neural, shift: true, brainRate: 0 },
    Evolution: { ...neural, shift: true },
  },
  'AI E · ทดสอบสภาพใหม่': {
    ต้นทาง: neural,
    โลกใหม่: { ...neural, brainRate: 0 },
    อาหารน้อย: { ...neural, brainRate: 0, abundance: 25, regeneration: 2 },
    'สมองสุ่ม · โลกใหม่': { ...neural, brainRate: 0, fresh: true },
    'สมองสุ่ม · อาหารน้อย': { ...neural, brainRate: 0, abundance: 25, regeneration: 2, fresh: true },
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
  source?: Network[],
  capture?: (values: Network[]) => void,
) {
  const half = Math.floor(ticks / 2)
  const shockTick = arm.shockTick ?? (arm.shockLoss ? half : 0)
  const e = new Engine({ ...defaults, ...arm, seed, shockTick }, undefined, source)
  const initial = collect(e)
  const events: typeof e.events = []
  const population = [initial.population],
    populationTicks = [0]
  let diversitySum = 0,
    windows = 0
  let before,
    after,
    recovery,
    low = initial.population,
    high = low,
    dropped = false
  for (let i = 1; i <= ticks && e.organisms.length; i++) {
    if (i === half) {
      if (!shockTick) before = collect(e)
      if (shift) e.update({ ...e.config, temperature: 58 })
    }
    const shock = e.step()
    for (const event of e.events)
      if (event.type === 'ENVIRONMENT' || event.type === 'POPULATION_EXTINCT') events.push(event)
    e.events.length = 0
    if (shock) {
      before = shock.before
      after = shock.after
    } else if (i === half && !shockTick) after = collect(e)
    const n = e.organisms.length
    low = Math.min(low, n)
    high = Math.max(high, n)
    if ((shift || shockTick) && before && n < before.population) dropped = true
    if (before && dropped && n >= before.population) recovery ??= (i - (shockTick || half)) / hz
    if (i % hz === 0 && e.activity.diversity !== null) {
      diversitySum += e.activity.diversity
      windows++
    }
    if (i % (10 * hz) === 0 || i === ticks || !n) {
      population.push(n)
      populationTicks.push(i)
    }
    if (i % 300 === 0) progress?.(i)
  }
  const end = collect(e)
  capture?.(e.activity.exportNetworks())
  return {
    seed,
    initial,
    horizon: ticks,
    population,
    populationTicks,
    transfer: source
      ? {
          available: source.length,
          selected: Math.min(source.length, initial.population),
          copies: Math.max(0, initial.population - source.length),
        }
      : null,
    behavior: windows ? diversitySum / windows : null,
    before,
    after,
    end,
    low,
    high,
    recovery,
    lifespan: end.deaths ? e.life / end.deaths : null,
    efficiency: e.spent ? e.absorbed / e.spent : null,
    events,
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
  for (let i = 0; i < b.runs; i++) {
    let source: Network[] | undefined
    for (const [index, [arm, { fresh, ...c }]] of arms.entries()) {
      if (source && !source.length) break
      const row = run(
        source ? (b.seed + i + 100000) % 1000000000 : b.seed + i,
        b.ticks,
        c,
        (n) =>
          send({
            id: b.id,
            progress: (i * arms.length + index + n / b.ticks) / (arms.length * b.runs),
          }),
        fresh ? undefined : source,
        arm === 'ต้นทาง'
          ? (nets) => {
              source = nets
            }
          : undefined,
      )
      results.push({ ...row, arm })
    }
  }
  send({ id: b.id, results })
}
