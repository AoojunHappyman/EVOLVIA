import type { Point } from './contracts'
export function distance2(a: Point, b: Point) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
}
export class SpatialGrid<T extends Point> {
  private buckets = new Map<number, Set<T>>()
  private keys = new Map<T, number>()
  private size: number
  constructor(size: number) {
    this.size = size
  }
  put(item: T) {
    const key = Math.floor(item.x / this.size) + 65536 * Math.floor(item.y / this.size)
    if (this.keys.get(item) === key) return
    this.remove(item)
    let bucket = this.buckets.get(key)
    if (!bucket) {
      bucket = new Set()
      this.buckets.set(key, bucket)
    }
    bucket.add(item)
    this.keys.set(item, key)
  }
  remove(item: T) {
    const key = this.keys.get(item)
    if (key === undefined) return
    const bucket = this.buckets.get(key)!
    bucket.delete(item)
    if (!bucket.size) this.buckets.delete(key)
    this.keys.delete(item)
  }
  near(point: Point, r: number) {
    const result: T[] = []
    for (
      let y = Math.floor((point.y - r) / this.size);
      y <= Math.floor((point.y + r) / this.size);
      y++
    )
      for (
        let x = Math.floor((point.x - r) / this.size);
        x <= Math.floor((point.x + r) / this.size);
        x++
      ) {
        const bucket = this.buckets.get(x + y * 65536)
        if (bucket)
          for (const item of bucket) if (distance2(point, item) <= r * r) result.push(item)
      }
    return result
  }
}
