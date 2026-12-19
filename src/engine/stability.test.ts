// @vitest-environment node
import { it, expect } from 'vitest'
import { defaults } from './config'
import { Engine } from './engine'
import { Runtime } from './protocol'
import { streams } from './streams'
import { hz, speeds, type SimulationMetrics, type Action, type Reply } from './contracts'

it('keeps founder, terrain, food and behavior randomness independent', () => {
  const a = new Engine(defaults),
    b = new Engine({ ...defaults, population: 101 })
  expect(a.world.lake).toEqual(b.world.lake)
  expect(a.food.size).toBe(300)
  expect([...a.food.values()]).toEqual([...b.food.values()])
  expect(a.organisms).toEqual(b.organisms.slice(0, 100))
  const s = streams(8),
    t = streams(8)
  for (let i = 0; i < 200; i++) {
    s.food()
    s.genetics(i)()
    s.organism(i)()
  }
  expect(s.wander(1010, 200)).toBe(t.wander(1010, 200))
  expect(s.genetics(1010)()).toBe(t.genetics(1010)())
  expect(s.priority(1010, 200)).toBe(t.priority(1010, 200))
  const c = new Engine({ ...defaults, abundance: 0, population: 1 }),
    d = new Engine({ ...defaults, abundance: 0, population: 2 })
  for (let i = 0; i < hz; i++) {
    c.step()
    d.step()
  }
  expect([...c.food.values()]).toEqual([...d.food.values()])
})
function contest(seed: number, reverse: boolean) {
  const e = new Engine({
    ...defaults,
    seed,
    population: 2,
    abundance: 100,
    maxFood: 1,
    regeneration: 0,
  })
  const f = e.food.get('F1')!
  for (const o of e.organisms) {
    Object.assign(o, { x: f.x, y: f.y, energy: 40 })
    e.neighbors.put(o)
  }
  if (reverse) e.organisms.reverse()
  e.step()
  const winners = e.organisms.filter((o) => o.energy > 40)
  expect(winners).toHaveLength(1)
  expect(f.quantity).toBe(0)
  return winners[0].id
}
it('chooses the same winner after reversing storage and allows either ID to win', () => {
  const winners = new Set<string>()
  for (let seed = 0; seed < 100; seed++) {
    const winner = contest(seed, false)
    expect(contest(seed, true)).toBe(winner)
    winners.add(winner)
  }
  expect(winners.size).toBe(2)
})
it('resolves limited reproduction slots independently of array order', () => {
  function parent(reverse: boolean) {
    const e = new Engine({
      ...defaults,
      population: 2,
      maxPopulation: 3,
      abundance: 0,
      regeneration: 0,
      maturity: 1,
    })
    if (reverse) e.organisms.reverse()
    for (let i = 0; i < 29; i++) e.step()
    for (const o of e.organisms) o.energy = o.maxEnergy
    e.step()
    expect(e.births).toBe(1)
    return e.organisms[2].parentIds
  }
  expect(parent(true)).toEqual(parent(false))
})
function run(speed: number, delay: number) {
  const samples: SimulationMetrics[] = []
  const rt = new Runtime((m) => {
    if (m.type === 'METRICS') samples.push(...(m.samples ?? []))
  })
  const send = (a: Action) => rt.handle({ ...a, epoch: 1, version: 1 })
  send({ type: 'INIT', config: defaults })
  send({ type: 'SET_SPEED', speed })
  send({ type: 'START' })
  for (let i = 0; i < 15000 / speed / delay; i++) {
    rt.advance(delay)
    if (i === 6) send({ type: 'REQUEST_SNAPSHOT' })
  }
  send({ type: 'PAUSE' })
  send({ type: 'PAUSE' })
  return samples
}
it('samples every simulated second regardless of playback speed and poll boundaries', () => {
  const baseline = run(1, 10)
  expect(baseline.map((m) => m.tick)).toEqual(Array.from({ length: 16 }, (_, i) => i * hz))
  expect(baseline[12].behaviors.REPRODUCING).toBeGreaterThan(0)
  for (const speed of speeds) expect(run(speed, 75)).toEqual(baseline)
})
it('keeps unsampled step and pause results out of the sample series and clears pending on reset', () => {
  const samples: number[] = []
  const rt = new Runtime((m) => {
    if (m.type === 'METRICS') for (const s of m.samples ?? []) samples.push(s.tick)
  })
  function send(a: Action, epoch = 1) {
    rt.handle({ version: 1, epoch, ...a })
  }
  send({ type: 'INIT', config: defaults })
  for (let i = 0; i < 31; i++) send({ type: 'STEP' })
  send({ type: 'SET_SPEED', speed: 5 })
  send({ type: 'START' })
  rt.advance(100)
  rt.advance(100)
  send({ type: 'RESET', config: defaults }, 2)
  expect(samples).toEqual([0, 30, 0])
})
it('retains ancestry, birth traits and death ticks independently of evicted events', () => {
  const e = new Engine(defaults)
  let total = 0
  for (let i = 0; i < 18000; i++) {
    e.step()
    total += e.events.length
    e.events.length = 0
  }
  expect(total).toBeGreaterThan(1000)
  expect(e.organisms.length).toBeGreaterThan(0)
  for (const o of e.organisms) {
    const path = e.lineage.trace(o.id)
    expect(path.length).toBe(o.generation + 1)
    expect(path.at(-1)?.id).toBe(path[0].founderId)
    expect(path[0].genome).toEqual(o.genome)
    expect(path[0].genome).not.toBe(o.genome)
    for (let i = 1; i < path.length; i++) {
      const parent = path[i],
        child = path[i - 1]
      expect(parent.childIds).toContain(child.id)
      expect(child.parentIds).toEqual([parent.id])
      expect(parent.birthTick).toBeLessThan(child.birthTick)
      expect(parent.deathTick ?? Infinity).toBeGreaterThanOrEqual(child.birthTick)
    }
  }
  expect(e.lineage.trace('ORG-1001')[0].deathTick).toBeGreaterThan(0)
}, 15000)
it('serves ancestry through the worker and starts a clean registry on reset', () => {
  const replies: Reply[] = []
  const rt = new Runtime((m) => {
    if (m.type === 'LINEAGE') replies.push(structuredClone(m))
  })
  rt.handle({ version: 1, epoch: 1, type: 'INIT', config: defaults })
  rt.handle({ version: 1, epoch: 1, type: 'START' })
  for (let i = 0; i < 125; i++) rt.advance(100)
  rt.handle({ version: 1, epoch: 1, type: 'REQUEST_LINEAGE', id: 'ORG-1101' })
  rt.handle({ version: 1, epoch: 2, type: 'RESET', config: defaults })
  rt.handle({ version: 1, epoch: 2, type: 'REQUEST_LINEAGE', id: 'ORG-1101' })
  expect(replies[0]).toMatchObject({ path: [{ generation: 1 }, { generation: 0 }] })
  expect(replies[1]).toMatchObject({ path: [] })
})
