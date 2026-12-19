import { it, expect } from 'vitest'
import { Runtime, isCommand } from './protocol'
import { defaults } from './config'
import type { SimulationResponse, Action } from './contracts'
function setup(config = defaults) {
  const messages: SimulationResponse[] = []
  const rt = new Runtime((m) => messages.push(structuredClone(m)))
  function send(a: Action, epoch = 1) {
    rt.handle({ version: 1, epoch, ...a })
  }
  send({ type: 'INIT', config })
  return { rt, messages, send }
}
it('rejects malformed commands and recovers', () => {
  const { messages, send } = setup()
  for (const x of [null, {}, true, { version: 1, epoch: 0, type: 'UNKNOWN' }])
    expect(isCommand(x)).toBe(false)
  send({ type: 'SET_SPEED', speed: 42 })
  send({ type: 'UPDATE_CONFIG', config: { ...defaults, seed: -1 } })
  expect(messages.slice(-2).map((m) => m.type)).toEqual(['ERROR', 'ERROR'])
  send({ type: 'REQUEST_SNAPSHOT' })
  expect(messages.at(-3)?.type).toBe('SNAPSHOT')
})
it('synchronizes fixed steps, pause, reset and ignores old epochs', () => {
  const { rt, messages, send } = setup()
  expect(messages.map((m) => m.type)).toEqual(['READY', 'SNAPSHOT', 'METRICS', 'STATUS'])
  send({ type: 'START' })
  send({ type: 'START' })
  rt.advance(100)
  expect(rt.status.tick).toBe(3)
  send({ type: 'SET_SPEED', speed: 5 })
  rt.advance(100)
  send({ type: 'PAUSE' })
  send({ type: 'PAUSE' })
  rt.advance(100)
  expect(rt.status.tick).toBe(18)
  send({ type: 'STEP' })
  expect(rt.status.tick).toBe(19)
  send({ type: 'UPDATE_CONFIG', config: { ...defaults, temperature: 50, seed: 1 } })
  expect(rt.engine?.config).toEqual({ ...defaults, temperature: 50 })
  send({ type: 'START' })
  send({ type: 'RESET', config: defaults }, 2)
  send({ type: 'START' })
  expect(rt.status).toMatchObject({ playing: false, tick: 0, phase: 'READY', speed: 5 })
  expect(messages.at(-3)).toEqual({ ...messages[1], epoch: 2 })
})
it('emits a final state and stops on extinction', () => {
  const { rt, messages, send } = setup({ ...defaults, lifespan: 1, population: 1 })
  send({ type: 'START' })
  for (let i = 0; i < 100; i++) rt.advance(10)
  expect(rt.status.phase).toBe('EXTINCT')
  expect(messages.at(-2)).toMatchObject({ type: 'METRICS', metrics: { population: 0 } })
  expect(messages.some((m) => m.type === 'EVENT' && m.event.final?.cause === 'OLD_AGE')).toBe(true)
})
it('limits transport cadence independently of fixed ticks', () => {
  const { rt, send, messages } = setup()
  send({ type: 'START' })
  messages.length = 0
  for (let i = 0; i < 100; i++) rt.advance(10)
  expect(rt.engine?.tick).toBe(30)
  expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(20)
  expect(messages.filter((m) => m.type === 'METRICS')).toHaveLength(1)
})
it('refreshes pending samples when live settings change at a sample boundary', () => {
  const { rt, send, messages } = setup()
  send({ type: 'SET_SPEED', speed: 5 })
  send({ type: 'START' })
  rt.advance(100)
  rt.advance(100)
  send({ type: 'UPDATE_CONFIG', config: { ...defaults, temperature: 58, regeneration: 2 } })
  expect(messages.at(-2)).toMatchObject({
    type: 'METRICS',
    metrics: { tick: 30, temperature: 58, regeneration: 2 },
    samples: [{ tick: 30, temperature: 58, regeneration: 2 }],
  })
  rt.advance(10)
  send({ type: 'UPDATE_CONFIG', config: { ...defaults, temperature: 42 } })
  expect(messages.at(-3)).toMatchObject({ type: 'SNAPSHOT', snapshot: { tick: 31 } })
  expect(messages.at(-2)).toMatchObject({
    type: 'METRICS',
    metrics: { tick: 31, temperature: 42 },
    samples: [],
  })
})
