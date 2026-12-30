import type { WorldConfig } from '@/engine/contracts'
import { landscape, random } from '@/engine/world'

const tau = Math.PI * 2

function texture(size: number, paint: (c: CanvasRenderingContext2D) => void) {
  const layer = document.createElement('canvas')
  layer.width = layer.height = size
  const c = layer.getContext('2d')!
  c.translate(size / 2, size / 2)
  c.scale(size / 2, size / 2)
  paint(c)
  return layer
}

function flare(color: string) {
  return texture(96, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.09, color)
    g.addColorStop(0.22, color + '72')
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.fillStyle = '#ffffffb0'
    for (let i = 0; i < 4; i++) {
      c.rotate(tau / 4)
      c.beginPath()
      c.moveTo(-0.036, 0)
      c.lineTo(0, -0.84)
      c.lineTo(0.036, 0)
      c.fill()
    }
  })
}

// Distant pinpoints move more slowly than the lab plane when the camera pans.
export function starField(c: CanvasRenderingContext2D) {
  const r = random(1341)
  const img = texture(768, (brush) => {
    const star = flare('#9cdfff')
    for (let i = 0; i < 1300; i++) {
      const x = r() * 2 - 1,
        y = r() * 2 - 1
      if (i < 32) {
        const size = 0.01 + r() * 0.04
        brush.globalAlpha = 0.1 + r() * 0.45
        brush.drawImage(star, x - size / 2, y - size / 2, size, size)
      } else {
        brush.globalAlpha = 0.06 + r() ** 2 * 0.44
        brush.fillStyle = '#bbdfff'
        const s = 0.001 + r() * 0.0027
        brush.fillRect(x, y, s, s)
      }
    }
  })
  return c.createPattern(img, 'repeat')!
}

// Two transparent, counter-rotating layers of reflected light, baked once.
// Bent arcs fade at both ends, so there is no seam across the lake.
function currents(seed: number) {
  const r = random(seed)
  return texture(640, (c) => {
    for (let i = 0; i < 130; i++) {
      const distance = 0.12 + Math.sqrt(r()) * 0.8
      const a = r() * tau
      const length = 0.22 + r() * 1.55
      const thickness = 0.002 + r() ** 3 * 0.02
      c.beginPath()
      for (let k = 0; k <= 96; k++) {
        const t = (k <= 48 ? k : 96 - k) / 48
        const angle = a + length * t
        const radius =
          distance +
          0.043 * Math.sin(6 * angle + 0.8 * distance) +
          0.012 * Math.cos(13 * angle) +
          0.006 * Math.sin(23 * angle) +
          (k > 48 ? thickness * Math.sin(Math.PI * t) : 0) -
          0.07 * t
        c.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
      }
      c.fillStyle = i % 4 ? '#61edff64' : '#beb8ff94'
      c.fill()
    }
  })
}

export function atmosphere(config: WorldConfig) {
  const { lake, at } = landscape(config)
  const r = random(config.seed ^ 0xd022)
  const glints = [flare('#98f6ff'), flare('#ffc082'), flare('#bcbaff')]
  const lights = Array.from({ length: 170 }, (_, i) => {
    const angle = r() * tau,
      d = lake.radius * Math.sqrt(r()) * 0.98
    const x = i < 55 ? lake.x + Math.sin(angle) * d : r() * config.width
    const y = i < 55 ? lake.y + Math.cos(angle) * d : r() * config.height
    const land = at(x, y)
    return {
      x,
      y,
      phase: r() * tau,
      pace: 0.65 + r() * 1.25,
      size: 4 + r() ** 2 * 18,
      water: land === 'water',
      img: glints[land === 'desert' ? 1 : land === 'forest' ? 2 : 0],
    }
  })
  const water = currents(config.seed)
  // Static textures for broad shafts of light and a moving shore, separate from simulation RNG.
  const light = texture(512, (c) => {
    for (let i = 0; i < 24; i++) {
      const x = r() * 2.6 - 1.6,
        width = 0.015 + 0.26 * r()
      const beam = c.createLinearGradient(0, -1, 0, 0.88)
      beam.addColorStop(0, i % 3 ? '#54ffea18' : '#96c5ff29')
      beam.addColorStop(1, '#3477ff00')
      c.fillStyle = beam
      c.beginPath()
      c.moveTo(x, -1)
      c.lineTo(x + width, -1)
      c.lineTo(x + width * 1.9 + 0.55, 1)
      c.lineTo(x + 0.45, 1)
      c.fill()
    }
  })
  const shore = texture(512, (c) => {
    for (let i = 0; i < 420; i++) {
      const a = r() * tau,
        dist = 0.77 + 0.2 * Math.sqrt(r())
      const size = 0.004 + 0.024 * r() ** 3
      c.globalAlpha = 0.14 + 0.7 * r()
      c.drawImage(
        glints[i % 3 === 0 ? 2 : 0],
        Math.cos(a) * dist - size,
        Math.sin(a) * dist - size,
        size * 2,
        size * 2,
      )
    }
  })
  return (
    c: CanvasRenderingContext2D,
    u: number,
    v: number,
    time: number,
    heat: number,
    high: boolean,
  ) => {
    c.save()
    c.scale(u, v)
    if (high) {
      c.globalAlpha = 0.65
      c.drawImage(
        light,
        config.width * (-0.1 + 0.065 * Math.sin(time * 0.16)),
        0,
        config.width * 1.2,
        config.height,
      )
      c.globalAlpha = 1
    }
    if (heat !== 24) {
      c.fillStyle = heat > 24 ? '#ff521e' : '#377dff'
      c.globalAlpha = Math.min(0.15, Math.abs(heat - 24) * 0.0038)
      c.fillRect(0, 0, config.width, config.height)
    }
    c.save()
    c.translate(lake.x, lake.y)
    c.scale(lake.radius, lake.radius)
    c.rotate(time * 0.092)
    c.globalAlpha = 0.45
    c.drawImage(water, -1, -1, 2, 2)
    if (high) {
      c.drawImage(shore, -1, -1, 2, 2)
      for (let i = 0; i < 3; i++) {
        const wave = (time * 0.115 + i / 3) % 1
        c.globalAlpha = Math.sin(wave * Math.PI) * 0.34
        c.strokeStyle = '#78faff'
        c.lineWidth = 0.008
        c.beginPath()
        c.arc(0, 0, 0.55 + 0.44 * wave, i * 2 + time * 0.07, i * 2 + 1.28 + time * 0.07)
        c.stroke()
      }
      c.rotate(-time * 0.15 + 2)
      c.globalAlpha = 0.28 + 0.1 * Math.sin(time)
      c.drawImage(water, -0.95, -0.95, 1.9, 1.9)
    }
    c.restore()
    for (let i = 0; i < (high ? lights.length : 30); i++) {
      const { x, y, phase, pace, img, size, water } = lights[i],
        a = phase + time * pace
      const k = (0.5 + 0.5 * Math.sin(a)) ** 5
      if (k < 0.045) continue
      const radius = size * (0.45 + 0.7 * k)
      c.globalAlpha = k * (water ? 0.98 : 0.66)
      const px = x + Math.sin(a * 0.65) * (water ? 6 : 23)
      const py = y + Math.cos(a * 0.52) * (water ? 4 : 32)
      c.drawImage(img, px - radius, py - radius, 2 * radius, 2 * radius)
    }
    c.restore()
  }
}
