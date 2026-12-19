import type { WorldConfig } from '@/engine/contracts'
import { random, type landscape } from '@/engine/world'
import type { Brush } from './habitat'

const tau = Math.PI * 2
type Biome = ReturnType<typeof landscape>
type Colors = [string, string, string]
const leaves: Colors[] = [
  ['#031f22', '#0a5345', '#36b28b'],
  ['#071b2b', '#0b535e', '#4fc6cd'],
  ['#091d29', '#134332', '#7bc26c'],
  ['#08152c', '#27326a', '#9987e9'],
]
const gems: Colors[] = [
  ['#431739', '#d75336', '#ffcf70'],
  ['#25194a', '#863e90', '#f093d3'],
  ['#0c2341', '#066791', '#98f3f8'],
]

// Painted once in world coordinates. Foliage, stones and mineral fans are scenery,
// deliberately darker than the playable organisms and food.
export function garden(c: Brush, config: WorldConfig, land: Biome) {
  const r = random(config.seed ^ 0x3d66ba),
    { width: w, height: h } = config
  function dot(x: number, y: number, size: number, color: string) {
    c.beginPath()
    c.arc(x, y, size, 0, tau)
    c.fillStyle = color
    c.fill()
  }
  function glow(x: number, y: number, size: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, size)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    c.fillStyle = g
    c.fillRect(x - size, y - size, 2 * size, 2 * size)
  }
  function stone(x: number, y: number, s: number, warm: boolean) {
    c.save()
    c.translate(x, y)
    c.rotate(r() - 0.5)
    c.scale(s, s * (0.53 + r() * 0.45))
    dot(0.17, 0.29, 1.15, '#02081777')
    c.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8,
        l = 0.72 + r() * 0.38
      c.lineTo(Math.cos(a) * l, Math.sin(a) * l)
    }
    c.closePath()
    const g = c.createLinearGradient(-0.4, -1, 0.05, 1)
    g.addColorStop(0, warm ? '#b16a50' : '#49768a')
    g.addColorStop(0.2, warm ? '#773e3f' : '#204556')
    g.addColorStop(0.67, warm ? '#411f33' : '#102338')
    g.addColorStop(0.72, warm ? '#29162a' : '#081626')
    c.fillStyle = g
    c.fill()
    c.restore()
  }
  function rosette(x: number, y: number, size: number, colors: Colors, n: number) {
    c.save()
    c.translate(x, y)
    c.scale(size, size)
    glow(0.06, 0.12, 1.4, '#000911e8')
    c.rotate(r() * tau)
    for (let i = 0; i < n; i++) {
      c.rotate(2.4 + r() * 0.25)
      const l = (1 - (i / n) * 0.5) * (0.72 + r() * 0.48)
      const width = l * (0.11 + r() * 0.22)
      const bend = l * (r() - 0.5) * 0.6
      const g = c.createLinearGradient(0, 0, bend, -l)
      g.addColorStop(0, colors[0])
      g.addColorStop(0.68, colors[1])
      g.addColorStop(1, colors[2])
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(-width * 0.6, -l * 0.16, bend - width, -l * 0.66, bend, -l)
      c.bezierCurveTo(bend + width, -l * 0.69, width * 0.55, -l * 0.12, 0, 0)
      c.fillStyle = g
      c.fill()
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(bend * 0.28, -l * 0.69, bend, -l)
      c.bezierCurveTo(bend + width, -l * 0.69, width * 0.55, -l * 0.12, 0, 0)
      c.fillStyle = '#030b224d'
      c.fill()
      c.beginPath()
      c.moveTo(0, -l * 0.1)
      c.quadraticCurveTo(bend * 0.28, -l * 0.69, bend, -l * 0.99)
      c.strokeStyle = colors[2] + '69'
      c.lineWidth = 0.012
      c.stroke()
    }
    c.restore()
  }
  function crystal(x: number, y: number, size: number, colors: Colors) {
    c.save()
    c.translate(x, y)
    c.scale(size, size)
    c.rotate(r() * tau)
    glow(0, 0, 1.6, colors[1] + 'aa')
    for (let i = 0; i < 8; i++) {
      c.rotate(2.4)
      c.save()
      const l = 0.4 + r() * 0.7
      c.scale(l * (0.62 + r() * 0.8), l)
      c.beginPath()
      c.moveTo(-0.14, 0.05)
      c.lineTo(-0.23, -0.68)
      c.lineTo(0, -1)
      c.lineTo(0.24, -0.69)
      c.lineTo(0.12, 0)
      c.closePath()
      const g = c.createLinearGradient(0, 0, 0, -1)
      g.addColorStop(0, colors[0])
      g.addColorStop(0.7, colors[1])
      g.addColorStop(1, colors[2])
      c.fillStyle = g
      c.fill()
      c.beginPath()
      c.moveTo(0.04, -0.51)
      c.lineTo(0.24, -0.69)
      c.lineTo(0.12, 0)
      c.lineTo(-0.04, 0)
      c.fillStyle = '#160d376e'
      c.fill()
      c.beginPath()
      c.moveTo(0, -1)
      c.lineTo(-0.23, -0.68)
      c.lineTo(0.04, -0.51)
      c.fillStyle = colors[2] + 'b0'
      c.fill()
      c.lineWidth = 0.017
      c.strokeStyle = colors[2] + 'a8'
      c.stroke()
      c.restore()
    }
    c.restore()
  }
  function fern(x: number, y: number, l: number) {
    c.save()
    c.translate(x, y)
    c.rotate(r() * tau)
    c.scale(l, l)
    const bend = r() - 0.5
    c.lineWidth = 0.014
    c.strokeStyle = '#36888c'
    c.beginPath()
    c.moveTo(0, 0)
    c.quadraticCurveTo(0, -0.5, bend, -1)
    c.stroke()
    for (let i = 1; i < 16; i++) {
      const t = i / 16
      const side = i % 2 ? 1 : -1
      const dx = side * 0.19 * Math.sin(t * 2.96)
      c.save()
      c.translate(bend * t * t, -t)
      c.rotate(2 * bend * t)
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(dx * 0.65, 0.01, dx, -0.13)
      c.quadraticCurveTo(dx * 0.31, -0.11, 0, 0)
      c.fillStyle = side === 1 ? '#187b73' : '#226056'
      c.fill()
      c.restore()
    }
    c.restore()
  }
  function cluster(x: number, y: number, s: number, kind: 'forest' | 'grass' | 'desert' | 'shore') {
    const warm = kind === 'desert'
    const shore = kind === 'shore'
    glow(x, y, s * 1.8, '#020c1ec9')
    for (let k = 0; k < 16; k++) {
      const a = r() * tau,
        d = r() * s * 1.4
      stone(x + Math.cos(a) * d, y + Math.sin(a) * d, s * (0.03 + r() ** 3 * 0.33), warm)
    }
    if (warm) {
      const colors = gems[r() < 0.75 ? 0 : 1]
      crystal(x, y, s * 0.95, colors)
      crystal(x - s * 0.8, y + s * 0.25, s * 0.42, colors)
      return
    }
    if (kind === 'forest') for (let k = 0; k < 4; k++) fern(x, y, s * (1 + r() * 0.85))
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4,
        d = ((i + 1) / 7) * s
      const color = leaves[shore ? 1 : r() < 0.22 ? 3 : Math.floor(r() * 3)]
      rosette(
        x + Math.cos(a) * d,
        y + Math.sin(a) * d,
        s * (0.22 + r() * 0.5),
        color,
        7 + Math.floor(r() * 6),
      )
    }
    if (shore && r() < 0.5) crystal(x, y, s * 0.8, gems[2])
    else rosette(x, y, s * 0.8, leaves[shore ? 3 : Math.floor(r() * 2)], 13)
    if (r() < 0.64) {
      const pink = r() < 0.43
      glow(x, y, s, pink ? '#ed57dc50' : '#36d8ff54')
      const colors: Colors = pink
        ? ['#652769', '#b148a0', '#ffbadb']
        : ['#15335e', '#3696c5', '#9afcff']
      for (let i = 0; i < 4; i++) {
        const a = i * 2.4,
          d = i * s * 0.22
        rosette(x + d * Math.cos(a), y + d * Math.sin(a), s * (0.14 + r() * 0.18), colors, 7)
      }
    }
  }

  // Small structures collect in patches, leaving clear channels between them.
  for (let i = 0; i < 420; i++) {
    const x = r() * w,
      y = r() * h,
      kind = land.at(x, y)
    if (kind === 'water') continue
    const warm = kind === 'desert'
    c.globalAlpha = 0.24 + r() * 0.34
    for (let j = 0; j < 15; j++) {
      const px = x + (r() - 0.5) * 130,
        py = y + (r() - 0.5) * 85
      if (r() < 0.38) stone(px, py, 2 + r() * 11, warm)
      else if (!warm) rosette(px, py, 3 + r() * 14, leaves[Math.floor(r() * 4)], 5)
    }
  }
  for (let i = 0; i < 420; i++) {
    const x = r() * w,
      y = r() * h,
      kind = land.at(x, y)
    if (kind === 'water' || (kind === 'grass' && r() < 0.85)) continue
    const forest = kind === 'forest'
    c.globalAlpha = kind === 'grass' ? 0.4 : 0.6 + r() * 0.34
    cluster(x, y, forest ? 24 + r() ** 2 * 77 : 14 + r() ** 2 * 54, kind)
  }
  const { lake } = land
  for (let i = 0; i < 135; i++) {
    const a = r() * tau,
      d = lake.radius + 10 + r() * 48
    c.globalAlpha = 0.45 + r() * 0.52
    stone(lake.x + d * Math.cos(a), lake.y + d * Math.sin(a), 3 + r() ** 2 * 25, false)
  }
  for (let i = 0; i < 14; i++) {
    const a = ((i + r()) * tau) / 14,
      d = lake.radius + 27 + r() * 40
    c.globalAlpha = 0.88
    cluster(lake.x + d * Math.cos(a), lake.y + d * Math.sin(a), 21 + r() * 47, 'shore')
  }
  c.globalAlpha = 1
  for (let i = 0; i < 10500; i++) {
    const x = r() * w,
      y = r() * h
    const bright = r()
    if (bright > 0.991) glow(x, y, 10 + r() * 22, '#98d9ff30')
    dot(x, y, 0.42 + bright ** 5 * 1.85, bright > 0.991 ? '#c4efffa3' : '#b8eaff31')
  }
}
