import { it, expect } from 'vitest'
import { Replay, trial } from './replay'
import { Runtime } from './protocol'
import { defaults } from './config'
import type { Action, ExperimentConfig } from './contracts'

const draft: ExperimentConfig = {
  version: 1,
  name: 'demo',
  description: '',
  world: { ...defaults, population: 12, seed: 999999999 },
  duration: 71,
  runs: 2,
}
const simulate = (index: number) => trial(draft, index, () => {})
it('repeats each seed, wraps within bounds and stops on a partial second', () => {
  const first = simulate(0)
  expect(first.tick).toBe(71)
  expect(first).toEqual(simulate(0))
  expect(simulate(1).initial.seed).toBe(0)
  expect(draft.world.seed).toBe(999999999)
  expect(() => simulate(2)).toThrow()
})
it('ends early on extinction', () => {
  const result = trial(
    { ...draft, world: { ...draft.world, shockTick: 3, shockLoss: 100 } },
    0,
    () => {},
  )
  expect(result.tick).toBe(3)
  expect(result.population).toBe(0)
  expect(new Replay(result).seek(3).checkpoint()).toEqual(result)
})
it.each(['rules', 'random', 'neural'] as const)(
  'seeks before and after edits with %s',
  (controller) => {
    const live = new Runtime(() => {})
    const send = (action: Action) => live.handle({ version: 1, epoch: 1, ...action })
    const config = { ...draft.world, controller }
    send({ type: 'INIT', config })
    live.runUntil(14)
    const before = live.checkpoint()
    live.runUntil(15)
    send({ type: 'UPDATE_CONFIG', config: { ...config, temperature: 38 } })
    send({ type: 'UPDATE_CONFIG', config: { ...config, temperature: 27 } })
    const after = live.checkpoint()
    live.runUntil(62)
    const end = live.checkpoint(),
      replay = new Replay(end)
    expect(replay.seek(15).checkpoint()).toEqual(after)
    expect(replay.seek(14).checkpoint()).toEqual(before)
    expect(replay.seek(62).checkpoint()).toEqual(end)
    const branch = new Runtime(() => {})
    branch.handle({ type: 'LOAD', version: 1, epoch: 1, point: replay.seek(15).checkpoint() })
    branch.runUntil(62)
    expect(branch.checkpoint()).toEqual(end)
    expect(() => replay.seek(63)).toThrow()
    expect(() => new Replay({ ...end, state: 'corrupt' }).seek(62)).toThrow()
  },
)
it('restores mission charges across a backward seek', () => {
  const live = new Runtime(() => {})
  live.handle({ version: 1, epoch: 1, type: 'MISSION', index: 1 })
  live.runUntil(8)
  live.handle({ version: 1, epoch: 1, type: 'ASSIST', power: 'food' })
  live.runUntil(19)
  const replay = new Replay(live.checkpoint())
  expect(replay.seek(19).status.mission).toEqual(live.status.mission)
  expect(replay.seek(7).checkpoint().edits).toHaveLength(0)
  expect(replay.seek(8).checkpoint().edits).toHaveLength(1)
})

it.each(['neural', 'rules', 'random'] as const)(
  'resumes cached %s state and applies same-tick changes once',
  (controller) => {
    const live = new Runtime(() => {})
    const config = { ...defaults, controller, population: 24 }
    live.handle({ version: 1, epoch: 1, type: 'INIT', config })
    live.runUntil(240)
    const edit = {
      version: 1,
      epoch: 1,
      type: 'UPDATE_CONFIG',
      config: { ...config, temperature: 33 },
    }
    live.handle(edit)
    live.handle(edit)
    const at = live.checkpoint()
    expect(at.edits).toHaveLength(1)
    live.runUntil(310)
    const middle = live.checkpoint()
    live.runUntil(520)
    const point = live.checkpoint(),
      replay = new Replay(point)
    replay.seek(520)
    expect(replay.cached).toBe(2)
    expect(replay.seek(310).checkpoint()).toEqual(middle)
    expect(replay.resumedAt).toBeGreaterThan(0)
    expect(replay.seek(240).checkpoint()).toEqual(at)
    expect(replay.seek(520).checkpoint()).toEqual(point)
    const loaded = new Runtime(() => {})
    loaded.handle({ type: 'LOAD', point, version: 1, epoch: 1 })
    loaded.handle(edit)
    expect(loaded.checkpoint()).toEqual(point)
  },
)
