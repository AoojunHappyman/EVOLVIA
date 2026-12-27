import { Activity } from './activity'
import { decideAction, type Network, type Intent } from './neural'
import { collect } from './metrics'
import { inherit, type MutationRecord } from './genetics'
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
import { landscape, terrain, random } from './world'
import {
  expense,
  rules,
  validateAction,
  type Observation,
  type BehaviorController,
} from './behavior'

export class Engine {
  tick = 0
  config: WorldConfig
  world: ReturnType<typeof landscape>
  organisms: Organism[] = []
  food = new Map<string, FoodResource>()
  neighbors: SpatialGrid<Organism>
  resources: SpatialGrid<FoodResource>
  births = 0
  mutations = 0
  records: MutationRecord[] = []
  life = 0
  reproducers = 0
  absorbed = 0
  spent = 0
  private dying: string[] = []
  private living = new Map<string, Organism>()
  causes = { BOTTLENECK: 0, OLD_AGE: 0, STARVATION: 0 }
  events: SimulationEvent[] = []
  readonly lineage = new Lineage()
  private rng: ReturnType<typeof streams>
  private serial = 1000
  private foodSerial = 0
  private growth = 0
  foodState() {
    return this.rng.food.state()
  }
  // Clone as one graph so grids, living agents and the population retain shared references.
  replayCopy(): Engine {
    const { world, controller, rng, activity, ...state } = this
    const data = structuredClone({ ...state, activity: activity.replayData() })
    const restored = streams(this.config.seed)
    restored.food = random(rng.food.state())
    return Object.assign(Object.create(Engine.prototype), data, {
      world,
      controller,
      rng: restored,
      activity: Object.assign(Object.create(Activity.prototype), data.activity, { rng: restored }),
      neighbors: Object.setPrototypeOf(data.neighbors, SpatialGrid.prototype),
      resources: Object.setPrototypeOf(data.resources, SpatialGrid.prototype),
      lineage: Object.setPrototypeOf(data.lineage, Lineage.prototype),
    })
  }
  readonly activity: Activity
  private controller: BehaviorController
  constructor(config: WorldConfig, controller = rules, source?: Network[]) {
    if (!valid(config)) throw Error('Invalid world')
    this.controller = controller
    this.config = { ...config }
    this.world = landscape(config)
    this.rng = streams(config.seed)
    this.activity = new Activity(this.config, this.rng, source)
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
    const { genome, changes } = inherit(this.config, trait, parent?.genome)
    const energy = parent
      ? Math.min(parent.maxEnergy * this.config.transfer, genome.capacity)
      : genome.capacity * (0.52 + r() * 0.26)
    const o: Organism = {
      version: 1,
      id: 'ORG-' + serial,
      ...position,
      parentIds: parent ? [parent.id] : [],
      generation: parent ? parent.generation + 1 : 0,
      founder: parent?.founder ?? 'ORG-' + serial,
      changes,
      children: 0,
      surviving: 0,
      meals: 0,
      spent: 0,
      absorbed: 0,
      exposure: 0,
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
    const neural = this.activity.birth(o, serial)
    this.living.set(o.id, o)
    this.lineage.birth(o)
    this.organisms.push(o)
    this.neighbors.put(o)
    if (parent) {
      if (!parent.children) {
        this.reproducers++
        parent.firstBirth = parent.age
      }
      parent.children++
      parent.surviving++
      for (const change of changes) {
        this.mutations++
        this.records.push({
          ...change,
          organismId: o.id,
          parentIds: o.parentIds,
          tick: this.tick,
          generation: o.generation,
        })
      }
      if (this.records.length > 2000) this.records.splice(0, 500)
      parent.energy -= energy
      parent.reproductionCooldown = this.config.cooldown * hz
      this.births++
      if (neural) this.log('BRAIN_INHERITED', o.id, undefined, JSON.stringify(neural))
      this.log('ORGANISM_REPRODUCED', parent.id)
      this.log('ORGANISM_BORN', o.id, undefined, changes.map((c) => c.gene).join(', '))
    }
  }
  log(
    type: SimulationEvent['type'],
    id?: string,
    final?: Organism,
    detail?: string,
    environment?: SimulationEvent['environment'],
  ) {
    if (this.events.length >= 10000) this.events.splice(0, 1000)
    this.events.push({ version: 1, tick: this.tick, type, id, final, detail, environment })
  }
  scatter(amount: number) {
    const count = Math.min(amount, this.config.maxFood - this.food.size)
    for (let i = 0; i < count; i++) this.grow()
    this.log('ENVIRONMENT', undefined, undefined, 'โปรยอาหาร +' + count, 'settings')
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
    if (o.energy >= o.maxEnergy * 0.96) return { food: undefined, foods: 0 }
    const measureDensity =
      this.config.controller === 'neural' && (o.age - 1) % (hz / this.config.decisionHz) === 0
    let foods = 0
    for (const f of this.resources.near(o, o.genome.vision)) {
      const dist = distance2(o, f)
      if ((dist < d || measureDensity) && this.world.clear(o, f)) {
        foods++
        if (dist >= d) continue
        best = f
        d = dist
      }
    }
    return { food: best, foods }
  }
  private move(o: Organism, pace: number, target?: Point, intent?: Intent) {
    const angle = intent
      ? o.heading + (intent.turn * Math.PI) / 6
      : target
        ? Math.atan2(target.y - o.y, target.x - o.x)
        : o.heading + (this.rng.wander(Number(o.id.slice(4)), this.tick) - 0.5) * 0.36
    const speed = o.genome.speed * pace * (intent?.power ?? 1)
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
    // Keep parents addressable until all deaths in this tick have been accounted for.
    this.dying.push(o.id)
    const parent = this.living.get(o.parentIds[0])
    if (parent) parent.surviving--
    this.life += o.age / hz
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
  private prepare(o: Organism) {
    const c = this.config
    o.age = this.tick - o.birthTick
    if (o.energy <= 0) return this.die(o, 'STARVATION')
    if (o.age >= c.lifespan * hz) return this.die(o, 'OLD_AGE')
    const serial = Number(o.id.slice(4))
    if (this.world.at(o.x, o.y) === 'water' || !Number.isFinite(o.x + o.y)) {
      Object.assign(o, this.world.spawn(this.rng.organism(serial)))
      this.neighbors.put(o)
    }
    o.reproductionCooldown = Math.max(0, o.reproductionCooldown - 1)
  }
  private decide(o: Organism) {
    const c = this.config,
      serial = Number(o.id.slice(4))
    const land = this.world.at(o.x, o.y)
    const { food, foods } = this.nearest(o)
    const canClone =
      o.age >= c.maturity * hz &&
      !o.reproductionCooldown &&
      o.energy > c.threshold * o.maxEnergy &&
      this.organisms.length < c.maxPopulation
    const observation: Observation = Object.freeze({
      tick: this.tick,
      birthTick: o.birthTick,
      energy: o.energy,
      maxEnergy: o.maxEnergy,
      restThreshold: c.restThreshold,
      temperature: c.temperature,
      land,
      foodDx: food ? food.x - o.x : null,
      foodDy: food ? food.y - o.y : null,
      canEat: !!food && food.quantity > 0 && distance2(o, food) <= (o.genome.size + 5) ** 2,
      canClone,
    })
    const intent = this.activity.decide(
      o,
      observation,
      serial,
      foods,
      () =>
        this.neighbors.near(o, o.genome.vision).filter((p) => p !== o && this.world.clear(o, p))
          .length,
      this.world.lake,
    )
    const behavior = validateAction(
      intent ? decideAction(intent, observation) : this.controller.decide(observation),
      observation,
    )
    return {
      o,
      food,
      behavior,
      canClone,
      land,
      intent,
      priority: this.rng.priority(serial, this.tick),
    }
  }
  private resolve() {
    // Resolve lifecycle changes for everyone before anyone can sense neighbors.
    for (const o of this.organisms) this.prepare(o)
    this.organisms = this.organisms.filter((o) => o.alive)
    const intents = this.organisms.map((o) => this.decide(o))
    intents.sort((a, b) => a.priority - b.priority)
    for (const { o, food, behavior, canClone, land, intent } of intents) {
      const heading = o.heading
      o.behavior = behavior
      o.velocity = { x: 0, y: 0 }
      o.target = undefined
      if (behavior === 'EATING') {
        if (food && food.quantity > 0 && distance2(o, food) <= (o.genome.size + 5) ** 2) {
          const gain = Math.min(
            o.maxEnergy - o.energy,
            food.energy * (0.55 + 0.5 * o.genome.metabolism),
          )
          o.meals++
          o.absorbed += gain
          this.absorbed += gain
          o.energy += gain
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
        this.move(o, terrain[land].pace, o.target, intent)
      }
      this.activity.record(o, behavior, o.heading - heading, this.tick)
      const cost = Math.min(o.energy, expense(o, this.config, land) / hz)
      o.spent += cost
      this.spent += cost
      o.energy -= cost
      o.exposure += Math.abs(this.config.temperature - 24) / hz
      if (!o.energy) this.die(o, 'STARVATION')
    }
  }
  update({ temperature, regeneration, mutation, strength }: WorldConfig) {
    const changes = { temperature, regeneration, mutation, strength }
    if (Object.entries(changes).some(([k, v]) => this.config[k as keyof WorldConfig] !== v)) {
      Object.assign(this.config, changes)
      this.log(
        'ENVIRONMENT',
        undefined,
        undefined,
        temperature +
          ' °C · อาหาร ' +
          regeneration +
          '/วิ · กลายพันธุ์ ' +
          mutation +
          '% × ' +
          strength +
          '%',
        'settings',
      )
      return true
    }
    return false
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
    let before: ReturnType<typeof collect> | undefined
    if (this.tick === this.config.shockTick) {
      before = collect(this)
      const rank = (o: Organism) => this.rng.priority(Number(o.id.slice(4)), this.tick + 12345)
      const pool = this.organisms.slice().sort((a, b) => rank(a) - rank(b))
      const loss = Math.round((pool.length * this.config.shockLoss) / 100)
      for (const o of pool.slice(0, loss)) this.die(o, 'BOTTLENECK')
      this.log(
        'ENVIRONMENT',
        undefined,
        undefined,
        `คอขวด ${pool.length} → ${pool.length - loss} ตัว (ลดลง ${loss} ตัว)`,
        'bottleneck',
      )
      this.organisms = this.organisms.filter((o) => o.alive)
    }
    for (const id of this.dying) {
      this.activity.finish(this.living.get(id)!)
      this.living.delete(id)
    }
    if (this.tick % hz === 0) this.activity.closeWindow()
    this.dying.length = 0
    if (!this.organisms.length) this.log('POPULATION_EXTINCT')
    if (before) return { before, after: collect(this) }
  }
  snapshot(): WorldSnapshot {
    return {
      version: 1,
      tick: this.tick,
      organisms: this.organisms.map((o) => ({
        ...o,
        velocity: { ...o.velocity },
        target: o.target && { ...o.target },
        genome: { ...o.genome },
        parentIds: [...o.parentIds],
        changes: o.changes.map((change) => ({ ...change })),
      })),
      food: Array.from(this.food.values(), (f) => ({ ...f })),
    }
  }
}
