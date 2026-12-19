import type { WorldConfig } from './contracts'
export const defaults: WorldConfig = {
  version: 1,
  controller: 'rules',
  decisionHz: 10,
  sharedBrain: false,
  brainScale: 100,
  brainRate: 3,
  brainStrength: 10,
  population: 100,
  abundance: 75,
  regeneration: 8,
  mutation: 5,
  strength: 10,
  variation: 100,
  shockTick: 0,
  shockLoss: 50,
  temperature: 24,
  seed: 48291,
  width: 2400,
  height: 1600,
  maxPopulation: 1000,
  maxFood: 400,
  cellSize: 120,
  lifespan: 120,
  maturity: 12,
  cooldown: 18,
  transfer: 0.38,
  threshold: 0.8,
  restThreshold: 0.28,
  activityCost: 0.00023,
  nutrition: 32,
}
export const presets: Record<string, WorldConfig> = {
  ระบบนิเวศสมดุล: defaults,
  ทรัพยากรขาดแคลน: { ...defaults, abundance: 15, regeneration: 1 },
  อาหารอุดมสมบูรณ์: { ...defaults, abundance: 100, regeneration: 20 },
  สภาพแวดล้อมรุนแรง: { ...defaults, temperature: 48, abundance: 25 },
}
export const bounds = {
  population: [1, 1000],
  abundance: [0, 100],
  regeneration: [0, 50],
  mutation: [0, 100],
  temperature: [-20, 60],
  seed: [0, 999999999],
}
export type Field = keyof typeof bounds
export const fields = Object.keys(bounds) as Field[]
export function valid(c: WorldConfig) {
  const integer = (n: number, min: number, max: number) =>
    Number.isInteger(n) && n >= min && n <= max
  const rate = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1
  return (
    c?.version === 1 &&
    ['rules', 'random', 'neural'].includes(c.controller) &&
    [5, 10, 15, 30].includes(c.decisionHz) &&
    typeof c.sharedBrain === 'boolean' &&
    integer(c.brainScale, 0, 200) &&
    integer(c.brainRate, 0, 100) &&
    integer(c.brainStrength, 0, 100) &&
    fields.every((k) => integer(c[k], bounds[k][0], bounds[k][1])) &&
    integer(c.strength, 0, 100) &&
    integer(c.variation, 0, 100) &&
    integer(c.shockTick, 0, 1000000) &&
    integer(c.shockLoss, 0, 100) &&
    integer(c.width, 400, 12000) &&
    integer(c.height, 400, 12000) &&
    integer(c.cellSize, 20, 1000) &&
    integer(c.maxPopulation, c.population, 5000) &&
    integer(c.maxFood, 0, 10000) &&
    integer(c.lifespan, 1, 86400) &&
    integer(c.maturity, 1, 86400) &&
    integer(c.cooldown, 1, 86400) &&
    integer(c.nutrition, 1, 1000) &&
    rate(c.threshold) &&
    rate(c.transfer) &&
    c.transfer > 0 &&
    c.transfer < c.threshold &&
    rate(c.restThreshold) &&
    rate(c.activityCost)
  )
}
