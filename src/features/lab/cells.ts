import { registry, type Gene } from '@/engine/genetics'
export const ramp = [
  '#8886ff',
  '#609dff',
  '#39d9ff',
  '#37efc5',
  '#a1f56a',
  '#ffdd62',
  '#ff9951',
  '#ff547c',
]
import type { Organism } from '@/engine/contracts'

const tau = Math.PI * 2
export const palette = {
  explore: '#3ff7af',
  seek: '#3ddcff',
  rest: '#b79bff',
  active: '#ffc25e',
  low: '#ff728e',
}
export function tint(o: Organism, mode = 'behavior') {
  if (mode === 'founder') return ramp[Number(o.founder.slice(4)) % 8]
  if (mode === 'generation') return ramp[Math.min(7, o.generation)]
  const k = mode as Gene,
    g = registry[k]
  if (mode === 'energy' || Object.hasOwn(registry, k)) {
    const v = mode === 'energy' ? o.energy / o.maxEnergy : (o.genome[k] - g.min) / g.scale
    return ramp[Math.min(7, Math.floor(v * 8))]
  }
  if (o.energy < o.maxEnergy * 0.25) return palette.low
  switch (o.behavior) {
    case 'SEEKING_FOOD':
      return palette.seek
    case 'RESTING':
      return palette.rest
    case 'REPRODUCING':
    case 'EATING':
      return palette.active
    default:
      return palette.explore
  }
}
function texture(size: number, paint: (c: CanvasRenderingContext2D) => void) {
  const img = document.createElement('canvas')
  img.width = img.height = size
  const c = img.getContext('2d')!
  c.translate(size / 2, size / 2)
  c.scale(size / 4, size / 4)
  paint(c)
  return img
}
function dot(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient,
) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
function light(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  stops: [number, string][],
) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  for (const [offset, color] of stops) g.addColorStop(offset, color)
  return g
}
function body(color: string, shape: number) {
  return texture(192, (c) => {
    dot(
      c,
      0,
      0,
      1.98,
      light(c, 0, 0, 1.98, [
        [0, color + '68'],
        [0.48, color + '38'],
        [0.69, color + '12'],
        [1, color + '00'],
      ]),
    )
    c.scale(1.06, 0.94 - shape * 0.105)
    c.beginPath()
    for (let i = 0; i < 72; i++) {
      const a = (tau * i) / 72
      const r = 1 + 0.051 * Math.cos(3 * a + shape) + 0.024 * Math.sin(5 * a)
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    c.closePath()
    c.fillStyle = '#062028'
    c.fill()
    c.fillStyle = light(c, 0.08, -0.08, 1.18, [
      [0, color + '63'],
      [0.47, color + '24'],
      [0.69, color + '40'],
      [0.9, color + 'a5'],
      [1, color + 'd9'],
    ])
    c.fill()
    c.lineWidth = 0.091
    c.strokeStyle = color
    c.stroke()
    c.save()
    c.scale(0.86, 0.86)
    c.lineWidth = 0.026
    c.strokeStyle = color + 'ab'
    c.stroke()
    c.restore()
    // Front highlight and cytoplasmic granules.
    c.beginPath()
    c.arc(0.04, 0, 0.96, -1.18, -0.23)
    c.strokeStyle = '#edffffbb'
    c.lineWidth = 0.048
    c.stroke()
    for (let i = 0; i < 15; i++) {
      const a = i * 2.4 + shape,
        r = 0.52 + ((i * 7) % 11) * 0.026
      dot(
        c,
        r * Math.cos(a),
        r * Math.sin(a),
        0.026 + (i % 4) * 0.018,
        color + (i % 2 ? 'c3' : '85'),
      )
    }
    dot(
      c,
      0.16,
      0,
      0.65,
      light(c, 0.16, 0, 0.65, [
        [0, '#ffffff'],
        [0.3, color],
        [0.6, color + '55'],
        [1, color + '00'],
      ]),
    )
    dot(
      c,
      0.16,
      0,
      0.31,
      light(c, 0.22, -0.08, 0.42, [
        [0, '#ffffff'],
        [0.4, color],
        [1, color + 'aa'],
      ]),
    )
    dot(c, 0.23, -0.09, 0.086, '#efffff')
    dot(c, -0.44, 0.14, 0.115, color + 'bd')
  })
}
export function makeCells() {
  const sprites = new Map<string, HTMLCanvasElement[]>()
  const food = texture(40, (c) =>
    dot(
      c,
      0,
      0,
      2,
      light(c, 0, 0, 2, [
        [0, '#f3ffc4'],
        [0.16, '#c6ff7e'],
        [0.26, '#9df943'],
        [0.31, '#9cf95270'],
        [0.56, '#91fc4927'],
        [1, '#74eb2d00'],
      ]),
    ),
  )
  function sprite(color: string, shape: number, diameter: number) {
    const key = color + shape
    let levels = sprites.get(key)
    if (!levels) {
      const master = body(color, shape)
      levels = [48, 96].map((size) =>
        texture(size, (c) => {
          c.imageSmoothingQuality = 'high'
          c.drawImage(master, -2, -2, 4, 4)
        }),
      )
      levels.push(master)
      sprites.set(key, levels)
    }
    return levels[diameter < 32 ? 0 : diameter < 65 ? 1 : 2]
  }
  return { sprite, food }
}
export function flagellum(
  c: CanvasRenderingContext2D,
  o: Organism,
  s: number,
  time: number,
  color: string,
) {
  const a = time * 5 + o.genome.size * 7
  const bend = Math.sin(a) * s * 0.47
  c.lineWidth = s * 0.075
  c.strokeStyle = color + 'bc'
  c.beginPath()
  c.moveTo(-0.86 * s, 0)
  c.bezierCurveTo(-1.64 * s, bend, -1.93 * s, -bend * 1.7, -2.87 * s, Math.cos(a) * s * 0.42)
  if (o.genome.speed > 65) {
    c.moveTo(-0.87 * s, 0.14 * s)
    c.bezierCurveTo(-1.65 * s, bend + 0.46 * s, -1.9 * s, 0.42 * s - bend, -2.42 * s, 0.54 * s)
  }
  c.stroke()
}
