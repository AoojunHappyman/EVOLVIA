import type { WorldConfig } from '@/engine/contracts'
import { paintHabitat } from './habitat'

self.onmessage = ({ data }: { data: { config: WorldConfig; width: number } }) => {
  const canvas = new OffscreenCanvas(data.width, (data.width * 2) / 3)
  const brush = canvas.getContext('2d', { alpha: false })!
  paintHabitat(brush, data.config)
  const image = canvas.transferToImageBitmap()
  self.postMessage(image, { transfer: [image] })
}
