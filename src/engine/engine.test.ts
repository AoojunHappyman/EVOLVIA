import { expect, it } from 'vitest'
import { Engine } from './engine'
import { defaults } from './config'
import { collect } from './metrics'
import { expense } from './behavior'
import { hz } from './contracts'
const bare = { ...defaults, mutation: 0, population: 1, abundance: 0, regeneration: 0 }
function run(e: Engine, n: number) {
  for (let i = 0; i < n; i++) e.step()
  return e
}
it('replays tick-indexed changes independent of metrics reads', () => {
  function play(read: boolean) {
    const e = run(new Engine({ ...defaults, population: 16 }), 150)
    e.config.temperature = 40
    if (read) collect(e)
    return run(e, 350).snapshot()
  }
  expect(play(true)).toEqual(play(false))
  expect(new Engine({ ...bare, seed: 1 }).snapshot()).not.toEqual(new Engine(bare).snapshot())
})
it('keeps moving organisms and resources on land and within limits', () => {
  const e = new Engine({ ...defaults, maxFood: 20, regeneration: 50, population: 15 })
  const o = e.organisms[0],
    start = o.x
  o.x = -1
  e.step()
  expect(o.x).not.toBe(start)
  for (let i = 0; i < 300; i++) {
    e.step()
    for (const a of e.organisms)
      if (e.world.at(a.x, a.y) === 'water' || !(a.energy > 0 && a.energy <= a.maxEnergy))
        throw Error('invalid entity')
  }
  expect(e.food.size).toBeLessThanOrEqual(20)
  for (const f of e.food.values()) expect(e.world.at(f.x, f.y)).not.toBe('water')
  expect(run(new Engine({ ...bare, regeneration: 5 }), hz).food.size).toBe(5)
})
it('detects only visible food, steers and resolves contested consumption exactly once', () => {
  const e = new Engine({ ...bare, population: 2, maxFood: 1, abundance: 100 })
  const f = [...e.food.values()][0],
    [a, b] = e.organisms
  function place(dx: number) {
    Object.assign(f, { x: 300 + dx, y: 100 })
    e.resources.put(f)
    for (const o of [a, b]) {
      Object.assign(o, { x: 300, y: 100, energy: 60 })
      e.neighbors.put(o)
    }
  }
  place(200)
  e.step()
  expect(a.behavior).toBe('WANDERING')
  place(55)
  e.step()
  expect(a.behavior).toBe('SEEKING_FOOD')
  expect(a.x).toBeGreaterThan(300)
  place(0)
  e.step()
  expect([a, b].filter((o) => o.energy > 60)).toHaveLength(1)
  expect([a, b].filter((o) => o.energy < 60)).toHaveLength(1)
  expect(e.food.size).toBe(0)
  expect(f.quantity).toBe(0)
})
it('rest costs energy and movement and heat cost more', () => {
  const e = new Engine(bare),
    o = e.organisms[0]
  o.energy = 10
  e.step()
  expect(o.behavior).toBe('RESTING')
  expect(o.energy).toBeLessThan(10)
  const cost = expense(o, bare, 'grass')
  o.velocity.x = 40
  expect(expense(o, bare, 'grass')).toBeGreaterThan(cost)
  expect(expense(o, { ...bare, temperature: 58 }, 'desert')).toBeGreaterThan(
    expense(o, bare, 'grass'),
  )
})
it('requires maturity, energy and cooldown and transfers a clonal budget', () => {
  const e = new Engine({ ...bare, maturity: 1, maxPopulation: 3 }),
    p = e.organisms[0]
  p.energy = p.maxEnergy
  run(e, hz - 1)
  expect(e.births).toBe(0)
  p.energy = 50
  e.step()
  expect(e.births).toBe(0)
  p.energy = p.maxEnergy
  e.step()
  const child = e.organisms[1]
  expect(child.parentIds).toEqual([p.id])
  expect(child.generation).toBe(1)
  expect(child.genome).toEqual(p.genome)
  expect(child.id).not.toBe(p.id)
  expect(child.energy + p.energy).toBeLessThan(p.maxEnergy)
  p.energy = p.maxEnergy
  e.step()
  expect(e.births).toBe(1)
  p.reproductionCooldown = 0
  e.step()
  expect(e.organisms.length).toBe(3)
  p.energy = p.maxEnergy
  p.reproductionCooldown = 0
  e.step()
  expect(e.organisms.length).toBe(3)
})
it('records both causes and terminal extinction only once', () => {
  const e = new Engine({ ...bare, population: 2, lifespan: 1 })
  e.organisms[0].energy = 0.001
  run(e, 100)
  expect(e.tick).toBe(hz)
  expect(collect(e)).toMatchObject({ population: 0, causes: { STARVATION: 1, OLD_AGE: 1 } })
  expect(e.events.map((v) => v.type)).toEqual([
    'ORGANISM_DIED',
    'ORGANISM_DIED',
    'POPULATION_EXTINCT',
  ])
})
it('maintains population accounting across overlapping generations', () => {
  const e = run(new Engine(defaults), 1200)
  const m = collect(e)
  expect(m.generation).toBeGreaterThan(1)
  expect(m.births).toBeGreaterThan(0)
  expect(m.deaths).toBeGreaterThan(0)
  expect(m.population).toBe(defaults.population + m.births - m.deaths)
  expect(new Set(e.organisms.map((o) => o.id)).size).toBe(m.population)
  expect(Object.values(m.generations).reduce((a, b) => a + b, 0)).toBe(m.population)
  expect(Object.values(m.behaviors).reduce((a, b) => a + b, 0)).toBe(m.population)
})
it('recovers from a lake position and turns at a wall', () => {
  const e = new Engine(bare),
    o = e.organisms[0]
  o.x = e.world.lake.x
  o.y = e.world.lake.y
  e.step()
  expect(e.world.at(o.x, o.y)).not.toBe('water')
  o.x = 0.01
  o.y = 120
  o.heading = Math.PI
  e.step()
  expect(o.x).toBeGreaterThan(0.01)
})
it('prevents energy overflow even for a high nutrition resource', () => {
  const e = new Engine({ ...bare, abundance: 100, maxFood: 1, nutrition: 1000 })
  const f = [...e.food.values()][0],
    o = e.organisms[0]
  o.x = f.x
  o.y = f.y
  e.step()
  expect(o.behavior).toBe('EATING')
  expect(o.energy).toBeLessThanOrEqual(o.maxEnergy)
  expect(o.energy).toBeGreaterThan(o.maxEnergy - 1)
})
