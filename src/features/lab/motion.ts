import { hz, type WorldSnapshot } from '@/engine/contracts'

export function turn(from: number, to: number, t: number) {
  const delta = to - from
  return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * t
}

// Keep a short playout buffer. A 30 Hz tick stream can arrive as alternating
// one- and two-tick jumps. Animate in simulation time, independent of arrival gaps.
export class Motion {
  private frames: WorldSnapshot[] = []
  private cursor = 0
  private last: number | undefined
  push(snapshot: WorldSnapshot) {
    const latest = this.frames.at(-1)
    if (latest && snapshot.tick <= latest.tick) this.reset()
    this.frames.push(snapshot)
    if (this.frames.length > 6) this.frames.shift()
  }
  reset() {
    this.frames = []
    this.last = undefined
  }
  sample(now: number, speed: number) {
    const latest = this.frames.at(-1)!
    const rate = (speed * hz) / 1000
    const target = latest.tick - rate * 68
    const dt = this.last === undefined ? 0 : Math.max(0, now - this.last)
    if (this.last === undefined || dt > 200) this.cursor = target
    this.last = now
    // Gently correct drift, without chasing individual packet arrival times.
    const correction = Math.min(0.15, Math.max(-0.15, (target - this.cursor) / (rate * 400)))
    this.cursor = Math.min(latest.tick, this.cursor + dt * rate * (1 + correction))
    while (this.frames.length > 2 && this.frames[1].tick <= this.cursor) this.frames.shift()
    const [from, to = from] = this.frames
    return { from, to, t: Math.max(0, this.cursor - from.tick) / (to.tick - from.tick || 1) }
  }
}
