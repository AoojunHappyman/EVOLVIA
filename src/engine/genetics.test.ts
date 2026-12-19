import { expect, it } from 'vitest'
import { defaults } from './config'
import { Engine } from './engine'
import { random } from './world'
import { expense } from './behavior'
import { genes, inherit, registry, stats, validGenome } from './genetics'
import { collect } from './metrics'
import { run, batch, validBatch, type Response } from './experiments'
import { Runtime } from './protocol'
import { Lineage } from './lineage'
const uniform = { ...defaults, variation: 0 }
const parent = inherit(uniform, random(1)).genome
it('validates version, bounds and finite genomes', () => {
  for (const speed of [NaN, Infinity, 101, 29])
    expect(validGenome({ ...parent, speed })).toBe(false)
  expect(() => inherit(defaults, random(1), { ...parent, size: 0 })).toThrow()
  expect(() => inherit(defaults, () => NaN)).toThrow()
})
it('starts with zero or bounded measurable variation', () => {
  const e = new Engine(uniform)
  expect(stats(e.organisms, 0).diversity).toBe(0)
  expect(stats(e.organisms, 0).distance).toBe(0)
  const d = collect(new Engine(defaults))
  expect(d.diversity).toBeGreaterThan(0)
  expect(d.distance).toBeGreaterThan(0)
  expect(d.founders).toBe(defaults.population)
  for (const k of genes) expect(d.traits[k].bins.reduce((a, b) => a + b)).toBe(defaults.population)
})
it('clones exactly with zero rate or strength', () => {
  for (const c of [{ mutation: 0 }, { strength: 0 }])
    expect(inherit({ ...defaults, ...c }, random(1), parent)).toEqual({
      genome: parent,
      changes: [],
    })
})
it('scales perturbations by gene range without modifying the parent', () => {
  const c = { ...defaults, mutation: 100 }
  expect(Object.isFrozen(parent)).toBe(true)
  for (const r of [0.25, 0.75]) {
    const { changes } = inherit(c, () => r, parent)
    expect(changes).toHaveLength(genes.length)
    for (const v of changes) expect(v.delta).toBeCloseTo((2 * r - 1) * registry[v.gene].scale * 0.1)
  }
  expect(parent.speed).toBe(61)
  expect(inherit(c, random(7), parent)).toEqual(inherit(c, random(7), parent))
})
it('samples both signs and expected frequency and clamps extremes', () => {
  const r = random(124)
  let n = 0
  for (let i = 0; i < 2000; i++) {
    n += inherit(defaults, r, parent).changes.length
    expect(
      validGenome(inherit({ ...defaults, mutation: 100, strength: 100 }, r, parent).genome),
    ).toBe(true)
  }
  expect(n / 12000).toBeCloseTo(0.05, 2)
})
it('changes the cost of tolerance with thermal stress', () => {
  const o = new Engine(uniform).organisms[0]
  const cost = (tolerance: number, temperature: number) =>
    expense({ ...o, genome: { ...parent, tolerance } }, { ...defaults, temperature }, 'grass')
  expect(cost(0, 24)).toBeLessThan(cost(1, 24))
  expect(cost(0, 60)).toBeGreaterThan(cost(1, 60))
})
it('keeps survivors and founder IDs consistent after a seeded bottleneck', () => {
  const c = { ...defaults, shockTick: 400, shockLoss: 60, mutation: 100 }
  const e = new Engine(c)
  for (let i = 0; i < 400; i++) e.step()
  expect(e.records.length).toBeGreaterThan(0)
  expect(e.causes.BOTTLENECK).toBeGreaterThan(0)
  for (const o of e.organisms) {
    expect(o.surviving).toBe(e.organisms.filter((a) => a.parentIds.includes(o.id)).length)
    expect(o.founder).toBe(e.lineage.trace(o.id).at(-1)?.id)
  }
  expect(e.events.at(-1)?.type).toBe('ENVIRONMENT')
})
it('retains living records and bounds deceased history', () => {
  const l = new Lineage(),
    o = new Engine(uniform).organisms[0]
  l.birth(o)
  for (let i = 0; i < 5100; i++) {
    const a = { ...o, id: 'D' + i }
    l.birth(a)
    l.death(a, 1)
  }
  expect(l.size).toBe(5001)
  expect(l.trace('D0')).toEqual([])
  expect(l.trace(o.id)).toHaveLength(1)
})
it('stops after extinction', () => {
  const e = new Engine({ ...defaults, shockTick: 1, shockLoss: 100 })
  e.step()
  e.step()
  expect(e.tick).toBe(1)
  expect(e.events.at(-1)?.type).toBe('POPULATION_EXTINCT')
})
it('matches interactive execution despite sampling and replays experiments', () => {
  const r = new Runtime(() => {})
  r.handle({ version: 1, epoch: 1, type: 'INIT', config: defaults })
  for (let i = 0; i < 420; i++) r.handle({ type: 'STEP', version: 1, epoch: 1 })
  expect(run(defaults.seed, 420).end).toEqual(collect(r.engine))
  expect(run(12, 450, { shift: true })).toEqual(run(12, 450, { shift: true }))
})
it('bounds batches, pairs seeds and emits progress', () => {
  const b = { id: 3, preset: 'ฐาน A / B / C', seed: 42, runs: 2, ticks: 300 }
  for (const change of [{ runs: 11 }, { ticks: 10801 }, { preset: 'constructor' }, { seed: -1 }])
    expect(validBatch({ ...b, ...change })).toBe(false)
  const messages: Response[] = []
  batch(b, (v) => messages.push(v))
  expect(messages[0]).toMatchObject({ id: 3, progress: 1 / 6 })
  const last = messages.at(-1)!
  expect('results' in last && last.results.map((r) => r.seed)).toEqual([42, 42, 42, 43, 43, 43])
})
it('keeps age-adjusted cohort totals aligned with the sampled distribution', () => {
  const e = new Engine(defaults)
  for (let i = 0; i < 410; i++) e.step()
  const m = collect(e)
  for (const k of genes)
    expect(m.traits[k].groups.reduce((s, v) => s + v.children, 0)).toBe(
      e.organisms.reduce((s, o) => s + o.children, 0),
    )
  expect(m.offspring.reduce((s, [, n]) => s + n, 0)).toBe(m.population)
  expect(() => e.lineage.birth(e.organisms[0])).toThrow()
})
it('applies updates to future births and logs the command boundary', () => {
  const r = new Runtime(() => {})
  const base = { epoch: 1, version: 1 }
  r.handle({ ...base, type: 'INIT', config: { ...defaults, mutation: 0 } })
  const e = r.engine!
  const original = e.organisms[0].genome
  e.step()
  e.update({ ...defaults, mutation: 100, temperature: 27 })
  expect(e.events.at(-1)).toMatchObject({ tick: 1, type: 'ENVIRONMENT' })
  for (let i = 0; i < 380; i++) e.step()
  expect(e.organisms[0].genome).toBe(original)
  expect(e.mutations).toBeGreaterThan(0)
  expect(e.mutations).toBe(e.births * genes.length)
  r.handle({ ...base, epoch: 2, type: 'RESET', config: defaults })
  expect(r.engine?.records).toEqual([])
  expect(r.engine?.tick).toBe(0)
})
