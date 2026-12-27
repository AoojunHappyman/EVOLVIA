import type { ExperimentConfig } from './contracts'
import { Runtime } from './protocol'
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
  private runtime!: Runtime
  private iterator!: Generator<number>
  private tick = -1
  private point: Checkpoint
  constructor(point: Checkpoint) {
    this.point = point
  }
  seek(target: number) {
    const p = this.point
    if (!Number.isSafeInteger(target) || target < 0 || target > p.tick) throw Error('Invalid tick')
    if (this.tick < 0 || target < this.tick) {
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
    while (this.tick < target) {
      const next = this.iterator.next()
      if (next.done) throw Error('Incomplete replay')
      this.tick = next.value
    }
    return this.runtime
  }
}
