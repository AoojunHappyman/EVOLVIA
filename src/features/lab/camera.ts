import type { Point } from '@/engine/contracts'
import { useCamera, useSelection } from '@/state'

type View = Point & { zoom: number }

// In portrait the long world axis runs down the screen. All gestures and
// picking stay in CSS pixels, while the simulation keeps its original axes.
export function viewport(width: number, height: number) {
  const portrait = width <= 800 && height > width * 1.16
  const w = portrait ? height : width,
    h = portrait ? width : height
  return {
    w,
    h,
    portrait,
    toScreen: (x: number, y: number) => (portrait ? { x: -y, y: x } : { x, y }),
    fromScreen: (x: number, y: number) => (portrait ? { x: y, y: -x } : { x, y }),
  }
}

// The world point under the old midpoint moves to the new one, including
// translation during a pinch. Points are relative to the viewport centre.
export function pivot(view: View, source: Point, target: Point, factor: number): View {
  const zoom = Math.min(4, Math.max(0.5, view.zoom * factor))
  return {
    zoom,
    x: target.x + ((view.x - source.x) * zoom) / view.zoom,
    y: target.y + ((view.y - source.y) * zoom) / view.zoom,
  }
}
export function bound(view: View, w: number, h: number) {
  const dx = (w * view.zoom) / 2,
    dy = (h * view.zoom) / 2
  return {
    zoom: view.zoom,
    x: Math.max(-dx, Math.min(dx, view.x)),
    y: Math.max(-dy, Math.min(dy, view.y)),
  }
}
export function ease(view: View, target: View, alpha: number) {
  function step(a: number, b: number, eps: number) {
    return Math.abs(b - a) < eps ? b : a + (b - a) * alpha
  }
  return {
    zoom: step(view.zoom, target.zoom, 0.0001),
    x: step(view.x, target.x, 0.05),
    y: step(view.y, target.y, 0.05),
  }
}

export function gestures(canvas: HTMLCanvasElement, pick: (point: Point) => void) {
  const fingers = new Map<number, Point>()
  function measure() {
    const [a, b] = fingers.values()
    if (!b) return { point: a, span: 1 }
    return {
      point: { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 },
      span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
    }
  }
  const local = (e: MouseEvent) => ({
    x: e.offsetX - canvas.clientWidth / 2,
    y: e.offsetY - canvas.clientHeight / 2,
  })
  const update = (v: View) => useCamera.setState(bound(v, canvas.clientWidth, canvas.clientHeight))
  let tap: Point | undefined
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || fingers.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, local(e))
    tap = fingers.size === 1 ? local(e) : undefined
  }
  canvas.onpointermove = (e) => {
    if (!fingers.has(e.pointerId)) return
    const p = local(e)
    if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) < 5) return
    tap = undefined
    const before = measure()
    fingers.set(e.pointerId, p)
    const after = measure()
    if (useSelection.getState().follow) useSelection.setState({ follow: false })
    update(pivot(useCamera.getState(), before.point, after.point, after.span / before.span))
  }
  canvas.onpointerup = (e) => {
    if (!fingers.delete(e.pointerId)) return
    const p = local(e)
    if (tap && Math.hypot(p.x - tap.x, p.y - tap.y) < 5) pick({ x: e.offsetX, y: e.offsetY })
    tap = undefined
  }
  canvas.onlostpointercapture = canvas.onpointercancel = (e) => {
    if (fingers.delete(e.pointerId)) tap = undefined
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    const amount = e.deltaY * (e.deltaMode === 0 ? 1 : 32)
    const factor = Math.exp(-Math.min(0.28, Math.max(-0.28, amount * (e.ctrlKey ? 0.008 : 0.0015))))
    const p = useSelection.getState().follow ? { x: 0, y: 0 } : local(e)
    update(pivot(useCamera.getState(), p, p, factor))
  }
  return {
    active: () => fingers.size > 0,
    release() {
      canvas.onpointerdown =
        canvas.onpointermove =
        canvas.onpointerup =
        canvas.onlostpointercapture =
        canvas.onpointercancel =
        canvas.onwheel =
          null
    },
  }
}
