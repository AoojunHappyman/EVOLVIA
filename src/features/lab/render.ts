import { landscape } from '@/engine/world'
import { behavior } from '../labels'
import { makeCells, tint, flagellum } from './cells'
import { backdrop } from './backdrop'
import { atmosphere, starField } from './atmosphere'
import { Effects, bursts } from './effects'
import { bound, ease, gestures, viewport } from './camera'
import { Motion, turn } from './motion'
import type { Organism, WorldSnapshot } from '@/engine/contracts'
import { select, useFrame, useSelection, useCamera, usePrefs, usePlayback } from '@/state'
const tau = 2 * Math.PI
export function mountCanvas(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d', { alpha: false })!
  const motion = new Motion()
  let cells: ReturnType<typeof makeCells> | undefined
  let w = 0,
    h = 0,
    d = 1,
    frame = 0,
    last = 0,
    animation = 0,
    view = useCamera.getState()
  const effects = new Effects()
  let sky: ReturnType<typeof atmosphere> | undefined
  let outside: CanvasGradient
  let stars: CanvasPattern | undefined
  let layout = viewport(0, 0)
  let temperature = useFrame.getState().active.temperature
  const headings = new Map<string, number>()
  let idleFrame: number | undefined
  const terrain = backdrop(invalidate)
  let indexed: WorldSnapshot | undefined
  motion.push(useFrame.getState().snapshot)
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  let previous = new Map<string, Organism>()
  const shown = new Map<string, { x: number; y: number; r: number }>()
  function invalidate() {
    if (idleFrame !== undefined) {
      clearTimeout(idleFrame)
      idleFrame = undefined
    }
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    d = usePrefs.getState().quality === 'High' ? Math.min(devicePixelRatio, 2) : 1
    canvas.width = w * d
    canvas.height = h * d
    c.setTransform(d, 0, 0, d, 0, 0)
    outside = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2)
    outside.addColorStop(0, '#0d313b')
    outside.addColorStop(1, '#030816')
    const before = layout
    layout = viewport(w, h)
    const camera = useCamera.getState()
    if (before.w && before.h) {
      const offset = before.fromScreen(camera.x, camera.y)
      const next = layout.toScreen(
        (offset.x * layout.w) / before.w,
        (offset.y * layout.h) / before.h,
      )
      view = bound({ ...next, zoom: camera.zoom }, w, h)
    } else view = bound(camera, w, h)
    useCamera.setState(view)

    invalidate()
  }
  function draw(now: number) {
    frame = 0
    if (!w || !h || document.hidden) return
    cells ??= makeCells()
    const { active, snapshot: latest } = useFrame.getState()
    const { grid, reduced, debug, color: mode, quality } = usePrefs.getState()
    const { id, follow } = useSelection.getState()
    const { playing, speed, phase, metrics } = usePlayback.getState()
    const animate = !reduced && !media.matches
    const smooth = playing && animate
    const delta = Math.min(60, Math.max(0, now - last))
    last = now
    const high = quality === 'High'
    const ambient = smooth || (animate && high && phase === 'READY')
    sky ??= atmosphere(active)
    if (ambient) {
      animation += delta * 0.001
      if (smooth) invalidate()
      else idleFrame = window.setTimeout(invalidate, 25)
    }
    const {
      from,
      to: snapshot,
      t,
    } = smooth ? motion.sample(now, speed) : { from: latest, to: latest, t: 1 }
    if (indexed !== from) {
      if (indexed && smooth && high) effects.enqueue(bursts(previous, indexed, from, animation))
      indexed = from
      previous = new Map(from.organisms.map((o) => [o.id, o]))
    }
    const { w: mapW, h: mapH, portrait, toScreen, fromScreen } = layout
    const u = mapW / active.width,
      v = mapH / active.height
    const target = bound(useCamera.getState(), w, h)
    const selected = snapshot.organisms.find((o) => o.id === id)
    if (follow && selected) {
      const old = previous.get(id) ?? selected
      const offset = toScreen(
        mapW / 2 - (old.x + (selected.x - old.x) * t) * u,
        mapH / 2 - (old.y + (selected.y - old.y) * t) * v,
      )
      target.x = offset.x * target.zoom
      target.y = offset.y * target.zoom
      const current = useCamera.getState()
      if (current.x !== target.x || current.y !== target.y) useCamera.setState(target)
    }
    view =
      animate && !input.active()
        ? ease(view, target, 1 - Math.exp(-delta / (follow ? 44 : 69)))
        : target
    const { x, y, zoom: z } = view
    if (x !== target.x || y !== target.y || z !== target.zoom) invalidate()
    if (z < 1 || Math.abs(x) > (w * (z - 1)) / 2 || Math.abs(y) > (h * (z - 1)) / 2) {
      c.fillStyle = outside
      c.fillRect(0, 0, w, h)
      stars ??= starField(c)
      c.save()
      const dx = x * 0.18,
        dy = y * 0.18
      c.translate(dx, dy)
      c.fillStyle = stars
      c.fillRect(-dx, -dy, w, h)
      c.restore()
    }
    c.save()
    c.translate(w / 2 + x, h / 2 + y)
    if (portrait) c.rotate(Math.PI / 2)
    c.scale(z, z)
    c.translate(-mapW / 2, -mapH / 2)
    terrain.paint(c, active, mapW, mapH, high, animate, now)
    c.strokeStyle = '#67dec45c'
    c.lineWidth = 1 / z
    c.strokeRect(0, 0, mapW, mapH)
    c.save()
    c.beginPath()
    c.rect(0, 0, mapW, mapH)
    c.clip()
    const heat = metrics.population ? metrics.temperature : active.temperature
    temperature = ambient ? temperature + (heat - temperature) * (1 - Math.exp(-delta / 380)) : heat
    sky(c, u, v, animation, temperature, high)
    if (mode !== 'behavior' || debug) {
      c.fillStyle = '#020c214f'
      c.fillRect(0, 0, mapW, mapH)
    }
    c.restore()
    if (grid || debug) {
      c.fillStyle = '#c4ffed22'
      for (let i = 0; i < mapW; i += active.cellSize * u) c.fillRect(i, 0, 1 / z, mapH)
      for (let i = 0; i < mapH; i += active.cellSize * v) c.fillRect(0, i, mapW, 1 / z)
    }
    const foodRadius = Math.max(4, Math.min(7, Math.sqrt(u * v) * 14))
    const offset = fromScreen(x, y)
    const minX = mapW / 2 - (mapW / 2 + offset.x) / z,
      minY = mapH / 2 - (mapH / 2 + offset.y) / z
    for (const f of snapshot.food) {
      const px = f.x * u,
        py = f.y * v
      if (
        px < minX - 10 ||
        px > minX + mapW / z + 10 ||
        py < minY - 10 ||
        py > minY + mapH / z + 10
      )
        continue
      const radius = foodRadius * (high ? 1 + 0.095 * Math.sin(animation * 2.6 + f.x + f.y) : 1)
      c.drawImage(cells.food, px - radius, py - radius, radius * 2, radius * 2)
    }
    shown.clear()
    const scale = Math.max(0.32, Math.min(0.88, Math.sqrt(u * v) * 1.4))
    effects.paint(c, animation, u, v, scale, z)
    const drift = 1 - Math.exp(-delta / 48)
    let highlight: { x: number; y: number; r: number } | undefined
    for (const o of snapshot.organisms) {
      const from = previous.get(o.id) ?? o,
        px = (from.x + (o.x - from.x) * t) * u,
        py = (from.y + (o.y - from.y) * t) * v
      const screen = toScreen(px - mapW / 2, py - mapH / 2)
      const sx = screen.x * z + w / 2 + x,
        sy = screen.y * z + h / 2 + y
      if (sx < -100 || sy < -100 || sx > w + 100 || sy > h + 100) continue
      shown.set(o.id, { x: sx, y: sy, r: o.genome.size * scale * z })
      c.save()
      c.translate(px, py)
      const interpolated = turn(from.heading, o.heading, t)
      const angle =
        smooth && !debug
          ? turn(headings.get(o.id) ?? interpolated, interpolated, drift)
          : interpolated
      headings.set(o.id, angle)
      if (debug && o.id === id) {
        c.strokeStyle = '#83dfff'
        c.lineWidth = 1 / z
        c.beginPath()
        c.ellipse(0, 0, u * o.genome.vision, v * o.genome.vision, 0, 0, tau)
        c.stroke()
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(Math.cos(angle) * 60 * u, Math.sin(angle) * 60 * v)
        c.stroke()
        if (active.controller !== 'rules') {
          const world = landscape(active)
          c.fillStyle = '#d4fff1'
          c.font = 12 / z + 'px sans-serif'
          c.save()
          if (portrait) c.rotate(-Math.PI / 2)
          c.fillText(
            behavior[o.behavior] +
              ' · ' +
              Math.round((Math.hypot(o.velocity.x, o.velocity.y) / o.genome.speed) * 100) +
              '%',
            12 / z,
            -18 / z,
          )
          c.restore()
          c.strokeStyle = '#caff65'
          for (const f of snapshot.food)
            if (
              o.energy < o.maxEnergy * 0.96 &&
              Math.hypot(f.x - o.x, f.y - o.y) <= o.genome.vision &&
              world.clear(o, f)
            ) {
              c.beginPath()
              c.arc(f.x * u - px, f.y * v - py, 5 / z, 0, tau)
              c.stroke()
            }
        }
        if (o.target) {
          c.strokeStyle = '#fbbf24'
          c.setLineDash([3, 3])
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(o.target.x * u - px, o.target.y * v - py)
          c.stroke()
          c.setLineDash([])
        }
      }
      const radius = o.genome.size * scale
      c.rotate(Math.atan2(Math.sin(angle) * v, Math.cos(angle) * u))
      const color = tint(o, mode)
      const shape = o.genome.speed > 67 ? 2 : o.genome.speed > 54 ? 1 : 0
      const sprite = cells.sprite(color, shape, 2 * radius * z * d)
      if (!previous.has(o.id) && smooth) c.globalAlpha = t
      if (high && animate) {
        const pulse =
          0.052 * Math.sin(animation * (3.2 + o.genome.speed * 0.022) + o.genome.size * 7)
        c.scale(1 + pulse, 1 - pulse)
        if (smooth && (o.velocity.x || o.velocity.y))
          c.drawImage(cells.wake(color), -4.1 * radius, -radius, 4.4 * radius, 2 * radius)
      }
      flagellum(c, o, radius, animation, color)
      c.drawImage(sprite, -2 * radius, -2 * radius, 4 * radius, 4 * radius)
      if (high && z * radius > 13) {
        const count = 2 + (o.generation % 5)
        c.fillStyle = '#dcfff2c9'
        for (let i = 0; i < count; i++) {
          const a = (i * tau) / count + animation * 0.62
          c.beginPath()
          c.arc(Math.cos(a) * radius * 0.63, Math.sin(a) * radius * 0.44, 0.055 * radius, 0, tau)
          c.fill()
        }
      }
      if (id === o.id) highlight = { x: px, y: py, r: radius * 1.3 + 5 / z }
      c.restore()
    }
    if (headings.size > shown.size + 128)
      for (const key of headings.keys()) if (!shown.has(key)) headings.delete(key)
    if (highlight && selected) {
      const { x, y, r } = highlight
      const start = portrait ? -Math.PI : -Math.PI / 2
      c.lineWidth = 3.6 / z
      c.strokeStyle = '#051825dd'
      c.beginPath()
      c.arc(x, y, r, 0, tau)
      c.stroke()
      c.strokeStyle = selected.energy / selected.maxEnergy < 0.25 ? '#ff728e' : '#99ffd0'
      c.lineWidth = 2 / z
      c.beginPath()
      c.arc(x, y, r, start, tau * (selected.energy / selected.maxEnergy) + start)
      c.stroke()
      c.strokeStyle = '#e8fff6'
      c.lineWidth = 1.6 / z
      c.lineCap = 'round'
      c.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = (i * tau) / 4 + 0.29 + animation * 0.55
        c.moveTo(x + (r + 4 / z) * Math.cos(a), y + (r + 4 / z) * Math.sin(a))
        c.arc(x, y, r + 4 / z, a, a + 0.59)
      }
      c.stroke()
    }
    c.restore()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const input = gestures(canvas, (point) => {
    let best = '',
      d = Infinity
    for (const [id, p] of shown) {
      const dist = Math.hypot(point.x - p.x, point.y - p.y)
      if (dist < Math.max(12, p.r * 1.25) && dist < d) {
        d = dist
        best = id
      }
    }
    select(best)
  })
  const off = [
    usePrefs.subscribe((a, b) => (a.quality !== b.quality ? resize() : invalidate())),
    useCamera.subscribe(invalidate),
    useSelection.subscribe(invalidate),
    usePlayback.subscribe((a, b) => {
      if (a.metrics.temperature !== b.metrics.temperature) invalidate()
      if (a.playing !== b.playing || a.speed !== b.speed) {
        motion.reset()
        indexed = undefined
        effects.reset()
        motion.push(useFrame.getState().snapshot)
        invalidate()
      }
    }),
    useFrame.subscribe((a, b) => {
      if (a.active !== b.active) {
        motion.reset()
        animation = 0
        indexed = undefined
        headings.clear()
        sky = undefined
        temperature = a.active.temperature
        effects.reset()
      }
      motion.push(a.snapshot)
      invalidate()
    }),
  ]
  document.addEventListener('visibilitychange', invalidate)
  media.addEventListener('change', invalidate)
  return () => {
    terrain.release()
    observer.disconnect()
    cancelAnimationFrame(frame)
    clearTimeout(idleFrame)
    off.forEach((fn) => fn())
    media.removeEventListener('change', invalidate)
    document.removeEventListener('visibilitychange', invalidate)
    input.release()
  }
}
