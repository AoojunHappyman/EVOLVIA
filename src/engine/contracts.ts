export interface V1 {
  version: 1
}
export interface WorldConfig extends V1 {
  population: number
  abundance: number
  regeneration: number
  mutation: number
  temperature: number
  seed: number
}
export interface Genome extends V1 {
  speed: number
  vision: number
  metabolism: number
  size: number
}
export interface Organism extends V1 {
  id: string
  age: number
  generation: number
  energy: number
  genome: Genome
  x: number
  y: number
  kind: number
}
export interface FoodResource extends V1 {
  x: number
  y: number
  energy: number
}
export interface WorldSnapshot extends V1 {
  organisms: Organism[]
  food: FoodResource[]
}
export interface SimulationMetrics extends V1 {
  population: number
  food: number
  energy: number
  births: number
  deaths: number
  diversity: number
  tick: number
}
export interface SimulationEvent extends V1 {
  tick: number
  message: string
}
export interface ExperimentConfig extends V1 {
  name: string
  description: string
  world: WorldConfig
  duration: number
  runs: number
}
export interface SimulationStatus extends V1 {
  playing: boolean
  speed: number
  tick: number
}
export const speeds = [0.5, 1, 2, 5]
export type Action =
  | { type: 'INIT' | 'START' | 'PAUSE' | 'STEP' | 'RESET' }
  | { type: 'SET_SPEED'; speed: number }
  | { type: 'UPDATE_CONFIG'; config: WorldConfig }
export type SimulationCommand = V1 & Action
export type SimulationResponse = V1 &
  (
    | { type: 'READY' }
    | { type: 'ERROR'; message: string }
    | { type: 'STATUS'; status: SimulationStatus }
    | { type: 'EVENT'; event: SimulationEvent }
    | { type: 'METRICS'; metrics: SimulationMetrics }
    | { type: 'SNAPSHOT'; snapshot: WorldSnapshot }
  )
