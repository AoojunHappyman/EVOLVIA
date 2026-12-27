import type { ExperimentConfig } from './contracts'
import { Runtime } from './protocol'
import type { Engine } from './engine'

// Do not clone genomes, ancestry or mutation histories into animation messages.
export function replayFrame(e: Engine) {
  return {
    tick: e.tick,
    food: Array.from(e.food.values(), ({ x, y }) => ({ x, y })),
    organisms: e.organisms.map(({ id, x, y, heading, energy, maxEnergy, behavior, genome }) => ({
      id,
      x,
      y,
      heading,
      energy,
      maxEnergy,
      behavior,
      speed: genome.speed,
    })),
  }
}
export type ReplayFrame = ReturnType<typeof replayFrame>
import { valid } from './config'
import type { Checkpoint } from '../storage/contracts'

export function trial(draft: ExperimentConfig, index: number, progress: (tick: number) => void) {
  const config = { ...draft.world, seed: (draft.world.seed + index) % 1000000000 }
  if (
    !valid(draft.world) ||
    !Number.isInteger(draft.duration) ||
    draft.duration < 1 ||
    draft.duration > 1000000 ||
    !Number.isInteger(draft.runs) ||
    draft.runs < 1 ||
    draft.runs > 100 ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= draft.runs
  )
    throw Error('Invalid experiment')
  const runtime = new Runtime(() => {})
  runtime.handle({ version: 1, epoch: 0, type: 'INIT', config })
  let last = performance.now()
  for (let tick = 0; tick < draft.duration;) {
    tick = runtime.runUntil(Math.min(tick + 30, draft.duration))
    if (!runtime.engine!.organisms.length) break
    if (performance.now() - last > 150) {
      progress(tick)
      last = performance.now()
    }
  }
  return runtime.checkpoint()
}

export class Replay {
  private cache = new Map<number, Runtime>()
  private limit = 10
  resumedAt = 0
  get cached() {
    return this.cache.size
  }
  private runtime!: Runtime
  private iterator!: Generator<number>
  private tick = -1
  private point: Checkpoint
  constructor(point: Checkpoint) {
    this.point = point
  }
  seek(target: number, progress?: (tick: number) => void) {
    const p = this.point
    if (!Number.isSafeInteger(target) || target < 0 || target > p.tick) throw Error('Invalid tick')
    const nearest = Math.max(-1, ...[...this.cache.keys()].filter((t) => t <= target))
    if (nearest >= 0 && (target < this.tick || nearest > this.tick)) {
      this.runtime = this.cache.get(nearest)!.replayCopy()
      this.iterator = this.runtime.timeline(p)
      this.tick = nearest - 1
    } else if (this.tick < 0 || target < this.tick) {
      this.runtime = new Runtime(() => {})
      const envelope = { version: 1, epoch: 0 }
      this.runtime.handle(
        p.mission === null
          ? { ...envelope, type: 'INIT', config: p.initial }
          : { ...envelope, type: 'MISSION', index: p.mission },
      )
      this.runtime.status.speed = p.speed
      this.iterator = this.runtime.timeline(p)
      this.tick = -1
    }
    this.resumedAt = Math.max(0, this.tick)
    // Long jumps need a few distributed anchors, not every intermediate snapshot.
    const distance = target - this.resumedAt
    const stride = 240 * Math.max(1, Math.ceil(distance / 960))
    let last = performance.now()
    while (this.tick < target) {
      const next = this.iterator.next()
      if (next.done) throw Error('Incomplete replay')
      this.tick = next.value
      if (
        (this.tick % stride === 0 || (distance > 960 && this.tick === target - 30)) &&
        this.tick > 0 &&
        this.tick < p.tick &&
        !this.cache.has(this.tick)
      ) {
        const e = this.runtime.engine!
        // Bound retained graphs by count and a conservative population-based estimate.
        const estimate =
          65536 +
          e.lineage.size * 2048 +
          e.food.size * 768 +
          e.records.length * 512 +
          (e.organisms.length + Math.min(2000, e.lineage.size)) *
            (e.config.controller === 'neural' ? 12288 : 4096)
        this.limit = Math.min(this.limit, Math.floor((48 * 1024 * 1024) / estimate))
        while (this.cache.size && this.cache.size >= this.limit)
          this.cache.delete(this.cache.keys().next().value!)
        if (this.limit) this.cache.set(this.tick, this.runtime.replayCopy())
      }
      if (progress && this.tick % 30 === 0 && performance.now() - last > 100) {
        progress(this.tick)
        last = performance.now()
      }
    }
    return this.runtime
  }
}
