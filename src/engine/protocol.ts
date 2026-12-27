import { valid } from './config'
import { checkpoint, engineVersion, type Checkpoint, type Edit } from '../storage/contracts'
import { missions, assist, afterMissionStep } from './missions'
import {
  speeds,
  hz,
  type SimulationMetrics,
  type Reply,
  type SimulationCommand,
  type SimulationResponse,
  type SimulationStatus,
} from './contracts'
import { Engine } from './engine'
import { collect } from './metrics'
import { Clock } from './world'
export const initial: SimulationStatus = {
  version: 1,
  playing: false,
  speed: 1,
  tick: 0,
  phase: 'READY',
}
export function isCommand(input: unknown): input is SimulationCommand {
  if (!input || typeof input !== 'object') return false
  const c = input as SimulationCommand
  if (c.version !== 1 || !Number.isSafeInteger(c.epoch) || c.epoch < 0) return false
  switch (c.type) {
    case 'SAVE':
      return Number.isSafeInteger(c.request)
    case 'LOAD':
      return checkpoint.safeParse(c.point).success
    case 'STUDY':
      return Number.isSafeInteger(c.request)
    case 'MISSION':
      return Number.isInteger(c.index) && c.index >= 0 && c.index < missions.length
    case 'ASSIST':
      return c.power === 'food' || c.power === 'cool'
    case 'REQUEST_BRAINS':
      return (
        Number.isSafeInteger(c.request) &&
        c.request >= 0 &&
        Array.isArray(c.ids) &&
        c.ids.length <= 4 &&
        c.ids.every((id) => typeof id === 'string' && /^ORG-\d{1,16}$/.test(id))
      )
    case 'REQUEST_LINEAGE':
      return typeof c.id === 'string' && /^ORG-\d+$/.test(c.id)
    case 'START':
    case 'PAUSE':
    case 'STEP':
    case 'REQUEST_SNAPSHOT':
      return true
    case 'INIT':
    case 'RESET':
    case 'UPDATE_CONFIG':
      return valid(c.config)
    case 'SET_SPEED':
      return speeds.includes(c.speed)
    default:
      return false
  }
}
export class Runtime {
  private origin!: import('./contracts').WorldConfig
  private edits: Edit[] = []
  private occupancy: { tick: number; cells: Uint16Array }[] = []
  checkpoint(): Checkpoint {
    const e = this.engine!,
      m = collect(e)
    return {
      schema: 1,
      engine: engineVersion,
      initial: this.origin,
      tick: e.tick,
      mission: this.status.mission?.index ?? null,
      speed: this.status.speed,
      edits: this.edits.slice(),
      rng: e.foodState(),
      state: JSON.stringify([
        e.snapshot(),
        e.activity.exportNetworks().map((n) => Array.from(n.values)),
      ]),
      population: m.population,
      births: m.births,
      deaths: m.deaths,
      dots: e.organisms.map((o) => [o.x / e.config.width, o.y / e.config.height]),
    }
  }
  replayCopy() {
    const copy = new Runtime(() => {})
    copy.engine = this.engine!.replayCopy()
    copy.status = structuredClone(this.status)
    copy.origin = this.origin
    copy.edits = this.edits.slice()
    return copy
  }
  *timeline(p: Checkpoint, markers: import('./contracts').SimulationEvent[] = []) {
    const e = this.engine!
    let i = this.edits.length
    for (;;) {
      while (i < p.edits.length && p.edits[i].tick === e.tick) {
        const edit = p.edits[i++]
        if (edit.type === 'UPDATE_CONFIG') e.update(edit.config)
        else if (!this.status.mission || !assist(e, this.status.mission, edit.power))
          throw Error('Invalid assist')
        this.edits.push(edit)
        if (this.pending.at(-1)?.tick === e.tick) this.pending[this.pending.length - 1] = collect(e)
      }
      for (const ev of e.events)
        if (ev.type === 'ENVIRONMENT' || ev.type === 'POPULATION_EXTINCT') {
          markers.push(ev)
          if (markers.length > 9602) markers.shift()
        }
      e.events.length = 0
      if (e.tick === p.tick) break
      yield e.tick
      if (!e.organisms.length || this.status.mission?.finished) throw Error('Past end')
      this.step()
      if (this.pending.length > 600) this.pending.shift()
    }
    const check = this.checkpoint()
    if (
      check.state !== p.state ||
      check.rng !== p.rng ||
      check.population !== p.population ||
      check.deaths !== p.deaths ||
      check.births !== p.births
    )
      throw Error('Replay mismatch')
    yield e.tick
  }
  private restore(p: Checkpoint) {
    const e = this.engine!,
      baseline = collect(e),
      markers: import('./contracts').SimulationEvent[] = []
    const timeline = this.timeline(p, markers)
    while (!timeline.next().done) {
      // Consume the same timeline that powers interactive playback.
    }
    this.status.playing = false
    this.status.phase = 'PAUSED'
    this.status.speed = p.speed
    this.send({ type: 'READY', config: e.config })
    this.send({ type: 'RESTORED', baseline, markers })
    this.flush(true, true)
  }
  engine?: Engine
  status = { ...initial }
  epoch = 0
  private clock = new Clock()
  private frame = 0
  private publishMs = 0
  private pending: SimulationMetrics[] = []
  runUntil(target: number) {
    const e = this.engine!
    while (e.tick < target && e.organisms.length && !this.status.mission?.finished) {
      this.step()
      e.events.length = 0
      this.pending.length = 0
    }
    return e.tick
  }
  private step() {
    const e = this.engine!
    e.step()
    if (e.tick % hz === 0) {
      const cells = new Uint16Array(48 * 48)
      for (const o of e.organisms)
        cells[
          Math.floor((o.y * 48) / e.config.height) * 48 + Math.floor((o.x * 48) / e.config.width)
        ]++
      this.occupancy.push({ tick: e.tick, cells })
      if (this.occupancy.length > 600) this.occupancy.shift()
    }
    if (this.status.mission) {
      afterMissionStep(e, this.status.mission)
      if (this.status.mission.finished) {
        this.status.playing = false
        this.status.phase = 'PAUSED'
      }
    }
    if (e.tick % hz === 0 || !e.organisms.length) this.pending.push(collect(e))
  }
  private lastSnapshotTick = -1
  private emit: (message: SimulationResponse) => void
  constructor(emit: (message: SimulationResponse) => void) {
    this.emit = emit
  }
  private send(reply: Reply) {
    this.emit({ version: 1, epoch: this.epoch, ...reply })
  }
  private flush(full = false, metrics = false) {
    const e = this.engine!
    this.status.tick = e.tick
    if (!e.organisms.length) {
      this.status.phase = 'EXTINCT'
      this.status.playing = false
    }
    for (const event of e.events) this.send({ type: 'EVENT', event })
    e.events.length = 0
    if (full) {
      this.lastSnapshotTick = e.tick
      this.send({ type: 'SNAPSHOT', snapshot: e.snapshot() })
      this.frame = 0
    }
    if (metrics) {
      const last = this.pending.at(-1)
      const current = last?.tick === e.tick ? last : collect(e)
      this.send({ type: 'METRICS', metrics: current, samples: this.pending })
      this.pending = []
      this.publishMs = 0
    }
    const status = { ...this.status }
    if (status.mission) status.mission = { ...status.mission }
    this.send({ type: 'STATUS', status })
  }
  fail() {
    this.status.phase = 'ERROR'
    this.status.playing = false
    this.send({ type: 'ERROR', message: 'เกิดข้อผิดพลาดในการจำลอง กรุณาเริ่มโลกใหม่' })
  }
  handle(input: unknown) {
    if (!isCommand(input)) {
      const epoch = (input as Partial<SimulationCommand> | null)?.epoch
      this.emit({
        version: 1,
        epoch: typeof epoch === 'number' && Number.isSafeInteger(epoch) ? epoch : this.epoch,
        type: 'ERROR',
        message: 'คำสั่งหรือการตั้งค่าโลกไม่ถูกต้อง',
      })
      return
    }
    const c = input
    if (c.epoch < this.epoch) return
    if (c.type === 'INIT' || c.type === 'RESET' || c.type === 'MISSION' || c.type === 'LOAD') {
      const index = c.type === 'MISSION' ? c.index : c.type === 'LOAD' ? c.point.mission : null
      const config =
        c.type === 'MISSION'
          ? missions[c.index].world
          : c.type === 'LOAD'
            ? index === null
              ? c.point.initial
              : missions[index].world
            : c.config
      this.origin = { ...config }
      this.edits = []
      this.occupancy = []
      this.epoch = c.epoch
      this.engine = new Engine(config)
      this.pending = [collect(this.engine)]
      this.status = { ...initial, speed: this.status.speed }
      if (index !== null) {
        this.status.mission = {
          index,
          drops: missions[index].drops,
          cooledUntil: 0,
          finished: false,
        }
        this.status.phase = 'RUNNING'
        this.status.playing = true
        this.engine.log('SIMULATION_STARTED')
      }
      this.clock = new Clock()
      if (c.type === 'LOAD') {
        this.restore(c.point)
        return
      }
      if (c.type === 'RESET') this.engine.log('SIMULATION_RESET')
      this.send({ type: 'READY', config })
      this.flush(true, true)
      return
    }
    const e = this.engine
    if (!e || c.epoch !== this.epoch) {
      this.fail()
      return
    }
    switch (c.type) {
      case 'SAVE':
        this.send({ type: 'SAVED', request: c.request, point: this.checkpoint() })
        return
      case 'STUDY':
        this.flush(true, true)
        this.send({
          type: 'STUDY',
          request: c.request,
          data: {
            config: e.config,
            occupancy: this.occupancy,
            edits: this.edits,
            initial: this.origin,
            current: collect(e),
            tick: e.tick,
            rows: e.activity.observations(e.organisms),
            food: [...e.food.values()],
            deaths: collect(e).deaths,
          },
        })
        return
      case 'REQUEST_BRAINS':
        this.send({
          type: 'BRAINS',
          request: c.request,
          rows: e.activity.inspect(c.ids, e.organisms),
        })
        return
      case 'REQUEST_LINEAGE':
        this.send({
          type: 'LINEAGE',
          id: c.id,
          path: e.lineage.trace(c.id).slice(0, 81),
          ...e.lineage.descend(c.id),
        })
        return
      case 'ASSIST':
      case 'UPDATE_CONFIG':
        if (c.type === 'ASSIST') {
          if (!this.status.mission || !assist(e, this.status.mission, c.power)) return
        } else {
          if (this.status.mission) return
          if (!e.update(c.config)) {
            this.flush(this.lastSnapshotTick !== e.tick, true)
            return
          }
        }
        this.edits.push(
          c.type === 'ASSIST'
            ? { type: 'ASSIST', power: c.power, tick: e.tick }
            : { type: 'UPDATE_CONFIG', config: c.config, tick: e.tick },
        )
        // A change can coincide with an unpublished sample at this same tick.
        if (this.pending.at(-1)?.tick === e.tick) this.pending[this.pending.length - 1] = collect(e)
        this.flush(c.type === 'ASSIST' || this.lastSnapshotTick !== e.tick, true)
        return
      case 'SET_SPEED':
        this.status.speed = c.speed
        break
      case 'REQUEST_SNAPSHOT':
        this.flush(true, true)
        return
      case 'START':
        if (this.status.mission?.finished) return
        if (!this.status.playing && e.organisms.length) {
          this.status.playing = true
          this.status.phase = 'RUNNING'
          e.log('SIMULATION_STARTED')
        }
        break
      case 'STEP':
      case 'PAUSE':
        if (this.status.mission?.finished) return
        if (this.status.playing) e.log('SIMULATION_PAUSED')
        this.status.playing = false
        this.status.phase = 'PAUSED'
        if (c.type === 'STEP' && e.organisms.length) this.step()
        this.flush(true, true)
        return
    }
    this.flush()
  }
  advance(ms: number) {
    if (!this.status.playing) return
    const e = this.engine!,
      n = this.clock.advance(ms, this.status.speed)
    this.frame += ms
    this.publishMs += ms
    for (let i = 0; i < n && this.status.playing && e.organisms.length; i++) this.step()
    const done = !e.organisms.length || this.status.mission?.finished
    if ((this.frame >= 50 && e.tick !== this.lastSnapshotTick) || done)
      this.flush(true, this.publishMs >= 1000 || done)
  }
}
