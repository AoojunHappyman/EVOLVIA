import type { Activity, Detail } from './activity'
import type { Change, stats } from './genetics'
export interface V1 {
  version: 1
}
export interface WorldConfig extends V1 {
  controller: 'rules' | 'random' | 'neural'
  decisionHz: number
  sharedBrain: boolean
  brainScale: number
  brainRate: number
  brainStrength: number
  population: number
  abundance: number
  regeneration: number
  mutation: number
  strength: number
  variation: number
  shockTick: number
  shockLoss: number
  temperature: number
  seed: number
  width: number
  height: number
  maxPopulation: number
  maxFood: number
  cellSize: number
  lifespan: number
  maturity: number
  cooldown: number
  transfer: number
  threshold: number
  restThreshold: number
  activityCost: number
  nutrition: number
}
export type Point = { x: number; y: number }
export interface Genome extends V1 {
  readonly speed: number
  readonly vision: number
  readonly metabolism: number
  readonly size: number
  readonly tolerance: number
  readonly capacity: number
}
export type Behavior = 'WANDERING' | 'SEEKING_FOOD' | 'EATING' | 'RESTING' | 'REPRODUCING' | 'DEAD'
export type Death = 'STARVATION' | 'OLD_AGE' | 'BOTTLENECK'
export interface Organism extends V1, Point {
  id: string
  parentIds: string[]
  generation: number
  birthTick: number
  age: number
  founder: string
  changes: Change[]
  children: number
  surviving: number
  meals: number
  spent: number
  absorbed: number
  exposure: number
  firstBirth?: number
  velocity: Point
  heading: number
  energy: number
  maxEnergy: number
  genome: Genome
  behavior: Behavior
  alive: boolean
  cause?: Death
  reproductionCooldown: number
  target?: Point
}
export interface LineageRecord {
  id: string
  founderId: string
  parentIds: string[]
  childIds: string[]
  generation: number
  birthTick: number
  deathTick?: number
  cause?: Death
  genome: Genome
}
export interface FoodResource extends V1, Point {
  id: string
  energy: number
  quantity: number
  spawnTick: number
}
export interface WorldSnapshot extends V1 {
  tick: number
  organisms: Organism[]
  food: FoodResource[]
}
export interface SimulationMetrics extends V1, ReturnType<typeof stats> {
  activity: ReturnType<Activity['summary']>
  mutations: number
  frequency: number
  meanGeneration: number
  temperature: number
  regeneration: number
  success: number
  tick: number
  elapsed: number
  population: number
  food: number
  energy: number
  births: number
  deaths: number
  age: number
  speed: number
  vision: number
  generation: number
  behaviors: Record<Behavior, number>
  causes: Record<Death, number>
  generations: Record<number, number>
}
export interface SimulationEvent extends V1 {
  tick: number
  type:
    | 'BRAIN_INHERITED'
    | 'ENVIRONMENT'
    | 'ORGANISM_BORN'
    | 'ORGANISM_DIED'
    | 'ORGANISM_REPRODUCED'
    | 'SIMULATION_STARTED'
    | 'SIMULATION_PAUSED'
    | 'SIMULATION_RESET'
    | 'POPULATION_EXTINCT'
  id?: string
  environment?: 'settings' | 'bottleneck'
  detail?: string
  final?: Organism
}
export interface ExperimentConfig extends V1 {
  experimentId?: string
  name: string
  description: string
  world: WorldConfig
  duration: number
  runs: number
}
export interface SimulationStatus extends V1 {
  mission?: import('./missions').MissionRun
  playing: boolean
  speed: number
  tick: number
  phase: 'READY' | 'RUNNING' | 'PAUSED' | 'EXTINCT' | 'ERROR'
}
export const speeds = [0.5, 1, 2, 5]
export const hz = 30
export type Action =
  | { type: 'SAVE'; request: number }
  | { type: 'LOAD'; point: import('../storage/contracts').Checkpoint }
  | { type: 'STUDY'; request: number }
  | { type: 'MISSION'; index: number }
  | { type: 'ASSIST'; power: 'food' | 'cool' }
  | { type: 'REQUEST_BRAINS'; ids: string[]; request: number }
  | { type: 'REQUEST_LINEAGE'; id: string }
  | { type: 'START' | 'PAUSE' | 'STEP' | 'REQUEST_SNAPSHOT' }
  | { type: 'SET_SPEED'; speed: number }
  | { type: 'INIT' | 'RESET' | 'UPDATE_CONFIG'; config: WorldConfig }
export type Envelope = V1 & { epoch: number }
export type SimulationCommand = Envelope & Action
export type Reply =
  | { type: 'SAVED'; request: number; point: import('../storage/contracts').Checkpoint }
  | { type: 'RESTORED'; baseline: SimulationMetrics; markers: SimulationEvent[] }
  | { type: 'STUDY'; request: number; data: import('../analytics/study').Sample }
  | { type: 'BRAINS'; rows: Detail[]; request: number }
  | {
      type: 'LINEAGE'
      id: string
      path: LineageRecord[]
      descendants: LineageRecord[]
      count: number
    }
  | { type: 'READY'; config: WorldConfig }
  | { type: 'ERROR'; message: string }
  | { type: 'STATUS'; status: SimulationStatus }
  | { type: 'EVENT'; event: SimulationEvent }
  | { type: 'METRICS'; metrics: SimulationMetrics; samples?: SimulationMetrics[] }
  | { type: 'SNAPSHOT'; snapshot: WorldSnapshot }
export type SimulationResponse = Envelope & Reply
