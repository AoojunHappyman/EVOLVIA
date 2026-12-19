import { landscape } from '@/engine/world'
import { behavior } from '../labels'
import { makeCells, tint, flagellum } from './cells'
import { habitat } from './habitat'
import { Motion, turn } from './motion'
import type { Organism, WorldSnapshot } from '@/engine/contracts'
import { select, useFrame, useSelection, useCamera, usePrefs, usePlayback, zoom } from '@/state'
const tau = 2 * Math.PI
export function mountCanvas(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  const motion = new Motion()
  let cells: ReturnType<typeof makeCells> | undefined
  let w = 0,
    h = 0,
    d = 1,
    frame = 0,
    last = 0,
    animation = 0,
    visualZoom = useCamera.getState().zoom
  let layer: HTMLCanvasElement | undefined
  let terrainKey = ''
  let indexed: WorldSnapshot | undefined
  motion.push(useFrame.getState().snapshot)
  let anchor: { x: number; y: number; target: number } | undefined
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
    d = usePrefs.getState().quality === 'High' ? Math.min(devicePixelRatio, 2) : 1
    canvas.width = w * d
    canvas.height = h * d
    c.setTransform(d, 0, 0, d, 0, 0)

    invalidate()
  }
  function draw(now: number) {
    frame = 0
    if (!w || !h) return
    cells ??= makeCells()
    const { active, snapshot: latest } = useFrame.getState()
    const { grid, reduced, debug, color: mode } = usePrefs.getState()
    const { id, follow } = useSelection.getState()
    const { playing, speed } = usePlayback.getState()
    const animate = !reduced && !media.matches
    const smooth = playing && animate
    const key = [active.seed, active.width, active.height].join(':')
    if (!layer || terrainKey !== key) {
      layer = habitat(active)
      terrainKey = key
    }
    const delta = Math.min(60, Math.max(0, now - last))
    last = now
    if (smooth) {
      animation += delta * 0.001
      invalidate()
    }
    const {
      from,
      to: snapshot,
      t,
    } = smooth ? motion.sample(now, speed) : { from: latest, to: latest, t: 1 }
    if (indexed !== from) {
      indexed = from
      previous = new Map(from.organisms.map((o) => [o.id, o]))
    }
    const u = w / active.width,
      v = h / active.height
    const camera = useCamera.getState()
    if (animate && Math.abs(camera.zoom - visualZoom) > 0.001) {
      visualZoom += (camera.zoom - visualZoom) * (1 - Math.exp(-delta / 65))
      invalidate()
    } else visualZoom = camera.zoom
    const z = visualZoom
    let { x, y } = camera
    if (anchor && anchor.target === camera.zoom && z !== camera.zoom) {
      x = anchor.x + ((x - anchor.x) * z) / camera.zoom
      y = anchor.y + ((y - anchor.y) * z) / camera.zoom
    } else anchor = undefined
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
    const foodRadius = Math.max(5, Math.min(8, Math.sqrt(u * v) * 16))
    for (const f of snapshot.food)
      c.drawImage(
        cells.food,
        f.x * u - foodRadius,
        f.y * v - foodRadius,
        foodRadius * 2,
        foodRadius * 2,
      )
    shown.clear()
    const scale = Math.max(0.32, Math.min(0.88, Math.sqrt(u * v) * 1.4))
    let highlight: { x: number; y: number; r: number } | undefined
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
      const angle = turn(from.heading, o.heading, t)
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
          c.fillText(
            behavior[o.behavior] +
              ' · ' +
              Math.round((Math.hypot(o.velocity.x, o.velocity.y) / o.genome.speed) * 100) +
              '%',
            12 / z,
            -18 / z,
          )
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
      flagellum(c, o, radius, animation, color)
      c.drawImage(sprite, -2 * radius, -2 * radius, 4 * radius, 4 * radius)
      if (id === o.id) highlight = { x: px, y: py, r: radius * 1.3 + 5 / z }
      c.restore()
    }
    if (highlight) {
      const { x, y, r } = highlight
      c.strokeStyle = '#e8fff6'
      c.lineWidth = 1.6 / z
      c.lineCap = 'round'
      c.beginPath()
      for (let i = 0; i < 4; i++) {
        const a = (i * tau) / 4 + 0.29
        c.moveTo(x + r * Math.cos(a), y + r * Math.sin(a))
        c.arc(x, y, r, a, a + 0.99)
      }
      c.stroke()
    }
    c.restore()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  let drag: { x: number; y: number; dx: number; dy: number } | undefined
  canvas.onpointerdown = (e) => {
    anchor = undefined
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
    const before = useCamera.getState()
    zoom(e.deltaY < 0 ? 0.1 : -0.1)
    if (useSelection.getState().follow) return
    const target = useCamera.getState().zoom
    if (target === before.zoom) return
    const x = e.offsetX - w / 2,
      y = e.offsetY - h / 2
    anchor = { x, y, target }
    useCamera.setState({
      x: x + ((before.x - x) * target) / before.zoom,
      y: y + ((before.y - y) * target) / before.zoom,
    })
  }
  const off = [
    usePrefs.subscribe((a, b) => (a.quality !== b.quality ? resize() : invalidate())),
    useCamera.subscribe(invalidate),
    useSelection.subscribe(invalidate),
    usePlayback.subscribe((a, b) => {
      if (a.playing !== b.playing || a.speed !== b.speed) {
        motion.reset()
        motion.push(useFrame.getState().snapshot)
        invalidate()
      }
    }),
    useFrame.subscribe((a, b) => {
      if (a.active !== b.active) {
        motion.reset()
        animation = 0
      }
      motion.push(a.snapshot)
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
