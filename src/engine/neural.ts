import type { WorldConfig, Organism } from './contracts'
import { hz } from './contracts'
import type { Observation, BehaviorAction } from './behavior'
import { terrain } from './world'
export const topology = '14-16-8-5'
export const sizes = [14, 16, 8, 5] as const
export const offsets = [0, 14, 30, 38] as const
export const layers = [
  { start: 0, width: 14, count: 16, weights: 0 },
  { start: 14, width: 16, count: 8, weights: 224 },
  { start: 30, width: 8, count: 5, weights: 352 },
] as const
export const weightCount = 392,
  parameters = 421,
  limit = 5
export interface Network {
  version: 1
  topology: typeof topology
  values: Float32Array
}
export function validate(n: Network) {
  if (
    n?.version !== 1 ||
    n.topology !== topology ||
    !(n.values instanceof Float32Array) ||
    n.values.length !== parameters ||
    !n.values.every((x) => Number.isFinite(x) && Math.abs(x) <= limit)
  )
    throw Error('Invalid neural genome')
}
export function distance(a: Network, b: Network) {
  let sum = 0
  for (let i = 0; i < parameters; i++) sum += Math.abs(a.values[i] - b.values[i])
  return sum / (parameters * 2 * limit)
}
const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v))
export function brain(c: WorldConfig, r: () => number, parent?: Network) {
  const values = new Float32Array(parameters)
  const network: Network = { version: 1, topology, values }
  let weights = 0,
    biases = 0,
    max = 0,
    total = 0
  if (parent) {
    validate(parent)
    values.set(parent.values)
    for (let i = 0; i < parameters; i++) {
      if (r() >= c.brainRate / 100) continue
      const old = values[i]
      values[i] = clamp(old + ((2 * r() - 1) * c.brainStrength) / 100, -limit, limit)
      const change = Math.abs(values[i] - old)
      if (!change) continue
      if (i < weightCount) weights++
      else biases++
      total += change
      max = Math.max(max, change)
    }
  } else {
    for (const l of layers) {
      const scale = (Math.sqrt(6 / (l.width + l.count)) * c.brainScale) / 100
      for (let i = 0; i < l.width * l.count; i++) values[l.weights + i] = (2 * r() - 1) * scale
    }
  }
  validate(network)
  return {
    network,
    activation: new Float32Array(43),
    tick: 0,
    mutation: {
      weights,
      biases,
      max,
      mean: total / (weights + biases || 1),
      distance: parent ? distance(network, parent) : null,
    },
  }
}
export type Brain = ReturnType<typeof brain>
// Birth-time validation keeps the immutable parameter bank out of the hot path.
export function forward(b: Brain) {
  const a = b.activation,
    p = b.network.values
  if (a.length !== 43 || p.length !== parameters || b.network.topology !== topology)
    throw Error('Invalid dimensions')
  for (let i = 0; i < 14; i++) if (!Number.isFinite(a[i])) throw Error('Invalid observation')
  for (const l of layers) {
    let cursor = l.weights
    for (let j = 0; j < l.count; j++) {
      const index = l.start + l.width + j
      let v = p[weightCount + index - 14]
      for (let k = l.start; k < l.start + l.width; k++) v += a[k] * p[cursor++]
      if (!Number.isFinite(v)) throw Error('Invalid activation')
      a[index] = index > 38 ? 1 / (1 + Math.exp(-v)) : Math.tanh(v)
    }
  }
  return a
}
export function perceive(
  a: Float32Array,
  o: Organism,
  s: Observation,
  c: WorldConfig,
  foods: number,
  neighbors: number,
  lake: { x: number; y: number; radius: number },
  previous: number,
) {
  const dx = s.foodDx ?? 0,
    dy = s.foodDy ?? 0,
    v = o.genome.vision
  const cos = Math.cos(o.heading),
    sin = Math.sin(o.heading)
  const wall = Math.min(
    o.x,
    o.y,
    c.width - o.x,
    c.height - o.y,
    Math.hypot(o.x - lake.x, o.y - lake.y) - lake.radius,
  )
  a[0] = clamp(o.energy / o.maxEnergy)
  a[1] = clamp(o.age / (hz * c.lifespan))
  a[2] = Number(s.canClone)
  a[3] = clamp((dx * cos + dy * sin) / v, -1)
  a[4] = clamp((dy * cos - dx * sin) / v, -1)
  a[5] = s.foodDx === null ? 0 : clamp(1 - Math.hypot(dx, dy) / v)
  a[6] = Number(s.foodDx !== null)
  a[7] = clamp(foods / 10)
  a[8] = clamp(neighbors / 20)
  a[9] = clamp(1 - wall / v)
  a[10] = clamp((terrain[s.land].cost - 1) / 0.65)
  a[11] = clamp(Math.abs(s.temperature - 24) / 44)
  a[12] = clamp(Math.hypot(o.velocity.x, o.velocity.y) / o.genome.speed)
  a[13] = clamp(previous)
}
export type Intent = { turn: number; power: number; eat: boolean; rest: boolean; breed: boolean }
export function decode(a: Float32Array): Intent {
  if (a.length !== 43) throw Error('Expected 43 activations')
  for (let i = 38; i < 43; i++) if (!Number.isFinite(a[i])) throw Error('Invalid action')
  return {
    turn: clamp(a[38], -1),
    power: clamp(a[39]),
    eat: a[40] >= 0.5,
    rest: a[41] >= 0.65,
    breed: a[42] >= 0.5,
  }
}
export function decideAction(intent: Intent, s: Observation): BehaviorAction {
  if (intent.eat && s.canEat) return 'EATING'
  if (intent.breed && s.canClone) return 'REPRODUCING'
  return intent.rest ? 'RESTING' : 'WANDERING'
}
