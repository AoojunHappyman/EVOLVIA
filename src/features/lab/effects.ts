import type { Organism, Point, WorldSnapshot } from '@/engine/contracts'

export type Burst = Point & {
  kind: 'birth' | 'meal' | 'loss' | 'drop'
  start: number
  size: number
}
const tau = 2 * Math.PI
const life = { birth: 0.82, meal: 0.42, loss: 0.64, drop: 0.55 }
const colors = { birth: '#fff1a0', meal: '#cdff67', loss: '#ff7898', drop: '#a4ff75' }

// Compare completed snapshots, not individual animation frames. No event queue
// consumption and no changes to the simulation's random streams.
export function bursts(
  previous: ReadonlyMap<string, Organism>,
  before: WorldSnapshot,
  now: WorldSnapshot,
  time: number,
) {
  const result: Burst[] = []
  function add(kind: Burst['kind'], p: Point, size: number) {
    result.push({ kind, x: p.x, y: p.y, start: time, size })
  }
  if (now.tick < before.tick) return result
  if (now.food.length - before.food.length > 20) {
    const old = new Set(before.food.map((f) => f.id))
    for (const f of now.food) if (!old.has(f.id)) add('drop', f, 12)
  }
  let born = 0
  for (const o of now.organisms) {
    const old = previous.get(o.id)
    if (!old) {
      if (o.birthTick > before.tick) add('birth', o, o.genome.size)
      born++
    } else if (old.meals < o.meals) add('meal', o, o.genome.size)
  }
  if (now.organisms.length < previous.size + born) {
    const living = new Set(now.organisms.map((o) => o.id))
    for (const o of previous.values()) if (!living.has(o.id)) add('loss', o, o.genome.size)
  }
  return result
}

export class Effects {
  private active: Burst[] = []
  reset() {
    this.active = []
  }
  enqueue(items: Burst[]) {
    if (items.length) this.active = this.active.concat(items).slice(-96)
  }
  paint(c: CanvasRenderingContext2D, time: number, u: number, v: number, scale: number, z: number) {
    if (!this.active.length) return
    c.save()
    c.lineCap = 'round'
    let kept = 0
    for (const fx of this.active) {
      const t = (time - fx.start) / life[fx.kind]
      if (t >= 1) continue
      this.active[kept++] = fx
      const x = fx.x * u,
        y = fx.y * v,
        s = fx.size * scale
      const ease = 1 - (1 - t) ** 3
      const loss = fx.kind === 'loss',
        birth = fx.kind === 'birth'
      const r = s * (0.68 + ease * (birth ? 2.25 : 1.33))
      c.strokeStyle = colors[fx.kind]
      c.globalAlpha = (1 - t) ** 2 * 0.9
      c.lineWidth = Math.max(0.75 / z, s * 0.16 * (1 - ease))
      if (!loss) {
        c.beginPath()
        c.arc(x, y, r, 0, tau)
        c.stroke()
      }
      c.globalAlpha = 1 - t
      c.lineWidth = Math.max(1 / z, s * 0.13) * (1 - t * 0.67)
      c.beginPath()
      const n = birth ? 9 : loss ? 7 : 4
      for (let i = 0; i < n; i++) {
        const a = x + y + (i * tau) / n + t * 0.6
        const d = r * (i % 2 ? 0.86 : 1.12)
        const length = s * (birth ? 0.74 : 0.42) * (1 - t)
        const dx = Math.cos(a),
          dy = Math.sin(a)
        c.moveTo(x + dx * d, y + dy * d)
        c.lineTo(x + dx * (d + length), y + dy * (d + length))
      }
      c.stroke()
    }
    this.active.length = kept
    c.restore()
  }
}
