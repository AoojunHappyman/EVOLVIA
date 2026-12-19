import { it, expect } from 'vitest'
import { defaults } from './config'
import { hz, type Action, type SimulationMetrics, type SimulationStatus } from './contracts'
import { missions, stars, portion, coolSeconds } from './missions'
import { Runtime, isCommand } from './protocol'

function start(index: number) {
  let metrics: SimulationMetrics | undefined
  let latest: SimulationStatus | undefined
  const rt = new Runtime((m) => {
    if (m.type === 'METRICS') metrics = m.metrics
    if (m.type === 'STATUS') latest = m.status
  })
  function send(a: Action, epoch = 1) {
    rt.handle({ version: 1, epoch, ...a })
  }
  send({ type: 'MISSION', index })
  send({ type: 'SET_SPEED', speed: 5 })
  function seconds(n: number) {
    for (let i = 0; i < n * 2; i++) rt.advance(100)
  }
  return { send, rt, seconds, metrics: () => metrics!, status: () => latest! }
}

it('validates mission identifiers and powers', () => {
  const base = { version: 1, epoch: 1 }
  for (const index of [-1, 0.5, missions.length, '1', NaN])
    expect(isCommand({ ...base, type: 'MISSION', index })).toBe(false)
  expect(isCommand({ ...base, type: 'ASSIST', power: 'unknown' })).toBe(false)
})
it('enforces charges and world rules even while paused and clears them on reset', () => {
  const { rt, send, status, metrics } = start(0)
  send({ type: 'PAUSE' })
  const food = metrics().food
  for (let i = 0; i < 4; i++) send({ type: 'ASSIST', power: 'food' })
  send({ type: 'ASSIST', power: 'cool' })
  send({ type: 'UPDATE_CONFIG', config: { ...defaults, temperature: 53 } })
  expect(metrics().food).toBe(food + 2 * portion)
  expect(status().mission).toMatchObject({ drops: 0, cooledUntil: 0 })
  expect(rt.engine?.config).toEqual(missions[0].world)
  send({ type: 'RESET', config: defaults }, 2)
  send({ type: 'ASSIST', power: 'food' }, 2)
  expect(metrics().food).toBe(300)
  expect(status().mission).toBeUndefined()
  expect(rt.engine?.config).toEqual(defaults)
})
it('expires cooling on simulation time and prevents reuse', () => {
  const { send, rt, seconds } = start(1)
  seconds(3)
  send({ type: 'ASSIST', power: 'cool' })
  send({ type: 'PAUSE' })
  seconds(30)
  expect(rt.engine?.config.temperature).toBe(24)
  send({ type: 'START' })
  seconds(coolSeconds - 1)
  expect(rt.engine?.config.temperature).toBe(24)
  seconds(1)
  send({ type: 'ASSIST', power: 'cool' })
  expect(rt.engine?.config.temperature).toBe(56)
})
it.each([
  { index: 0, drops: [2, 10], cool: -1 },
  { index: 1, drops: [5, 15, 30], cool: 30 },
  { index: 2, drops: [0, 0, 0], cool: 0 },
])(
  'allows three stars in mission $index and freezes at the exact deadline',
  ({ index, drops, cool }) => {
    const { send, rt, seconds, metrics, status } = start(index)
    const m = missions[index]
    for (let t = 0; t < m.seconds; t++) {
      for (const d of drops) if (t === d) send({ type: 'ASSIST', power: 'food' })
      if (t === cool) send({ type: 'ASSIST', power: 'cool' })
      if (t === m.seconds - 1) rt.advance(12)
      seconds(1)
    }
    const end = m.seconds * hz
    expect(status()).toMatchObject({ playing: false, tick: end, mission: { finished: true } })
    expect(metrics().tick).toBe(end)
    expect(stars(m, metrics()[m.metric])).toBe(3)
    const before = metrics()
    send({ type: 'START' })
    send({ type: 'STEP' })
    send({ type: 'ASSIST', power: 'food' })
    seconds(1)
    expect(rt.engine?.tick).toBe(end)
    expect(metrics()).toBe(before)
  },
)
it('awards stars only at each exact threshold', () => {
  for (const m of missions)
    m.targets.forEach((n, i) => {
      expect(stars(m, n - 1)).toBe(i)
      expect(stars(m, n)).toBe(i + 1)
    })
})
