import { random, landscape } from '@/engine/world'
import type { WorldConfig, Organism } from '@/engine/contracts'
import { select, useFrame, useSelection, useCamera, usePrefs, usePlayback, zoom } from '@/state'
const tau = 2 * Math.PI
type C = CanvasRenderingContext2D
function dot(c: C, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
function terrain(w: number, h: number, config: WorldConfig) {
  const layer = document.createElement('canvas')
  layer.width = w
  layer.height = h
  const c = layer.getContext('2d')!,
    r = random(config.seed),
    land = landscape(config)
  const pixels = c.createImageData(w, h)
  const noise = Array.from({ length: 65536 }, r)
  function mix(a: number, b: number, t: number) {
    return a + (b - a) * t * t * (3 - 2 * t)
  }
  function sample(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y),
      idx = i + j * 256
    return mix(
      mix(noise[idx], noise[idx + 1], x - i),
      mix(noise[idx + 256], noise[idx + 257], x - i),
      y - j,
    )
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x / w) * 4,
        v = (y / h) * 4
      let n = 0
      for (let f = 1; f <= 32; f *= 2) n += sample(u * f, v * f) / f
      const a = Math.max(0, n - 0.72),
        grain = r() * 5
      const line = n > 1.03 && (n * 13) % 1 < 0.065 ? 10 : 0
      const k = (y * w + x) * 4
      const type = land.at((x / w) * config.width, (y / h) * config.height)
      pixels.data[k] = (type === 'desert' ? 39 : 3) + grain + 6 * a
      pixels.data[k + 1] =
        (type === 'forest' ? 33 : type === 'desert' ? 29 : 20) + grain + 37 * a + line
      pixels.data[k + 2] =
        (type === 'water' ? 56 : type === 'desert' ? 11 : 22) + grain + 25 * a + line * 0.8
      pixels.data[k + 3] = 255
    }
  c.putImageData(pixels, 0, 0)
  for (let i = 0; i < (w * h) / 180; i++) dot(c, r() * w, r() * h, r() * 1.25, '#94efbb28')

  return layer
}
function specimen(c: C, o: Organism, t: number, chosen: boolean, scale: number) {
  const color =
    o.energy < 0.25 * o.maxEnergy
      ? '#ff7396'
      : o.behavior === 'SEEKING_FOOD'
        ? '#41dfff'
        : o.behavior === 'RESTING'
          ? '#bc9bff'
          : o.behavior === 'REPRODUCING' || o.behavior === 'EATING'
            ? '#ffb444'
            : '#42ffa3'
  const fast = o.genome.speed > 62
  const s = o.genome.size * scale
  if (chosen) {
    c.strokeStyle = '#fff'
    c.lineWidth = 1.5
    c.setLineDash([5, 4])
    c.beginPath()
    c.arc(0, 0, s * 1.7 + 5, 0, tau)
    c.stroke()
    c.setLineDash([])
  }
  c.rotate(o.heading + Math.PI)
  c.scale(s, s * (fast ? 0.65 : 0.9))
  c.lineWidth = 0.054
  c.strokeStyle = color + 'ae'
  for (let j = 0; j < (fast ? 3 : 1); j++) {
    const b = Math.sin(t * 1.4 + o.genome.size + j) * 0.6
    c.beginPath()
    c.moveTo(0.85, 0)
    c.bezierCurveTo(1.5, b + j * 0.3, 1.65, -1 + b + j * 0.4, 2.5, b + j * 0.42 - 0.45)
    c.stroke()
  }
  c.beginPath()
  for (let i = 0; i <= 40; i++) {
    const a = (i * tau) / 40,
      r = 1 + 0.07 * Math.sin(3 * a + t) + 0.045 * Math.cos(5 * a + o.genome.size)
    c.lineTo(r * Math.cos(a), r * Math.sin(a))
  }
  c.closePath()
  c.shadowColor = color
  c.shadowBlur = 7
  const g = c.createRadialGradient(0, 0, 0.08, 0, 0, 1.1)
  g.addColorStop(0, color + '55')
  g.addColorStop(0.65, color + '22')
  g.addColorStop(1, color + 'ad')
  c.fillStyle = g
  c.fill()
  c.strokeStyle = color
  c.lineWidth = 0.074
  c.stroke()
  c.shadowBlur = 0
  c.scale(0.84, 0.84)
  c.lineWidth = 0.035
  c.stroke()
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4 + o.genome.size,
      r = 0.44 + i * 0.028
    dot(c, r * Math.cos(a), r * Math.sin(a), 0.025 + (i % 4) * 0.018, color + 'c8')
  }
  c.shadowBlur = 7
  dot(c, -0.13, 0.04, 0.37, color + '90')
  dot(c, -0.14, 0, 0.245, color)
  dot(c, -0.21, -0.07, 0.095, '#ffffffbd')
}

