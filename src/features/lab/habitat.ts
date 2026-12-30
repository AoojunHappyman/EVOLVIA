import type { WorldConfig } from '@/engine/contracts'
import { landscape, random } from '@/engine/world'
import { garden } from './garden'

export type Brush = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
const clamp = (v: number) => Math.min(1, Math.max(0, v))
function smooth(v: number) {
  const t = clamp(v)
  return t * t * (3 - 2 * t)
}

// A periodic field sampled at several scales. Only the art uses this random stream.
function field(seed: number) {
  const data = Float32Array.from({ length: 65536 }, random(seed))
  return (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y)
    const u = smooth(x - i),
      v = smooth(y - j)
    const a = (j & 255) << 8,
      b = ((j + 1) & 255) << 8
    const l = i & 255,
      r = (i + 1) & 255
    return (
      (data[a + l] * (1 - u) + data[a + r] * u) * (1 - v) +
      (data[b + l] * (1 - u) + data[b + r] * u) * v
    )
  }
}

// Blur a small land mask, not the underlying collision or movement model.
function regions(config: WorldConfig) {
  const { at } = landscape(config)
  const map = new Float32Array(256 * 171)
  for (let j = 0; j <= 170; j++) {
    for (let i = 0; i < 256; i++) {
      const land = at((i / 256) * config.width, (j / 171) * config.height)
      map[j * 256 + i] = land === 'forest' ? 1 : land === 'desert' ? -1 : 0
    }
  }
  for (const stride of [1, 256, 1, 256]) {
    const src = map.slice()
    for (let j = 0; j <= 170; j++)
      for (let i = 0; i < 256; i++) {
        let s = 0
        for (let k = -3; k <= 3; k++) {
          const x = stride === 1 ? Math.min(255, Math.max(0, i + k)) : i
          const y = stride === 1 ? j : Math.min(170, Math.max(0, j + k))
          s += src[y * 256 + x]
        }
        map[j * 256 + i] = s / 7
      }
  }
  return (u: number, v: number) => {
    const x = clamp(u) * 254,
      y = clamp(v) * 169
    const i = Math.floor(x),
      j = Math.floor(y),
      k = j * 256 + i
    return (
      (map[k] * (1 - x + i) + map[k + 1] * (x - i)) * (1 - y + j) +
      (map[k + 256] * (1 - x + i) + map[k + 257] * (x - i)) * (y - j)
    )
  }
}

export function paintHabitat(c: Brush, config: WorldConfig, detail = true) {
  const { width: w, height: h } = c.canvas
  const land = landscape(config)
  const { lake } = land
  const region = regions(config)
  const rand = random(config.seed ^ 0x99ae2)
  const noise = field(config.seed ^ 0x735a)
  const pixels = c.createImageData(w, h),
    buf = pixels.data
  const above = new Float32Array(w)
  for (let j = 0; j < h; j++) {
    const v = (j + 0.5) / h,
      y = v * 6
    const dy = (v * config.height - lake.y) / lake.radius
    let left = 0
    for (let i = 0; i < w; i++) {
      const u = (i + 0.5) / w,
        x = u * 9
      const dx = (u * config.width - lake.x) / lake.radius
      const distance = Math.sqrt(dx * dx + dy * dy)
      // Two independent warps bend the strata around one another.
      const wx = noise(x, y) - 0.5,
        wy = noise(x + 51, y + 27) - 0.5
      const a = x + 0.69 * wy + 0.21 * wx,
        b = y + 0.63 * wx - 0.24 * wy
      const pool = noise(a * 1.8, b * 1.8)
      const curl = noise(b * 4.5 + pool, a * 4.5 + pool)
      const vein = noise(a * 9 + curl, b * 9 + pool)
      const grit = noise(x * 31 + vein, y * 31 + curl)
      const relief = pool * 0.48 + curl * 0.28 + vein * 0.16 + grit * 0.08
      const level = relief + 0.24 * wx + 0.15 * wy
      const biome = region(u + (relief - 0.5) * 0.066, v + wy * 0.02)
      const forest = Math.max(0, biome),
        desert = Math.max(0, -biome)
      const dune = noise(a * 3.3 + relief, b * 9 + 2 * wx + 0.7 * pool)
      const height = relief + 0.27 * desert * dune
      // Grazing light from the upper left picks out the raised edges.
      const slope = i && j ? ((height * 2 - left - above[i]) * w) / 2400 : 0
      above[i] = left = height
      const ridge = 1 - Math.abs(2 * ((height * 10) % 1) - 1)
      const lit = clamp(0.5 + 4 * slope)
      const grain = (rand() - 0.5) * 6
      const striae = Math.max(0, 1 - ridge * 6) * lit * 12
      const light = level * level * (0.36 + 1.4 * lit)
      const glint = grain + striae + lit * 7
      const purple = smooth((wy + 0.4) * 1.36) * (0.24 + light)
      let r = 3 + glint + light * 6 + purple * 19
      let g = 12 + glint + light * 80 - purple * 14
      let blue = 24 + glint + light * 96 + purple * 15
      if (forest) {
        r += forest * (3 + light * 11 - purple * 16 - r * 0.26)
        g += forest * (14 + light * 31 + vein * 9)
        blue -= forest * (3 + light * 27 + purple * 11)
      } else if (desert) {
        const sand = clamp(dune * 1.55 - 0.24) * (0.33 + level * 0.8)
        const sun = clamp(sand + 1.6 * slope) * (0.45 + lit)
        r += desert * (40 + sun * 119 + light * 42 - r + glint)
        g += desert * (13 + sun * 60 + light * 21 - g + glint)
        blue += desert * (33 + sun * 9 + light * 6 - blue + glint)
      }
      if (distance < 1.62) {
        // A broken, shallow shelf around a precise, impassable waterline.
        const d = distance - 1
        const edge = clamp(1 - Math.abs(d) * 4.8)
        const rim = edge * edge * (0.44 + relief)
        if (d < 0) {
          const swirl = noise(
            (dx + dy * 0.6 * distance) * 4 + wx,
            (dy - dx * 0.6 * distance) * 4 + wy,
          )
          const depth = clamp(distance + 0.29 * (relief - 0.5) + 0.11 * (swirl - 0.5))
          const bands = depth * 8 + swirl * 0.42
          const foam = Math.max(0, 1 - Math.abs(bands - Math.floor(bands) - 0.5) * 13)
          const caustic = foam * depth * (0.22 + curl) + Math.max(0, swirl - 0.55) * 0.86
          r = 5 + grain + depth * 9 + caustic * 24 + purple * 15
          g = 14 + grain + depth * depth * 109 + caustic * 74
          blue = 58 + grain + depth * 142 + caustic * 68 + purple * 19
          r += 46 * (1-depth) * swirl
        }
        const line = clamp(1 - Math.abs(d) * 53) * (0.4 + 0.85 * vein)
        const glow = clamp(1 - Math.abs(d) * 1.85)
        r += rim * 6 + line * 60
        g += rim * 92 + line * 132 + glow * glow * 24
        blue += rim * 65 + line * 85 + glow * glow * 41
      }
      const vignette = 1 - 0.34 * ((u - 0.5) ** 2 + (v - 0.5) ** 2)
      const k = (j * w + i) * 4
      buf[k] = r * vignette
      buf[k + 1] = g * vignette
      buf[k + 2] = blue * vignette
      buf[k + 3] = 255
    }
  }
  c.putImageData(pixels, 0, 0)
  if (detail) {
    c.save()
    c.scale(w / config.width, h / config.height)
    garden(c, config, land)
    c.restore()
  }
}
