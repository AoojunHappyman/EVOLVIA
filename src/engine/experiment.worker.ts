import { batch, type Batch } from './experiments'
self.onmessage = ({ data }: MessageEvent<Batch & { version: 1 }>) => {
  try {
    if (data?.version !== 1) throw Error('Invalid protocol version')
    batch(data, (v) => self.postMessage({ version: 1, ...v }))
  } catch {
    self.postMessage({ version: 1, id: data?.id, error: 'ตรวจสอบค่า Seed จำนวนรอบ และระยะเวลา' })
  }
}
