import { batch, type Batch } from './experiments'
self.onmessage = ({ data }: MessageEvent<Batch>) => {
  try {
    batch(data, (v) => self.postMessage(v))
  } catch {
    self.postMessage({ id: data?.id, error: 'ตรวจสอบค่า Seed จำนวนรอบ และระยะเวลา' })
  }
}
