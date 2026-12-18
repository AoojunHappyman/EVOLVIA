import {
  hz,
  type Organism,
  type FoodResource,
  type WorldConfig,
  type WorldSnapshot,
  type SimulationEvent,
  type Death,
  type Point,
} from './contracts'
import { valid } from './config'
import { SpatialGrid, distance2 } from './grid'
import { streams } from './streams'
import { Lineage } from './lineage'
import { landscape, terrain } from './world'
import { expense, rules, type BehaviorController } from './behavior'

export class Engine {
  tick = 0
  config: WorldConfig
  world: ReturnType<typeof landscape>
  organisms: Organism[] = []
  food = new Map<string, FoodResource>()
  neighbors: SpatialGrid<Organism>
  resources: SpatialGrid<FoodResource>
  births = 0
  causes = { OLD_AGE: 0, STARVATION: 0 }
  events: SimulationEvent[] = []
  readonly lineage = new Lineage()
  private rng: ReturnType<typeof streams>
  private serial = 1000
  private foodSerial = 0
  private growth = 0
  private controller: BehaviorController
  constructor(config: WorldConfig, controller = rules) {
    if (!valid(config)) throw Error('Invalid world')
    this.controller = controller
    this.config = { ...config }
    this.world = landscape(config)
    this.rng = streams(config.seed)
    this.neighbors = new SpatialGrid(config.cellSize)
    this.resources = new SpatialGrid(config.cellSize)
    for (let i = 0; i < config.population; i++) this.create()
    for (let i = 0; i < Math.round((config.maxFood * config.abundance) / 100); i++) this.grow()
  }
  private create(p?: Point, parent?: Organism) {
    const serial = ++this.serial
    const r = this.rng.organism(serial)
    const position = p ?? this.world.spawn(r)
    const trait = this.rng.genetics(serial)
    const genome = parent
      ? { ...parent.genome }
      : {
          version: 1 as const,
          speed: 42 + trait() * 38,
          vision: 85 + trait() * 85,
          metabolism: 0.64 + trait() * 0.5,
          size: 11 + trait() * 10,
          capacity: 90 + Math.floor(trait() * 31),
        }
    const energy = parent
      ? Math.min(parent.maxEnergy * this.config.transfer, genome.capacity)
      : genome.capacity * (0.52 + r() * 0.26)
    const o: Organism = {
      version: 1,
      id: 'ORG-' + serial,
      ...position,
      parentIds: parent ? [parent.id] : [],
      generation: parent ? parent.generation + 1 : 1,
      birthTick: this.tick,
      age: 0,
      velocity: { x: 0, y: 0 },
      heading: r() * Math.PI * 2,
      energy,
      maxEnergy: genome.capacity,
      genome,
      behavior: 'WANDERING',
      alive: true,
      reproductionCooldown: 0,
    }
    this.lineage.birth(o)
    this.organisms.push(o)
    this.neighbors.put(o)
    if (parent) {
      parent.energy -= energy
      parent.reproductionCooldown = this.config.cooldown * hz
      this.births++
      this.log('ORGANISM_REPRODUCED', parent.id)
      this.log('ORGANISM_BORN', o.id)
    }
  }
  log(type: SimulationEvent['type'], id?: string, final?: Organism) {
    if (this.events.length >= 10000) this.events.splice(0, 1000)
    this.events.push({ version: 1, tick: this.tick, type, id, final })
  }
  private grow() {
    if (this.food.size >= this.config.maxFood) return
    const f: FoodResource = {
      version: 1,
      ...this.world.spawn(this.rng.food, true),
      id: 'F' + ++this.foodSerial,
      spawnTick: this.tick,
      quantity: 1,
      energy: this.config.nutrition,
    }
    this.food.set(f.id, f)
    this.resources.put(f)
  }
  private nearest(o: Organism) {
    let best: FoodResource | undefined,
      d = Infinity
    if (o.energy >= o.maxEnergy * 0.96) return
    for (const f of this.resources.near(o, o.genome.vision)) {
      const dist = distance2(o, f)
      if (dist < d && this.world.clear(o, f)) {
        best = f
        d = dist
      }
    }
    return best
  }
  private move(o: Organism, pace: number, target?: Point) {
    const angle = target
      ? Math.atan2(target.y - o.y, target.x - o.x)
      : o.heading + (this.rng.wander(Number(o.id.slice(4)), this.tick) - 0.5) * 0.36
    const speed = o.genome.speed * pace
    for (let i = 0; i < 9; i++) {
      const h = i === 0 ? angle : angle + (Math.PI * (i + 3)) / 4
      const vx = Math.cos(h) * speed,
        vy = Math.sin(h) * speed
      const p = { x: o.x + vx / hz, y: o.y + vy / hz }
      if (!this.world.clear(o, p)) continue
      o.heading = h
      o.velocity = { x: vx, y: vy }
      o.x = p.x
      o.y = p.y
      this.neighbors.put(o)
      return
    }
  }
  private clone(o: Organism) {
    for (let i = 0; i < 12; i++) {
      const h = o.heading + (i * Math.PI) / 6,
        d = 2 * o.genome.size
      const child = { x: o.x + d * Math.cos(h), y: o.y + d * Math.sin(h) }
      if (this.world.clear(o, child) && !this.neighbors.near(child, o.genome.size).length) {
        this.create(child, o)
        return
      }
    }
    o.behavior = 'RESTING'
  }
  private die(o: Organism, cause: Death) {
    o.alive = false
    o.behavior = 'DEAD'
    o.cause = cause
    o.velocity = { x: 0, y: 0 }
    o.target = undefined
    this.lineage.death(o, this.tick)
    this.causes[cause]++
    this.neighbors.remove(o)
    this.log('ORGANISM_DIED', o.id, o)
  }
  private decide(o: Organism) {
    const c = this.config
    o.age = this.tick - o.birthTick
    if (o.energy <= 0) return this.die(o, 'STARVATION')
    if (o.age >= c.lifespan * hz) return this.die(o, 'OLD_AGE')
    const serial = Number(o.id.slice(4))
    if (this.world.at(o.x, o.y) === 'water' || !Number.isFinite(o.x + o.y)) {
      Object.assign(o, this.world.spawn(this.rng.organism(serial)))
      this.neighbors.put(o)
    }
    const land = this.world.at(o.x, o.y)
    o.reproductionCooldown = Math.max(0, o.reproductionCooldown - 1)
    const food = this.nearest(o)
    const canClone =
      o.age >= c.maturity * hz &&
      !o.reproductionCooldown &&
      o.energy > c.threshold * o.maxEnergy &&
      this.organisms.length < c.maxPopulation
    const behavior = this.controller.decide(o, { food, canClone, tick: this.tick }, c)
    return { o, food, behavior, canClone, land, priority: this.rng.priority(serial, this.tick) }
  }
  private resolve() {
    // All decisions see the same food supply. Rank is independent of array order.
    const intents = []
    for (const o of this.organisms) {
      const intent = this.decide(o)
      if (intent) intents.push(intent)
    }
    intents.sort((a, b) => a.priority - b.priority)
    this.organisms = this.organisms.filter((o) => o.alive)
    for (const { o, food, behavior, canClone, land } of intents) {
      o.behavior = behavior
      o.velocity = { x: 0, y: 0 }
      o.target = undefined
      if (behavior === 'EATING') {
        if (food && food.quantity > 0 && distance2(o, food) <= (o.genome.size + 5) ** 2) {
          o.energy = Math.min(o.maxEnergy, o.energy + food.energy)
          if (--food.quantity === 0) {
            this.resources.remove(food)
            this.food.delete(food.id)
          }
        } else o.behavior = 'RESTING'
      } else if (behavior === 'REPRODUCING') {
        if (canClone && this.organisms.length < this.config.maxPopulation) this.clone(o)
        else o.behavior = 'RESTING'
      } else if (behavior === 'SEEKING_FOOD' || behavior === 'WANDERING') {
        if (behavior === 'SEEKING_FOOD' && food) o.target = { x: food.x, y: food.y }
        this.move(o, terrain[land].pace, o.target)
      }
      o.energy = Math.max(0, o.energy - expense(o, this.config, land) / hz)
      if (!o.energy) this.die(o, 'STARVATION')
    }
  }
  step() {
    if (!this.organisms.length) return
    this.tick++
    this.growth += this.config.regeneration
    while (this.growth >= hz) {
      this.growth -= hz
      this.grow()
    }
    this.resolve()
    this.organisms = this.organisms.filter((o) => o.alive)
    if (!this.organisms.length) this.log('POPULATION_EXTINCT')
  }
  snapshot(): WorldSnapshot {
    return {
      version: 1,
      tick: this.tick,
      organisms: this.organisms,
      food: Array.from(this.food.values()),
    }
  }
}
