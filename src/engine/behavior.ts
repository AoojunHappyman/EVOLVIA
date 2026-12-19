import type { Behavior, Organism, WorldConfig } from './contracts'
import { terrain, type Land } from './world'
// Only primitive values cross the controller boundary. The engine owns targets.
export type Observation = Readonly<{
  tick: number
  birthTick: number
  energy: number
  maxEnergy: number
  restThreshold: number
  foodDx: number | null
  foodDy: number | null
  canEat: boolean
  canClone: boolean
  temperature: number
  land: Land
}>
export type BehaviorAction = Exclude<Behavior, 'DEAD'>
export interface BehaviorController {
  decide(observation: Observation): BehaviorAction
}
export function validateAction(request: unknown, sense: Observation): BehaviorAction {
  switch (request) {
    case 'EATING':
      return sense.canEat ? request : 'RESTING'
    case 'REPRODUCING':
      return sense.canClone ? request : 'RESTING'
    case 'SEEKING_FOOD':
      return sense.foodDx !== null ? request : 'RESTING'
    case 'WANDERING':
      return request
    default:
      return 'RESTING'
  }
}
export const rules: BehaviorController = {
  decide({ canEat, canClone, foodDx, energy, maxEnergy, restThreshold, tick, birthTick }) {
    if (canEat) return 'EATING'
    if (canClone) return 'REPRODUCING'
    if (foodDx !== null) return 'SEEKING_FOOD'
    if (energy < restThreshold * maxEnergy && (tick + birthTick) % 120 < 30) return 'RESTING'
    return 'WANDERING'
  },
}
export function expense(o: Organism, c: WorldConfig, land: Land) {
  const { x, y } = o.velocity
  return (
    (o.genome.metabolism +
      0.022 * o.genome.size +
      0.001 * o.genome.vision +
      0.001 * o.genome.capacity +
      0.25 * o.genome.tolerance +
      (x * x + y * y) * c.activityCost) *
      terrain[land].cost +
    0.045 * (1 - 0.85 * o.genome.tolerance) * Math.abs(c.temperature - 24)
  )
}
