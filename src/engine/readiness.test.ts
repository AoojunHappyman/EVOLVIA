// @vitest-environment node
import { it, expect } from 'vitest'
import { defaults } from './config'
import { Engine } from './engine'
import { collect } from './metrics'
import { Runtime } from './protocol'
import type { SimulationMetrics } from './contracts'
import { intervalRates } from '../features/timeline'
import { run } from './experiments'
import { sampleFounders } from './activity'
import { streams } from './streams'

const neural = { ...defaults, controller: 'neural' as const }
it.each(['age', 'energy'])(
  'removes neighbors before perception regardless of iteration order: %s',
  (cause) => {
    function trial(reverse: boolean) {
      const e = new Engine({ ...neural, population: 2, abundance: 0, regeneration: 0 })
      const [a, b] = e.organisms
      for (const o of e.organisms) {
        o.x = 100
        o.y = 100
        e.neighbors.put(o)
      }
      if (cause === 'age') b.birthTick = 1 - defaults.lifespan * 30
      else b.energy = 0
      if (reverse) e.organisms.reverse()
      e.step()
      const brain = e.activity.inspect([a.id], e.organisms)[0].net!
      expect(brain.activation[8]).toBe(0)
      return { brain, snapshot: e.snapshot() }
    }
    expect(trial(true)).toEqual(trial(false))
  },
)
it('reuses a slot vacated at the start of the tick', () => {
  const e = new Engine({
    ...defaults,
    population: 2,
    maxPopulation: 2,
    abundance: 0,
    regeneration: 0,
  })
  const [a, b] = e.organisms
  a.birthTick = 1 - defaults.maturity * 30
  a.energy = a.maxEnergy
  b.energy = 0
  e.step()
  expect(e.births).toBe(1)
  expect(e.organisms.length).toBe(2)
})
it('keeps sampled physical and neural distances stable when agents are reordered', () => {
  const e = new Engine(neural)
  e.step()
  const m = collect(e)
  e.organisms.reverse()
  expect(collect(e)).toEqual(m)
})
it.each([1, 30, 45])(
  'records one exact terminal point even on a sample boundary at %i',
  (shockTick) => {
    const samples: SimulationMetrics[] = []
    const r = new Runtime((m) => {
      if (m.type === 'METRICS') samples.push(...(m.samples ?? []))
    })
    r.handle({
      version: 1,
      epoch: 1,
      type: 'INIT',
      config: { ...neural, shockTick, shockLoss: 100 },
    })
    r.handle({ version: 1, epoch: 1, type: 'START' })
    for (let i = 0; i < 20; i++) r.advance(100)
    r.handle({ version: 1, epoch: 1, type: 'PAUSE' })
    expect(samples.filter((m) => m.tick === shockTick)).toHaveLength(1)
    const end = samples.at(-1)!
    expect(end.population).toBe(0)
    expect(end.activity.diversity).toBeNull()
    if (shockTick === 45) expect(intervalRates(end, samples.at(-2))).toEqual({ born: 0, died: 200 })
  },
)
it('treats missing or duplicate intervals as unavailable rather than zero', () => {
  const a = { tick: 30, births: 10, deaths: 3 }
  expect(intervalRates(a)).toEqual({ born: null, died: null })
  expect(intervalRates(a, a)).toEqual({ born: null, died: null })
  expect(intervalRates({ ...a, tick: 45 }, a)).toEqual({ born: 0, died: 0 })
})
it('retains final headless timestamps for extinction and partial horizons', () => {
  for (const [ticks, shockTick] of [
    [720, 315],
    [720, 300],
    [450, 0],
    [600, 0],
  ]) {
    const r = run(42, ticks, { population: 5, shockLoss: 100, shockTick })
    expect(r.populationTicks.at(-1)).toBe(shockTick || ticks)
    expect(r.population.at(-1)).toBe(r.end.population)
    expect(new Set(r.populationTicks).size).toBe(r.population.length)
  }
})
it('samples a balanced founder panel independently of input order and pairs it with the same organisms', () => {
  const e = new Engine({ ...neural, population: 165 })
  const source = e.activity.exportNetworks()
  const draw = (seed: number) => sampleFounders(source, 100, streams(seed).transfer())
  const selected = draw(148292)
  expect(new Set(selected).size).toBe(100)
  expect(selected.some((n) => source.indexOf(n) >= 100)).toBe(true)
  expect(selected[0]).not.toBe(draw(148293)[0])
  const reversed = source.slice().reverse()
  expect(
    sampleFounders(reversed, 100, streams(148292).transfer()).every((n, i) => n === selected[i]),
  ).toBe(true)
  const few = source.slice(0, 7),
    copies = sampleFounders(few, 100, streams(42).transfer())
  for (const n of few) expect([14, 15]).toContain(copies.filter((v) => v === n).length)
  const a = run(148292, 450, { ...neural, seed: 148292, brainRate: 0 }, undefined, source)
  const b = run(148292, 450, { ...neural, seed: 148292, brainRate: 0 }, undefined, reversed)
  expect(a).toEqual(b)
  expect(a.transfer).toEqual({ available: 165, selected: 100, copies: 0 })
})
