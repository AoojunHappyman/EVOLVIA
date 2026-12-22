import { it, expect } from 'vitest'
import { Runtime } from '../engine/protocol'
import { defaults } from '../engine/config'
import { collect } from '../engine/metrics'
import type { Action, SimulationResponse } from '../engine/contracts'
import { decode } from './contracts'
import { brainProjection } from '../analytics/brainProjection'
import { imported } from '../analytics/imported'
function setup() {
  let study: Extract<SimulationResponse, { type: 'STUDY' }> | undefined
  const runtime = new Runtime((m) => {
    if (m.type === 'STUDY') study = m
  })
  function send(action: Action) {
    runtime.handle({ version: 1, epoch: 1, ...action })
  }
  function play(n: number) {
    send({ type: 'START' })
    for (let i = 0; i < n; i++) runtime.advance(100)
    send({ type: 'PAUSE' })
  }
  return { send, play, runtime, study: () => study!.data }
}
it.each(['rules', 'random', 'neural'] as const)(
  'restores %s and continues identically',
  (controller) => {
    const a = setup(),
      b = setup()
    a.send({ type: 'INIT', config: { ...defaults, controller } })
    a.send({ type: 'SET_SPEED', speed: 5 })
    a.play(20)
    a.send({ type: 'UPDATE_CONFIG', config: { ...defaults, temperature: 39, regeneration: 4 } })
    a.play(20)
    const point = decode(JSON.parse(JSON.stringify(a.runtime.checkpoint()))).point
    b.send({ type: 'LOAD', point })
    expect(b.runtime.status.playing).toBe(false)
    expect(b.runtime.checkpoint()).toEqual(point)
    a.play(15)
    b.play(15)
    expect(a.runtime.checkpoint()).toEqual(b.runtime.checkpoint())
    expect(collect(a.runtime.engine)).toEqual(collect(b.runtime.engine))
    b.send({ type: 'STUDY', request: 1 })
    const data = b.study()
    expect(data.tick).toBe(data.current?.tick)
    expect(data.occupancy?.length).toBe(27)
    expect(data.edits).toHaveLength(1)
  },
)
it('reconstructs mission power charges and cooldowns', () => {
  const a = setup(),
    b = setup()
  a.send({ type: 'MISSION', index: 1 })
  a.play(3)
  a.send({ type: 'ASSIST', power: 'food' })
  a.send({ type: 'ASSIST', power: 'cool' })
  a.play(12)
  b.send({ type: 'LOAD', point: a.runtime.checkpoint() })
  expect(b.runtime.status.mission).toEqual(a.runtime.status.mission)
  a.play(155)
  b.play(155)
  expect(b.runtime.checkpoint()).toEqual(a.runtime.checkpoint())
})
it('rejects incompatible or altered checkpoints', () => {
  const a = setup()
  a.send({ type: 'INIT', config: defaults })
  const point = a.runtime.checkpoint()
  expect(() => decode({ ...point, schema: 2 })).toThrow()
  expect(() => setup().send({ type: 'LOAD', point: { ...point, rng: 0 } })).toThrow()
})
it('projects rank-one brains without inventing a second component', () => {
  const axes = brainProjection([new Float32Array([1, 2]), new Float32Array([3, 6])])
  expect(axes).toHaveLength(1)
  expect(axes[0].ratio).toBeCloseTo(1)
})
it('checks imported seed pairs and recomputes differences', () => {
  const a = { seed: 3, population: 4, tick: 100 }
  const comparison = {
    name: 'test',
    config: [defaults, defaults],
    horizon: 100,
    runs: [{ seed: 3, a, b: { ...a, population: 0, tick: 30 } }],
  }
  expect(imported({ comparison })[0].delta).toBe(-4)
  comparison.runs[0].seed = 0
  expect(() => imported({ comparison })).toThrow()
})
