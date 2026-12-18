import type { Behavior, FoodResource, Organism, WorldConfig } from './contracts'
import { distance2 } from './grid'
import { terrain, type Land } from './world'
export interface Perception {
  food?: FoodResource
  canClone: boolean
  tick: number
}
export interface BehaviorController {
  decide(o: Readonly<Organism>, sense: Perception, c: WorldConfig): Exclude<Behavior, 'DEAD'>
}
export const rules: BehaviorController = {
  decide(o, { food, canClone, tick }, c) {
    if (food && distance2(o, food) <= (o.genome.size + 5) ** 2) return 'EATING'
    if (canClone) return 'REPRODUCING'
    if (food) return 'SEEKING_FOOD'
    if (o.energy < c.restThreshold * o.maxEnergy && (tick + o.birthTick) % 120 < 30)
      return 'RESTING'
    return 'WANDERING'
  },
}
export function expense(o: Organism, c: WorldConfig, land: Land) {
  const { x, y } = o.velocity
  return (
    (o.genome.metabolism + 0.032 * o.genome.size + (x * x + y * y) * c.activityCost) *
      terrain[land].cost +
    0.045 * Math.abs(c.temperature - 24)
  )
}
