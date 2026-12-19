import { afterEach, it, vi, expect } from 'vitest'
import { connect, reset, select, usePlayback, useSelection, events } from './state'
import { defaults } from './engine/config'
import { Engine } from './engine/engine'
import { collect } from './engine/metrics'
import type { Reply, SimulationCommand, SimulationResponse } from './engine/contracts'
class Port {
  posted: SimulationCommand[] = []
  terminate = vi.fn()
  onmessage?: (event: { data: SimulationResponse }) => void
  postMessage(c: SimulationCommand) {
    this.posted.push(c)
  }
  reply(r: Reply, epoch = this.posted.at(-1)!.epoch) {
    this.onmessage?.({ data: { ...r, epoch, version: 1 } })
  }
}
const ports: Port[] = []
function setup() {
  vi.stubGlobal(
    'Worker',
    class extends Port {
      constructor() {
        super()
        ports.push(this)
      }
    },
  )
  return connect()
}
afterEach(() => {
  vi.unstubAllGlobals()
  ports.length = 0
})
it('drops pre-reset snapshots, pauses hidden tabs and terminates on unmount', () => {
  const stop = setup(),
    port = ports[0],
    old = port.posted[0].epoch
  reset()
  port.reply({ type: 'READY', config: defaults })
  port.reply(
    {
      type: 'STATUS',
      status: { version: 1, phase: 'RUNNING', playing: true, tick: 500, speed: 1 },
    },
    old,
  )
  expect(usePlayback.getState().tick).toBe(0)
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(port.posted.at(-1)?.type).toBe('PAUSE')
  hidden.mockRestore()
  stop()
  expect(port.terminate).toHaveBeenCalledOnce()
})
it('retains final selected state and bounds event and metric history', () => {
  const stop = setup(),
    port = ports[0]
  const e = new Engine({ ...defaults, population: 1, abundance: 0 })
  select(e.organisms[0].id)
  e.organisms[0].energy = 0.00001
  e.step()
  for (const event of e.events) port.reply({ type: 'EVENT', event })
  for (let tick = 0; tick < 1100; tick++) {
    port.reply({ type: 'EVENT', event: { version: 1, tick, type: 'SIMULATION_PAUSED' } })
    const metrics = { ...collect(e), tick: tick * 30 }
    port.reply({ type: 'METRICS', metrics, samples: [metrics] })
  }
  expect(useSelection.getState().final?.cause).toBe('STARVATION')
  expect(events).toHaveLength(1000)
  expect(usePlayback.getState().history).toHaveLength(600)
  reset()
  expect(useSelection.getState().final).toBeUndefined()
  stop()
})
it('restarts after a worker error', () => {
  const stop = setup()
  ports[0].reply({ type: 'ERROR', message: 'failure' })
  expect(usePlayback.getState().phase).toBe('ERROR')
  reset()
  expect(ports).toHaveLength(2)
  ports[1].reply({ type: 'READY', config: defaults })
  expect(usePlayback.getState().error).toBe('')
  stop()
})
it('replaces already published same-tick settings without duplicating history', () => {
  const stop = setup(),
    port = ports[0]
  port.reply({ type: 'READY', config: defaults })
  const metrics = collect(new Engine(defaults))
  port.reply({ type: 'METRICS', metrics, samples: [metrics] })
  port.reply({ type: 'METRICS', metrics: { ...metrics, temperature: 58 }, samples: [] })
  expect(usePlayback.getState().history.map((m) => m.temperature)).toEqual([58])
  expect(usePlayback.getState().baseline.temperature).toBe(58)
  stop()
})
it('keeps pressure and extinction markers beyond general event eviction and trims to the oldest sample', () => {
  const stop = setup(),
    port = ports[0]
  port.reply({ type: 'READY', config: defaults })
  const metrics = collect(new Engine(defaults))
  const event = (tick: number, detail: string) =>
    port.reply({
      type: 'EVENT',
      event: { tick, version: 1, type: 'ENVIRONMENT', environment: 'settings', detail },
    })
  event(0, 'old')
  event(0, 'final')
  event(30, 'retained')
  for (let i = 0; i < 1100; i++)
    port.reply({ type: 'EVENT', event: { tick: 31, version: 1, type: 'ORGANISM_BORN' } })
  expect(events.some((v) => v.type === 'ENVIRONMENT')).toBe(false)
  expect(usePlayback.getState().markers.map((v) => v.detail)).toEqual(['old', 'final', 'retained'])
  const samples = Array.from({ length: 601 }, (_, i) => ({ ...metrics, tick: i * 30 }))
  port.reply({ type: 'METRICS', metrics: samples[600], samples })
  expect(usePlayback.getState().markers.map((v) => v.tick)).toEqual([30])
  port.reply({
    type: 'EVENT',
    event: { tick: 18001, version: 1, type: 'ENVIRONMENT', environment: 'bottleneck' },
  })
  port.reply({ type: 'EVENT', event: { tick: 18001, version: 1, type: 'POPULATION_EXTINCT' } })
  expect(usePlayback.getState().markers.map((v) => v.type)).toEqual([
    'ENVIRONMENT',
    'ENVIRONMENT',
    'POPULATION_EXTINCT',
  ])
  reset()
  expect(usePlayback.getState().markers).toEqual([])
  stop()
})
