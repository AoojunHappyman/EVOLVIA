import type { WorldConfig } from '@/engine/contracts'
import { landscape, random } from '@/engine/world'

function blend(a: number, b: number, t: number) {
  return a + (b - a) * t * t * (3 - 2 * t)
}
function field(values: Float32Array, x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = i + 256 * j
  return blend(
    blend(values[k], values[k + 1], x - i),
    blend(values[k + 256], values[k + 257], x - i),
    y - j,
  )
}
const unit = (n: number) => Math.max(0, Math.min(1, n))

// The texture lives in world coordinates and survives camera and layout changes.
export function habitat(config: WorldConfig) {
  const layer = document.createElement('canvas')
  const w = (layer.width = 1440),
    h = (layer.height = 960)
  const c = layer.getContext('2d')!
  const land = landscape(config),
    { lake } = land
  const rand = random(config.seed ^ 0x99ae2)
  const noise = Float32Array.from({ length: 65536 }, rand)
  const region = new Float32Array(65536)
  for (let y = 0; y <= 160; y++)
    for (let x = 0; x <= 240; x++) {
      const type = land.at(
        Math.min(0.9999, x / 240) * config.width,
        Math.min(0.9999, y / 160) * config.height,
      )
      region[y * 256 + x] = type === 'forest' ? 1 : type === 'desert' ? -1 : 0
    }
  // Soften biome edges in the texture only. The lake boundary stays exact.
  for (const stride of [1, 256]) {
    const source = region.slice()
    for (let y = 0; y <= 160; y++)
      for (let x = 0; x <= 240; x++) {
        const i = y * 256 + x
        if (!x || !y || x === 240 || y === 160) continue
        let sum = 0
        for (let j = -5; j <= 5; j++) {
          const index =
            stride === 1
              ? y * 256 + Math.max(0, Math.min(240, x + j))
              : Math.max(0, Math.min(160, y + j)) * 256 + x
          sum += source[index]
        }
        region[i] = sum / 11
      }
  }
  const pixels = c.createImageData(w, h),
    buf = pixels.data
  for (let y = 0; y < h; y++) {
    const v = y / h,
      dy = (v * config.height - lake.y) / lake.radius
    for (let x = 0; x < w; x++) {
      const u = x / w,
        dx = (u * config.width - lake.x) / lake.radius
      const shore = Math.sqrt(dx * dx + dy * dy) - 1
      const a = field(noise, u * 9, v * 6),
        b = field(noise, u * 22 + a, v * 15 + a),
        fine = field(noise, u * 75, v * 50)
      const n = a * 0.52 + b * 0.28 + fine * 0.14 + field(noise, u * 222, v * 148) * 0.06
      const type = field(
        region,
        Math.min(239, Math.max(1, u * 240 + (b - 0.5) * 5 + fine)),
        v * 159 + 0.5,
      )
      const forest = Math.max(0, type),
        desert = Math.max(0, -type)
      const detail = rand() * 4 + Math.max(0, 1 - Math.abs(((n * 15) % 1) - 0.5) * 16) * 7
      const intensity = n * n
      let red = 4 + detail + intensity * 5 + desert * (30 + intensity * 39)
      let green = 18 + detail + intensity * 47 + forest * (12 + intensity * 34) + desert * 6
      let blue = 24 + detail + intensity * 43 - forest * 6 - desert * (12 + intensity * 30)
      if (shore < 0.4) {
        const water = unit(0.5 - shore * 22)
        const depth = unit(1 + shore + (n - 0.5) * 0.35)
        const rim = Math.exp(-Math.abs(shore) * (9 + fine * 7))
        const ripple = water * Math.max(0, 1 - Math.abs(((depth * 8) % 1) - 0.5) * 14) * 14
        red += (4 + detail - red) * water + rim * 7
        green +=
          (16 + detail + depth * depth * 33 + ripple - green) * water + rim * (24 + 45 * intensity)
        blue += (36 + detail + depth * depth * 52 + ripple - blue) * water + rim * 45
      }
      const k = (y * w + x) * 4
      buf[k] = red
      buf[k + 1] = green
      buf[k + 2] = blue
      buf[k + 3] = 255
    }
  }
  c.putImageData(pixels, 0, 0)
  for (let i = 0; i < 12000; i++) {
    const x = rand() * w,
      y = rand() * h
    c.fillStyle = i % 3 ? '#b9ffe623' : '#75d5ed14'
    c.beginPath()
    c.arc(x, y, rand() * 1.22, 0, Math.PI * 2)
    c.fill()
  }
  return layer
}
