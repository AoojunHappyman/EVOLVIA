import { random } from '@/engine/demo'
import type { WorldSnapshot, Organism } from '@/engine/contracts'
import { select, useSelection, useCamera, usePrefs, usePlayback, zoom } from '@/state'
const tau = 2 * Math.PI
type C = CanvasRenderingContext2D
function dot(c: C, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
function terrain(w: number, h: number, world: WorldSnapshot) {
  const layer = document.createElement('canvas')
  layer.width = w
  layer.height = h
  const c = layer.getContext('2d')!,
    r = random(999)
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
      pixels.data[k] = 3 + grain + 6 * a
      pixels.data[k + 1] = 20 + grain + 47 * a + line
      pixels.data[k + 2] = 24 + grain + 31 * a + line * 0.8
      pixels.data[k + 3] = 255
    }
  c.putImageData(pixels, 0, 0)
  for (let i = 0; i < (w * h) / 180; i++) dot(c, r() * w, r() * h, r() * 1.25, '#94efbb28')
  for (const f of world.food) {
    const x = (f.x * w) / 100,
      y = (f.y * h) / 100,
      s = 0.7 + f.energy * 1.7
    c.shadowColor = '#76ff58'
    c.shadowBlur = 5
    dot(c, x, y, s, f.energy > 0.68 ? '#b0fc69' : '#69d95799')
    c.shadowBlur = 0
  }
  return layer
}
function specimen(c: C, o: Organism, t: number, chosen: boolean, scale: number) {
  const color = ['#42ffa3', '#41dfff', '#ffb444', '#ff7396'][o.kind]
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
  c.rotate(o.age + t * 0.06)
  c.scale(s, s * (o.kind === 1 ? 0.59 : o.kind === 2 ? 0.76 : 0.94))
  c.lineWidth = 0.054
  c.strokeStyle = color + 'ae'
  for (let j = 0; j < (o.kind === 1 ? 3 : 1); j++) {
    const b = Math.sin(t * 1.4 + o.age + j) * 0.6
    c.beginPath()
    c.moveTo(0.85, 0)
    c.bezierCurveTo(1.5, b + j * 0.3, 1.65, -1 + b + j * 0.4, 2.5, b + j * 0.42 - 0.45)
    c.stroke()
  }
  c.beginPath()
  for (let i = 0; i <= 80; i++) {
    const a = (i * tau) / 80,
      r = 1 + 0.07 * Math.sin(3 * a + t) + 0.045 * Math.cos(5 * a + o.age)
    c.lineTo(r * Math.cos(a), r * Math.sin(a))
  }
  c.closePath()
  c.shadowColor = color
  c.shadowBlur = 14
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
    const a = i * 2.4 + o.age,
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
  let previousTick = 0
  let w = 0,
    h = 0,
    layer: HTMLCanvasElement,
    frame = 0,
    last = 0,
    time = 0,
    dirty = true
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    const d = usePrefs.getState().quality === 'High' ? Math.min(devicePixelRatio, 2) : 1
    canvas.width = w * d
    canvas.height = h * d
    c.setTransform(d, 0, 0, d, 0, 0)
    layer = terrain(Math.min(w, 1400), Math.min(h, 1200), usePlayback.getState().snapshot)
    invalidate()
  }
  function invalidate() {
    dirty = true
    if (!frame) frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (!w || !h) return
    const { playing, tick, speed, snapshot } = usePlayback.getState()
    const { grid, reduced } = usePrefs.getState()
    const moving = playing && !reduced && !media.matches
    if (moving) frame = requestAnimationFrame(draw)
    if (!dirty && now - last < 33) return
    if (moving) time += (Math.min(60, now - last) * speed) / 1000
    else if (tick !== previousTick) time = tick
    previousTick = tick
    last = now
    dirty = false
    const { x, y, zoom: z } = useCamera.getState()
    c.fillStyle = '#071719'
    c.fillRect(0, 0, w, h)
    c.save()
    c.translate(w / 2 + x, h / 2 + y)
    c.scale(z, z)
    c.translate(-w / 2, -h / 2)
    c.drawImage(layer, 0, 0, w, h)
    if (grid) {
      c.fillStyle = '#c4ffed22'
      for (let i = 0; i < w; i += 40) c.fillRect(i, 0, 1, h)
      for (let i = 0; i < h; i += 40) c.fillRect(0, i, w, 1)
    }
    for (const o of snapshot.organisms) {
      c.save()
      c.translate((o.x * w) / 100, (o.y * h) / 100)
      specimen(
        c,
        o,
        reduced || media.matches ? 0 : time,
        o.id === useSelection.getState().id,
        Math.min(1.22, w / 600, h / 560),
      )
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
    if (drag)
      useCamera.setState({ x: drag.dx + e.clientX - drag.x, y: drag.dy + e.clientY - drag.y })
  }
  canvas.onpointercancel = () => (drag = undefined)
  canvas.onpointerup = (e) => {
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) {
      const { x, y, zoom: z } = useCamera.getState()
      const u = (e.offsetX - w / 2 - x) / z + w / 2,
        v = (e.offsetY - h / 2 - y) / z + h / 2
      select(
        usePlayback
          .getState()
          .snapshot.organisms.find(
            (o) =>
              Math.hypot((o.x * w) / 100 - u, (o.y * h) / 100 - v) <
              Math.max(13 / z, o.genome.size * 1.3),
          )?.id ?? '',
      )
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
    usePlayback.subscribe((a, b) => (a.snapshot !== b.snapshot ? resize() : invalidate())),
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
