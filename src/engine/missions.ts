import { defaults } from './config'
import { hz, type WorldConfig } from './contracts'
import type { Engine } from './engine'

interface Mission {
  name: string
  hint: string
  world: WorldConfig
  seconds: number
  metric: 'births' | 'population'
  targets: [number, number, number]
  drops: number
}
export const missions: Mission[] = [
  {
    name: 'กำเนิดรุ่นใหม่',
    hint: 'โปรยอาหารให้เซลล์สะสมพลังงาน เมื่ออายุครบ 12 วินาที ตัวที่อิ่มพอจะแบ่งตัวได้',
    world: { ...defaults, population: 60, abundance: 10, regeneration: 2 },
    seconds: 20,
    metric: 'births',
    targets: [10, 25, 40],
    drops: 2,
  },
  {
    name: 'ฝ่าคลื่นร้อน',
    hint: 'ที่ 56°C เซลล์ใช้พลังงานมากขึ้น ลองลดความร้อนเมื่ออาหารเริ่มขาด',
    world: { ...defaults, seed: 48292, temperature: 56, abundance: 15, regeneration: 1 },
    seconds: 45,
    metric: 'population',
    targets: [20, 38, 55],
    drops: 3,
  },
  {
    name: 'ผู้รอดชีวิต',
    hint: 'วินาทีที่ 20 ประชากรจะหายไป 60% ให้เซลล์สมอง Neural สะสมอาหารล่วงหน้า แล้วช่วยผู้รอดชีวิต',
    world: {
      ...defaults,
      controller: 'neural',
      seed: 48293,
      temperature: 36,
      shockTick: 20 * hz,
      shockLoss: 60,
      abundance: 25,
      regeneration: 6,
    },
    seconds: 60,
    metric: 'population',
    targets: [10, 13, 16],
    drops: 3,
  },
]
export interface MissionRun {
  index: number
  drops: number
  cooledUntil: number
  finished: boolean
}
export function stars(m: Mission, score: number) {
  return m.targets.filter((goal) => score >= goal).length
}
export const portion = 80
export const coolSeconds = 15
export function assist(e: Engine, run: MissionRun, power: 'food' | 'cool') {
  if (run.finished) return false
  if (power === 'food') {
    if (!run.drops || e.food.size >= e.config.maxFood) return false
    run.drops--
    e.scatter(portion)
  } else {
    if (run.cooledUntil || e.config.temperature <= 24) return false
    run.cooledUntil = e.tick + coolSeconds * hz
    e.update({ ...e.config, temperature: 24 })
  }
  return true
}
export function afterMissionStep(e: Engine, run: MissionRun) {
  const mission = missions[run.index]
  if (e.tick === run.cooledUntil) e.update(mission.world)
  run.finished = !e.organisms.length || e.tick >= mission.seconds * hz
}