export function mountCanvas(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  let w = 0,
    h = 0,
    layer: HTMLCanvasElement,
    frame = 0,
    received = 0,
    interval = 50,
    last = 0
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  let previous = new Map<string, Organism>()
  const shown = new Map<string, { x: number; y: number; r: number }>()
  function invalidate() {
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    const d = usePrefs.getState().quality === 'High' ? Math.min(devicePixelRatio, 2) : 1
    canvas.width = w * d
    canvas.height = h * d
    c.setTransform(d, 0, 0, d, 0, 0)
    layer = terrain(Math.min(w, 1400), Math.min(h, 1200), useFrame.getState().active)
    invalidate()
  }
  function draw(now: number) {
    frame = 0
    if (!w || !h) return
    const { active, snapshot } = useFrame.getState(),
      { grid, reduced, debug } = usePrefs.getState(),
      { id, follow } = useSelection.getState()
    const smooth = usePlayback.getState().playing && !reduced && !media.matches
    const t = smooth ? Math.max(0, Math.min(1, (now - received) / interval)) : 1
    if (t < 1) invalidate()
    if (t < 1 && now - last < 16) return
    last = now
    const u = w / active.width,
      v = h / active.height
    const { zoom: z } = useCamera.getState()
    let { x, y } = useCamera.getState()
    const selected = snapshot.organisms.find((o) => o.id === id)
    if (follow && selected) {
      const old = previous.get(id) ?? selected
      x = (w / 2 - (old.x + (selected.x - old.x) * t) * u) * z
      y = (h / 2 - (old.y + (selected.y - old.y) * t) * v) * z
      if (useCamera.getState().x !== x || useCamera.getState().y !== y) useCamera.setState({ x, y })
    }
    c.fillStyle = '#071719'
    c.fillRect(0, 0, w, h)
    c.save()
    c.translate(w / 2 + x, h / 2 + y)
    c.scale(z, z)
    c.translate(-w / 2, -h / 2)
    c.drawImage(layer, 0, 0, w, h)
    if (grid || debug) {
      c.fillStyle = '#c4ffed22'
      for (let i = 0; i < w; i += active.cellSize * u) c.fillRect(i, 0, 1 / z, h)
      for (let i = 0; i < h; i += active.cellSize * v) c.fillRect(0, i, w, 1 / z)
    }
    c.shadowColor = '#76ff58'
    c.shadowBlur = snapshot.food.length > 600 ? 0 : 4
    for (const f of snapshot.food) dot(c, f.x * u, f.y * v, 1.9, '#b0fc69')
    c.shadowBlur = 0
    shown.clear()
    const scale = Math.max(0.29, Math.min(0.82, Math.sqrt(u * v) * 1.5))
    for (const o of snapshot.organisms) {
      const from = previous.get(o.id) ?? o,
        px = (from.x + (o.x - from.x) * t) * u,
        py = (from.y + (o.y - from.y) * t) * v
      const sx = (px - w / 2) * z + w / 2 + x,
        sy = (py - h / 2) * z + h / 2 + y
      shown.set(o.id, { x: sx, y: sy, r: o.genome.size * scale * z })
      if (sx < -100 || sy < -100 || sx > w + 100 || sy > h + 100) continue
      c.save()
      c.translate(px, py)
      if (debug && o.id === id) {
        c.strokeStyle = '#83dfff'
        c.lineWidth = 1 / z
        c.beginPath()
        c.ellipse(0, 0, u * o.genome.vision, v * o.genome.vision, 0, 0, tau)
        c.stroke()
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(Math.cos(o.heading) * 60 * u, Math.sin(o.heading) * 60 * v)
        c.stroke()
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
      if (snapshot.organisms.length > 280 && id !== o.id && z < 2) {
        dot(
          c,
          0,
          0,
          o.genome.size * scale * 0.7,
          o.energy < 0.25 * o.maxEnergy
            ? '#ff7396'
            : o.behavior === 'SEEKING_FOOD'
              ? '#41dfff'
              : '#42ffa3',
        )
        c.rotate(o.heading)
        c.fillStyle = '#d6fff0'
        c.fillRect(0, 0, o.genome.size * scale, 1)
      } else specimen(c, o, smooth ? now / 1000 : 0, o.id === id, scale)
      c.restore()
    }
    c.restore()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  let drag: { x: number; y: number; dx: number; dy: number } | undefined
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, dx: useCamera.getState().x, dy: useCamera.getState().y }
  }
  canvas.onpointermove = (e) => {
    if (
      drag &&
      useSelection.getState().follow &&
      Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4
    )
      useSelection.setState({ follow: false })
    if (drag)
      useCamera.setState({ x: drag.dx + e.clientX - drag.x, y: drag.dy + e.clientY - drag.y })
  }
  canvas.onpointercancel = () => (drag = undefined)
  canvas.onpointerup = (e) => {
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
      let best = '',
        d = Infinity
      for (const [id, p] of shown) {
        const dist = Math.hypot(e.offsetX - p.x, e.offsetY - p.y)
        if (dist < Math.max(12, p.r * 1.25) && dist < d) {
          d = dist
          best = id
        }
      }
      select(best)
    }
    drag = undefined
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(e.deltaY < 0 ? 0.1 : -0.1)
  }
  const off = [
    usePrefs.subscribe((a, b) => (a.quality !== b.quality ? resize() : invalidate())),
    useCamera.subscribe(invalidate),
    useSelection.subscribe(invalidate),
    usePlayback.subscribe((a, b) => {
      if (a.playing !== b.playing) invalidate()
    }),
    useFrame.subscribe((a, b) => {
      if (a.active !== b.active) {
        previous.clear()
        resize()
        return
      }
      previous = new Map(b.snapshot.organisms.map((o) => [o.id, o]))
      const now = performance.now()
      interval = Math.max(16, Math.min(80, now - received))
      received = now
      invalidate()
    }),
  ]
  media.addEventListener('change', invalidate)
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
    off.forEach((fn) => fn())
    media.removeEventListener('change', invalidate)
    canvas.onpointerdown =
      canvas.onpointerup =
      canvas.onpointermove =
      canvas.onpointercancel =
      canvas.onwheel =
        null
  }
}
