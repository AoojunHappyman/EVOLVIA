import { it, expect, vi } from 'vitest'
import { defaults } from '@/engine/config'
import { Engine } from '@/engine/engine'
import { landscape } from '@/engine/world'
import { bound, ease, pivot, viewport } from './camera'
import { bursts, Effects } from './effects'
import { paintHabitat, type Brush } from './habitat'

it('maps world axes to screen axes and back in both orientations', () => {
  const portrait = viewport(390, 585)
  expect(portrait).toMatchObject({ w: 585, h: 390, portrait: true })
  const wide = viewport(900, 600)
  expect(wide.toScreen(45, 20)).toEqual({ x: 45, y: 20 })
  expect(portrait.toScreen(45, 20)).toEqual({ x: -20, y: 45 })
  for (const frame of [wide, portrait]) {
    const screen = frame.toScreen(100, -50)
    expect(frame.fromScreen(screen.x, screen.y)).toEqual({ x: 100, y: -50 })
  }
})
it('anchors zoom under the pointer during easing and follows a moving pinch midpoint', () => {
  const start = { x: -10, y: 30, zoom: 1 }
  const point = { x: 70, y: 50 }
  const target = pivot(start, point, point, 2)
  const halfway = ease(start, target, 0.5)
  expect(halfway.x + 80 * halfway.zoom).toBe(70)
  expect(halfway.y + 20 * halfway.zoom).toBe(50)
  expect(pivot(start, point, { x: 60, y: 40 }, 2)).toEqual({ x: -100, y: 0, zoom: 2 })
})
it('keeps a portion of the world visible at all zoom levels', () => {
  const start = { x: 0, y: 0, zoom: 1 }
  expect(pivot(start, start, start, 10).zoom).toBe(4)
  expect(pivot(start, start, start, 0.01).zoom).toBe(0.5)
  expect(bound({ x: 999, y: -999, zoom: 0.5 }, 400, 600)).toEqual({ x: 100, y: -150, zoom: 0.5 })
})
it('emits separate meal, birth and loss effects even with no population change', () => {
  const e = new Engine({ ...defaults, population: 2 })
  const before = e.snapshot()
  const previous = new Map(before.organisms.map((o) => [o.id, o]))
  const now = e.snapshot()
  now.tick = 2
  now.organisms[0].meals++
  now.organisms[1] = { ...now.organisms[1], id: 'ORG-1003', birthTick: 1 }
  expect(bursts(previous, before, now, 1).map((b) => b.kind)).toEqual(['meal', 'birth', 'loss'])
  expect(bursts(previous, before, before, 1)).toEqual([])
  expect(e.snapshot()).toEqual(before)
})
it('limits bursts and expires them without advancing simulation time', () => {
  const e = new Engine({ ...defaults, population: 1, abundance: 0 })
  const before = e.snapshot()
  e.scatter(110)
  const fx = new Effects()
  const drops = bursts(new Map(before.organisms.map((o) => [o.id, o])), before, e.snapshot(), 0)
  expect(drops).toHaveLength(110)
  expect(drops.every((item) => item.kind === 'drop')).toBe(true)
  const arc = vi.fn(),
    noop = () => {}
  const c = {
    save: noop,
    restore: noop,
    beginPath: noop,
    stroke: noop,
    arc,
    moveTo: noop,
    lineTo: noop,
  } as unknown as CanvasRenderingContext2D
  fx.enqueue(drops)
  fx.paint(c, 0.2, 1, 1, 1, 1)
  expect(arc).toHaveBeenCalledTimes(96)
  fx.paint(c, 1, 1, 1, 1, 1)
  expect(arc).toHaveBeenCalledTimes(96)
  expect(e.tick).toBe(0)
})
it('seeds terrain consistently and places deep water at the simulation lake', () => {
  const width = 120,
    height = 80
  function render(seed: number) {
    const data = new Uint8ClampedArray(width * height * 4)
    const brush = {
      canvas: { width, height },
      createImageData: () => ({ data }),
      putImageData: () => {},
    } as unknown as Brush
    paintHabitat(brush, { ...defaults, seed }, false)
    return data
  }
  const a = render(defaults.seed)
  const b = render(defaults.seed)
  const other = render(defaults.seed + 1)
  expect(a.every((n, i) => n === b[i])).toBe(true)
  expect(a.some((n, i) => n !== other[i])).toBe(true)
  const { lake } = landscape(defaults)
  const k =
    4 *
    (Math.floor((lake.y / defaults.height) * height) * width +
      Math.floor((lake.x / defaults.width) * width))
  expect(a[k + 2]).toBeGreaterThan(a[k + 1] + 25)
  expect(a[k + 3]).toBe(255)
})
