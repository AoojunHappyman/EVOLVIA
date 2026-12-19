import type { WorldConfig } from '@/engine/contracts'
import { paintHabitat } from './habitat'

type Texture = HTMLCanvasElement | ImageBitmap

function preview(config: WorldConfig, width: number, detail: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = (width * 2) / 3
  paintHabitat(canvas.getContext('2d', { alpha: false })!, config, detail)
  return canvas
}

// One lab is mounted at a time. Keep its last completed texture for return visits.
let recent: { key: string; image: Texture } | undefined
export function backdrop(invalidate: () => void) {
  let current = '',
    worker: Worker | undefined
  let base: Texture,
    full: Texture | undefined,
    fadeStart = 0
  function release() {
    worker?.terminate()
    worker = undefined
  }
  function prepare(config: WorldConfig, width: number, key: string) {
    release()
    current = key
    full = undefined
    if (recent?.key === key) {
      base = recent.image
      return
    }
    base = preview(config, 360, false)
    function ready(image: Texture) {
      if (current !== key) return
      release()
      recent = { key, image }
      full = image
      fadeStart = performance.now()
      invalidate()
    }
    const fallback = () => ready(preview(config, 1200, true))
    try {
      if (typeof OffscreenCanvas === 'undefined') return fallback()
      const pending = new Worker(new URL('./habitat.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker = pending
      pending.onmessage = ({ data }: MessageEvent<ImageBitmap>) => {
        if (worker === pending) ready(data)
      }
      pending.onerror = () => {
        if (worker === pending) fallback()
      }
      pending.postMessage({ config, width })
    } catch {
      fallback()
    }
  }
  function paint(
    c: CanvasRenderingContext2D,
    config: WorldConfig,
    w: number,
    h: number,
    high: boolean,
    animate: boolean,
    now: number,
  ) {
    const width = high ? 2400 : 1440
    const key = [config.seed, config.width, config.height, width].join(':')
    if (key !== current) prepare(config, width, key)
    if (full && (!animate || now - fadeStart >= 320)) {
      base = full
      full = undefined
    }
    c.drawImage(base, 0, 0, w, h)
    if (full) {
      c.globalAlpha = Math.max(0, (now - fadeStart) / 320)
      c.drawImage(full, 0, 0, w, h)
      c.globalAlpha = 1
      invalidate()
    }
  }
  return { paint, release }
}
