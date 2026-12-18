import type { WorldConfig } from './contracts'
export const defaults: WorldConfig = {
  version: 1,
  population: 120,
  abundance: 75,
  regeneration: 5,
  mutation: 2,
  temperature: 24,
  seed: 48291,
}
export const presets: Record<string, WorldConfig> = {
  'Balanced Ecosystem': defaults,
  'Resource Scarcity': { ...defaults, abundance: 15, regeneration: 1 },
  'High Mutation': { ...defaults, mutation: 18 },
  'Harsh Environment': { ...defaults, temperature: 48, abundance: 25 },
}
export const bounds = {
  population: [10, 500],
  abundance: [0, 100],
  regeneration: [0, 10],
  mutation: [0, 25],
  temperature: [-20, 60],
  seed: [0, 999999999],
}
export type Field = keyof typeof bounds
export const fields = Object.keys(bounds) as Field[]
export function valid(config: WorldConfig) {
  return (
    config?.version === 1 &&
    fields.every(
      (k) => Number.isInteger(config[k]) && config[k] >= bounds[k][0] && config[k] <= bounds[k][1],
    )
  )
}
