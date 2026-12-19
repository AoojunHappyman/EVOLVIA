// @vitest-environment node
import { it, expect } from 'vitest'
import { defaults, valid } from './config'
import { Engine } from './engine'
import {
  brain,
  forward,
  perceive,
  decode,
  decideAction,
  distance,
  validate,
  parameters,
} from './neural'
import { random } from './world'
import { run, batch, type Result } from './experiments'
import { Runtime, isCommand } from './protocol'
import { collect } from './metrics'
import type { SimulationResponse } from './contracts'
const c = { ...defaults, controller: 'neural' as const }
const sense = {
  tick: 0,
  birthTick: 0,
  energy: 10,
  maxEnergy: 100,
  restThreshold: 0.28,
  temperature: 24,
  land: 'grass' as const,
  foodDx: null,
  foodDy: null,
  canClone: false,
  canEat: false,
}
it('computes a hand wired input through two hidden units, biases and both output functions', () => {
  const b = brain({ ...c, brainScale: 0 }, random(1))
  const p = b.network.values
  expect(p.length).toBe(421)
  p[0] = 2
  p[392] = -0.5
  p[224] = 1
  p[408] = 0.25
  p[352] = -1
  p[360] = 1
  p[417] = -0.25
  b.activation[0] = 0.5
  const a = forward(b)
  const h = Math.tanh(Math.tanh(0.5) + 0.25)
  expect(a[30]).toBeCloseTo(h, 6)
  expect(a[38]).toBeCloseTo(Math.tanh(-h), 6)
  expect(a[39]).toBeCloseTo(1 / (1 + Math.exp(0.25 - h)), 6)
  expect([...a.slice(40)]).toEqual([0.5, 0.5, 0.5])
  expect([...forward(b)]).toEqual([...a])
})
it('rejects invalid topology, dimensions, nonfinite parameters and observations', () => {
  const b = brain(c, random(3))
  expect(() => validate({ ...b.network, values: new Float32Array(420) })).toThrow()
  expect(() => validate({ ...b.network, topology: 'invalid' as never })).toThrow()
  b.network.values[4] = Infinity
  expect(() => validate(b.network)).toThrow()
  expect(() => forward(b)).toThrow()
  b.network.values[4] = 0
  b.activation[1] = NaN
  expect(() => forward(b)).toThrow()
  expect(() => decode(new Float32Array(5))).toThrow()
  for (const change of [
    { brainScale: 201 },
    { decisionHz: 12 },
    { sharedBrain: 1 },
    { brainRate: 101 },
    { brainStrength: Infinity },
    { controller: 'bad' },
  ])
    expect(valid({ ...c, ...change } as typeof c)).toBe(false)
})
it('normalizes egocentric observations and distinguishes missing from coincident food', () => {
  const e = new Engine(c),
    o = e.organisms[0],
    a = new Float32Array(43)
  o.heading = Math.PI / 2
  perceive(a, o, sense, c, 0, 0, e.world.lake, 0)
  expect([...a.slice(3, 7)]).toEqual([0, 0, 0, 0])
  perceive(a, o, { ...sense, foodDx: 0, foodDy: 0 }, c, 1, 1, e.world.lake, 0)
  expect([...a.slice(5, 7)]).toEqual([1, 1])
  perceive(
    a,
    o,
    { ...sense, foodDx: 0, foodDy: o.genome.vision / 2, temperature: -20, land: 'desert' },
    c,
    100,
    100,
    e.world.lake,
    1,
  )
  expect(a[3]).toBeCloseTo(0.5)
  expect(a[4]).toBeCloseTo(0)
  expect(a[10]).toBe(1)
  expect(a[11]).toBe(1)
  expect(a.every((v) => Math.abs(v) <= 1)).toBe(true)
})
it('keeps distant food out of the neural input and schedules decisions by age', () => {
  const e = new Engine({ ...c, population: 1, maxFood: 1, abundance: 100, regeneration: 0 })
  Object.assign(e.organisms[0], { x: 1, y: 1 })
  const f = e.food.get('F1')!
  Object.assign(f, { x: 2000, y: 1200 })
  e.resources.put(f)
  for (let i = 0; i < 30; i++) e.step()
  expect(e.activity.inferences).toBe(10)
  const b = e.activity.inspect(['ORG-1001'], e.organisms)[0].net!
  expect(b.tick).toBe(28)
  expect(b.activation[6]).toBe(0)
  expect(b.activation.every(Number.isFinite)).toBe(true)
})
it('clamps steering and power and enforces priorities without automatic targeting', () => {
  const a = new Float32Array(43)
  a.set([-5, 4, 1, 1, 1], 38)
  const intent = decode(a)
  expect(intent).toMatchObject({ turn: -1, power: 1 })
  expect(decideAction(intent, sense)).toBe('RESTING')
  expect(decideAction(intent, { ...sense, canClone: true })).toBe('REPRODUCING')
  expect(decideAction(intent, { ...sense, canClone: true, canEat: true })).toBe('EATING')
  expect(decideAction({ ...intent, rest: false }, { ...sense, foodDx: 2 })).toBe('WANDERING')
  a[38] = Infinity
  expect(() => decode(a)).toThrow()
})
it('makes independent deterministic parameter copies with signed bounded perturbations', () => {
  const parent = brain(c, random(1)).network
  const saved = parent.values.slice()
  const copy = brain({ ...c, brainRate: 0 }, random(2), parent)
  expect(copy.network.values).not.toBe(parent.values)
  expect(distance(copy.network, parent)).toBe(0)
  const full = { ...c, brainRate: 100, brainStrength: 100 }
  const child = brain(full, random(4), parent)
  expect(child.mutation).toMatchObject({ weights: 392, biases: 29 })
  expect(child.network.values.some((v, i) => v > saved[i])).toBe(true)
  expect(child.network.values.some((v, i) => v < saved[i])).toBe(true)
  expect(child).toEqual(brain(full, random(4), parent))
  expect(parent.values).toEqual(saved)
  child.network.values.fill(5)
  expect(brain(full, () => 0.75, child.network).network.values.every((v) => v === 5)).toBe(true)
})
it('initializes shared founders separately and preserves the phase 3 physical baseline', () => {
  const shared = new Engine({ ...c, sharedBrain: true })
  const [a, b] = shared.activity.exportNetworks()
  expect(a.values).toEqual(b.values)
  expect(a.values.buffer).not.toBe(b.values.buffer)
  const e = new Engine(c)
  expect(e.snapshot()).toEqual(new Engine(defaults).snapshot())
  const [x, y] = e.activity.exportNetworks()
  expect(distance(x, y)).toBeGreaterThan(0)
  expect(collect(shared).activity.neural).toBe(0)
})
it.each([0, 100])(
  'inherits brains only at birth independently of physical mutation at %i',
  (brainRate) => {
    const e = new Engine({ ...c, mutation: 0, brainRate })
    const saved = e.activity.exportNetworks()
    for (let i = 0; i < 400; i++) e.step()
    const child = e.organisms.find((o) => o.generation === 1)!
    const [a, b] = e.activity.inspect([child.id], e.organisms)
    expect(b.net!.network.values).toEqual(saved[+b.id.slice(4) - 1001].values)
    expect(a.net!.mutation.weights + a.net!.mutation.biases).toBe(brainRate ? parameters : 0)
    expect(child.changes).toEqual([])
    expect(collect(e).activity.births).toBe(e.births)
  },
)
it.each(['random', 'neural', 'rules'] as const)(
  'replays %s in runtime and headless with identical outcomes',
  (controller) => {
    const config = { ...c, controller, population: 20 }
    const rt = new Runtime(() => {})
    rt.handle({ version: 1, epoch: 1, type: 'INIT', config })
    rt.handle({ version: 1, epoch: 1, type: 'START' })
    for (let i = 0; i < 150; i++) rt.advance(100)
    const result = run(c.seed, 450, config)
    expect(result.end).toEqual(collect(rt.engine))
    expect(run(c.seed, 450, config)).toEqual(result)
  },
)
it('keeps network details out of frames and rejects stale and oversized inspection requests', () => {
  const log: SimulationResponse[] = []
  const r = new Runtime((m) => log.push(m))
  const msg = { version: 1, epoch: 1, type: 'REQUEST_BRAINS', ids: ['ORG-1001'], request: 7 }
  expect(isCommand({ ...msg, ids: Array(5).fill('ORG-1001') })).toBe(false)
  expect(isCommand({ ...msg, ids: ['bad'] })).toBe(false)
  r.handle({ ...msg, type: 'INIT', config: { ...c, population: 1, shockTick: 1, shockLoss: 100 } })
  expect(JSON.stringify(log.find((x) => x.type === 'SNAPSHOT'))).not.toContain('activation')
  r.handle({ ...msg, type: 'STEP' })
  r.handle(msg)
  expect(log.at(-1)).toMatchObject({ type: 'BRAINS', rows: [{ alive: false, net: { tick: 1 } }] })
  expect(collect(r.engine).population).toBe(0)
  r.handle({ ...msg, type: 'RESET', epoch: 2, config: defaults })
  log.length = 0
  r.handle(msg)
  expect(log).toHaveLength(0)
  r.handle({ ...msg, epoch: 2 })
  expect(log[0]).toMatchObject({ rows: [] })
})
it('runs generalization with new paired worlds and mutation disabled', () => {
  let rows: Result[] = []
  batch({ id: 1, preset: 'AI E · ทดสอบสภาพใหม่', seed: 123, runs: 1, ticks: 450 }, (v) => {
    if ('results' in v) rows = v.results
  })
  expect(rows.map((r) => r.seed)).toEqual([123, 100123, 100123, 100123, 100123])
  expect(rows[1].initial.activity.bins).toEqual(rows[2].initial.activity.bins)
  expect(rows[3].initial.activity.bins).toEqual(rows[4].initial.activity.bins)
  expect(rows[3].initial.activity.bins).not.toEqual(rows[1].initial.activity.bins)
  expect(rows[1].transfer?.available).toBe(rows[0].end.population)
  expect(rows[3].transfer).toBeNull()
  expect(rows.slice(1).every((r) => r.end.activity.mutations === 0)).toBe(true)
})
it('keeps physical mutation and parameter inheritance independent with a population cap', () => {
  const e = new Engine({ ...c, mutation: 100, brainRate: 0, maxPopulation: 101 })
  for (let i = 0; i < 380; i++) e.step()
  expect(e.births).toBe(1)
  expect(e.mutations).toBe(6)
  expect(e.activity.mutations).toBe(0)
  expect(e.organisms.length).toBeLessThanOrEqual(101)
})
it('does not score newborns until a full observation window is available', () => {
  const e = new Engine(c)
  for (let i = 0; i < 360; i++) e.step()
  expect(e.births).toBeGreaterThan(0)
  expect(collect(e).activity.observed).toBe(e.organisms.filter((o) => o.age >= 30).length)
})
it('bounds retained details and leaves only immutable inspection copies', () => {
  const e = new Engine({ ...c, population: 300, shockTick: 1, shockLoss: 100 })
  const ids = e.organisms.map((o) => o.id)
  const saved = e.activity.inspect(ids.slice(0, 1), e.organisms)[0]
  saved.net!.network.values[0] = 55
  expect(e.activity.inspect(ids.slice(0, 1), e.organisms)[0].net!.network.values[0]).not.toBe(55)
  e.step()
  expect(e.activity.inspect(ids, e.organisms)).toHaveLength(256)
})
