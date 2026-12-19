// @vitest-environment node
import { expect, it } from 'vitest'
import { defaults } from './config'
import { Engine } from './engine'
import { run } from './experiments'
import { hz } from './contracts'
import { rules, type Observation, type BehaviorAction } from './behavior'

it('measures only the shock, including births completed in its tick', () => {
  const { before, after } = run(48291, 720, { shockLoss: 80 })
  expect(before).toMatchObject({
    tick: 360,
    population: 184,
    births: 84,
    causes: { BOTTLENECK: 0 },
  })
  expect(after).toMatchObject({
    tick: 360,
    population: 37,
    births: 84,
    causes: { BOTTLENECK: 147 },
  })
})
it('uses the actual pre-shock survivors for recovery after synchronized old age deaths', () => {
  const r = run(48291, 7200, { shockLoss: 80 })
  expect(r.before?.population).toBe(76)
  expect(r.recovery).toBeCloseTo((5020 - 3600) / hz)
  expect(r.after!.population + r.after!.causes.BOTTLENECK).toBe(r.before!.population)
})
it('keeps temperature changes at the boundary before the next action', () => {
  const r = run(48291, 120, { shift: true })
  expect(r.before).toMatchObject({ tick: 59, temperature: 24 })
  expect(r.after).toMatchObject({ tick: 60, temperature: 58 })
})
it('passes only a frozen, detached observation to the controller', () => {
  let observation: Observation | undefined
  const e = new Engine(
    { ...defaults, population: 1 },
    {
      decide(s) {
        observation = s
        return rules.decide(s)
      },
    },
  )
  const [o] = e.organisms,
    food = e.food.get('F1')!
  o.x = food.x
  o.y = food.y
  e.step()
  expect(observation).toMatchObject({ foodDx: 0, foodDy: 0, canEat: true })
  expect(Object.values(observation!).every((v) => v === null || typeof v !== 'object')).toBe(true)
  expect(Reflect.set(observation!, 'temperature', 55)).toBe(false)
  expect(e.config.temperature).toBe(24)
  expect(o.meals).toBe(1)
})
it.each(['EATING', 'REPRODUCING', 'SEEKING_FOOD', 'DEAD', 'unknown'])(
  'rejects impossible or invalid action %s',
  (request) => {
    const e = new Engine(
      { ...defaults, abundance: 0, population: 1, regeneration: 0 },
      { decide: () => request as BehaviorAction },
    )
    e.step()
    expect(e.organisms[0]).toMatchObject({
      behavior: 'RESTING',
      alive: true,
      meals: 0,
      children: 0,
    })
    expect(e.births).toBe(0)
  },
)
it('isolates past frames and nested snapshot data in both directions', () => {
  const e = new Engine({ ...defaults, mutation: 100 })
  const initial = e.snapshot(),
    saved = structuredClone(initial)
  for (let i = 0; i < 400; i++) e.step()
  expect(initial).toEqual(saved)
  const frame = e.snapshot(),
    child = frame.organisms.find((o) => o.generation === 1)!
  const source = e.organisms.find((o) => o.id === child.id)!
  child.changes[0].delta = 999
  child.parentIds.length = 0
  child.velocity.x = 999
  expect(source.changes[0].delta).not.toBe(999)
  expect(source.parentIds).toHaveLength(1)
  expect(source.velocity.x).not.toBe(999)
  const item = frame.food[0]
  item.quantity = 0
  expect(e.food.get(item.id)?.quantity).toBe(1)
})
it.each([50, 100])('finalizes all parents at end of a %i percent shock', (shockLoss) => {
  const e = new Engine({ ...defaults, shockTick: 400, shockLoss })
  for (let i = 0; i < 400; i++) e.step()
  const dead = e.events.flatMap((v) => (v.tick === 400 && v.final ? [v.final] : []))
  expect(dead.some((o) => o.children)).toBe(true)
  for (const o of [...dead, ...e.organisms])
    expect(o.surviving).toBe(e.organisms.filter((c) => c.parentIds[0] === o.id).length)
  if (shockLoss === 100) expect(e.organisms).toHaveLength(0)
})
it.each([true, false])(
  'accounts for same-tick family starvation in either order (reverse=%s)',
  (reverse) => {
    const e = new Engine(defaults)
    for (let i = 0; i < 365; i++) e.step()
    const child = e.organisms.find((o) => o.generation === 1)!
    const parent = e.organisms.find((o) => o.id === child.parentIds[0])!
    if (reverse) e.organisms.reverse()
    child.energy = parent.energy = 0
    e.step()
    expect(parent.surviving).toBe(0)
    expect(parent.alive).toBe(false)
  },
)
it('preserves the end-of-death-tick count when a child dies later', () => {
  const e = new Engine(defaults)
  for (let i = 0; i < 365; i++) e.step()
  const child = e.organisms.find((o) => o.generation === 1)!
  const parent = e.organisms.find((o) => o.id === child.parentIds[0])!
  parent.energy = 0
  e.step()
  const record = e.events.find((v) => v.final?.id === parent.id)!.final!
  expect(record.surviving).toBe(1)
  child.energy = 0
  e.step()
  expect(record.surviving).toBe(1)
})
