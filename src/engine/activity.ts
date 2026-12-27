import { random } from './world'
import { hz, type Organism, type WorldConfig } from './contracts'
import {
  brain,
  decode,
  distance,
  forward,
  perceive,
  parameters,
  validate,
  type Network,
  type Intent,
  type Brain,
} from './neural'
import type { Observation } from './behavior'
import type { streams } from './streams'
function counters() {
  return { ticks: 0, move: 0, steer: 0, eat: 0, rest: 0, breed: 0, paused: 0, meals: 0, births: 0 }
}
type Counts = ReturnType<typeof counters>
type Agent = {
  id: string
  parent?: string
  net?: Brain
  intent?: Intent
  lastMeal?: number
  counts: Counts
  window: Counts
  previous: number
}
export type Detail = {
  id: string
  parent?: string
  net?: Brain
  counts: Counts
  spent: number
  absorbed: number
  surviving: number
  alive: boolean
}
function rates(c: Counts) {
  const t = c.ticks || 1
  return [c.move / t, c.steer / t, c.eat / t, c.paused / t, c.breed / t]
}
// Canonicalize by parameter values so the same multiset yields the same draw.
export function sampleFounders(source: Network[], count: number, random: () => number) {
  if (!source.length) throw Error('Empty transfer cohort')
  source.forEach(validate)
  const pool = source.slice().sort((a, b) => {
    for (let i = 0; i < parameters; i++) {
      const delta = a.values[i] - b.values[i]
      if (delta) return delta
    }
    return 0
  })
  function shuffle(values: Network[]) {
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      const saved = values[i]
      values[i] = values[j]
      values[j] = saved
    }
  }
  shuffle(pool)
  const selected = Array.from({ length: count }, (_, i) => pool[i % pool.length])
  // Balance multiplicities, then randomize the pairing with physical founders.
  shuffle(selected)
  return selected
}
export class Activity {
  replayData() {
    const { rng, ...data } = this
    void rng
    return data
  }
  private origins = new Map<string, { x: number; y: number }>()
  private archive: ReturnType<Activity['observe']>[] = []
  private observe(o: Organism) {
    const a = this.agents.get(o.id)!
    return { o, origin: this.origins.get(o.id)!, counts: a.counts, brain: a.net?.network.values }
  }
  observations(pop: Organism[]) {
    return [...this.archive, ...pop.map((o) => this.observe(o))]
  }
  private agents = new Map<string, Agent>()
  private dead = new Map<string, Detail>()
  private config: WorldConfig
  private rng: ReturnType<typeof streams>
  private source?: Network[]
  total = counters()
  mutations = 0
  inferences = 0
  mealGap = 0
  intervals = 0
  parentDistance = 0
  lifetimes = [0, 0, 0, 0, 0]
  diversity: number | null = null
  private observed = 0
  constructor(config: WorldConfig, rng: ReturnType<typeof streams>, source?: Network[]) {
    this.config = config
    this.rng = rng
    this.source = source ? sampleFounders(source, config.population, rng.transfer()) : undefined
  }
  birth(o: Organism, serial: number) {
    this.origins.set(o.id, { x: o.x, y: o.y })
    const parent = o.parentIds[0]
    const agent: Agent = { id: o.id, parent, counts: counters(), window: counters(), previous: 0 }
    if (this.config.controller === 'neural') {
      const original = parent ? this.agents.get(parent)?.net?.network : this.source?.[serial - 1001]
      if ((parent || this.source) && !original) throw Error('Missing parent brain')
      const net = brain(
        !parent && original ? { ...this.config, brainRate: 0 } : this.config,
        this.rng.brain(!parent && this.config.sharedBrain ? 0 : serial),
        original,
      )
      if (!parent) net.mutation.distance = null
      agent.net = net
      this.mutations += net.mutation.weights + net.mutation.biases
      this.parentDistance += net.mutation.distance ?? 0
    }
    this.agents.set(o.id, agent)
    return agent.net?.mutation
  }
  decide(
    o: Organism,
    s: Observation,
    serial: number,
    foods: number,
    neighbors: () => number,
    lake: { x: number; y: number; radius: number },
  ) {
    if (this.config.controller === 'rules') return
    const agent = this.agents.get(o.id)!
    if (!agent.intent || (o.age - 1) % (hz / this.config.decisionHz) === 0) {
      if (this.config.controller === 'random') {
        const r = this.rng.action(serial, s.tick)
        agent.intent = {
          turn: 2 * r() - 1,
          power: r(),
          eat: r() >= 0.5,
          rest: r() >= 0.65,
          breed: r() >= 0.5,
        }
      } else {
        const net = agent.net
        if (!net) throw Error('Missing brain')
        perceive(net.activation, o, s, this.config, foods, neighbors(), lake, agent.previous)
        agent.intent = decode(forward(net))
        net.tick = s.tick
        this.inferences++
      }
      agent.previous = agent.intent.power
    }
    return agent.intent
  }
  record(o: Organism, requested: string, turn: number, tick: number) {
    const a = this.agents.get(o.id)!,
      intent = a.intent
    const meal = o.behavior === 'EATING',
      birth = o.behavior === 'REPRODUCING'
    if (meal) {
      if (a.lastMeal !== undefined) {
        this.mealGap += tick - a.lastMeal
        this.intervals++
      }
      a.lastMeal = tick
    }
    const speed = Math.hypot(o.velocity.x, o.velocity.y) / o.genome.speed
    const steering = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) / Math.PI
    for (let i = 0; i < 3; i++) {
      const c = i === 0 ? this.total : i === 1 ? a.counts : a.window
      c.ticks++
      c.move += speed
      c.steer += steering
      if (intent?.eat ?? requested === 'EATING') c.eat++
      if (intent?.breed ?? requested === 'REPRODUCING') c.breed++
      if (intent?.rest ?? requested === 'RESTING') c.rest++
      if (o.behavior === 'RESTING') c.paused++
      if (meal) c.meals++
      if (birth) c.births++
    }
  }
  finish(o: Organism) {
    this.archive.push(this.observe(o))
    if (this.archive.length > 2000) this.archive.shift()
    this.origins.delete(o.id)
    this.lifetimes[Math.min(4, Math.floor(o.age / (30 * hz)))]++
    const a = this.agents.get(o.id)!
    if (a.net) {
      this.dead.set(o.id, this.detail(o, a))
      if (this.dead.size > 256) this.dead.delete(this.dead.keys().next().value!)
    }
    this.agents.delete(o.id)
  }
  private detail(o: Organism, a: Agent): Detail {
    return {
      id: o.id,
      parent: a.parent,
      net: a.net,
      counts: a.counts,
      spent: o.spent,
      absorbed: o.absorbed,
      surviving: o.surviving,
      alive: o.alive,
    }
  }
  inspect(ids: string[], pop: Organism[]) {
    const requested = new Set(ids),
      rows: Detail[] = []
    for (const id of requested) {
      const a = this.agents.get(id),
        o = pop.find((v) => v.id === id)
      const row = a && o ? this.detail(o, a) : this.dead.get(id)
      if (row?.net) {
        rows.push(row)
        if (ids.includes(id) && row.parent) requested.add(row.parent)
      }
    }
    return structuredClone(rows)
  }
  exportNetworks() {
    return [...this.agents.values()].flatMap((a) => (a.net ? [structuredClone(a.net.network)] : []))
  }
  closeWindow() {
    const sum = [0, 0, 0, 0, 0],
      sq = [0, 0, 0, 0, 0]
    let n = 0
    for (const a of this.agents.values()) {
      if (a.window.ticks === hz) {
        n++
        rates(a.window).forEach((v, i) => {
          sum[i] += v
          sq[i] += v * v
        })
      }
      a.window = counters()
    }
    this.observed = n
    this.diversity =
      n < 2 ? null : (sq.reduce((s, x, i) => s + Math.max(0, x / n - (sum[i] / n) ** 2), 0) * 4) / 5
  }
  summary(pop: Organism[], spent: number, absorbed: number) {
    const t = this.total,
      n = t.ticks || 1
    const bins = [0, 0, 0, 0, 0],
      groups = new Map<number, Counts>()
    let pairs = 0,
      dist = 0
    const networks: Network[] = []
    for (let i = 0; i < pop.length; i++) {
      const o = pop[i],
        a = this.agents.get(o.id)!
      if (!groups.has(o.generation)) groups.set(o.generation, counters())
      const g = groups.get(o.generation)!
      for (const k of Object.keys(g) as (keyof Counts)[]) g[k] += a.counts[k]
      if (!a.net) continue
      const net = a.net.network
      for (let j = 0; j < parameters; j++)
        bins[Math.min(4, Math.floor(Math.abs(net.values[j]) * 4))]++
      networks.push(net)
    }
    const r = random(74131)
    if (networks.length > 1)
      for (let i = 0; i < 128; i++) {
        const j = Math.floor(r() * networks.length),
          k = (j + 1 + Math.floor(r() * (networks.length - 1))) % networks.length
        dist += distance(networks[j], networks[k])
        pairs++
      }
    return {
      controller: this.config.controller,
      ...t,
      move: t.move / n,
      steer: t.steer / n,
      rest: t.rest / n,
      paused: t.paused / n,
      spent,
      absorbed,
      mealInterval: this.intervals ? this.mealGap / this.intervals / hz : null,
      efficiency: spent ? t.meals / spent : null,
      diversity: pop.length ? this.diversity : null,
      observed: pop.length ? this.observed : 0,
      neural: pairs ? dist / pairs : null,
      bins,
      mutations: this.mutations,
      perBirth: t.births ? this.mutations / t.births : 0,
      parentDistance: t.births ? this.parentDistance / t.births : 0,
      lifetimes: [...this.lifetimes],
      cohorts: [...groups]
        .sort(([a], [b]) => b - a)
        .slice(0, 12)
        .map(([generation, c]) => ({
          generation,
          ticks: c.ticks,
          move: rates(c)[0],
          meals: c.meals,
          births: c.births,
        })),
      surviving: pop.reduce((s, o) => s + o.surviving, 0),
    }
  }
}
