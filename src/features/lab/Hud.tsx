import { useEffect, useState, useRef, useMemo } from 'react'
import {
  UsersRound,
  Leaf,
  Dna,
  Thermometer,
  Camera,
  Save,
  Map as MapIcon,
  ChevronDown,
} from 'lucide-react'
import { useCamera, useSelection, useFrame, usePlayback, useLibrary, saveWorld } from '@/state'
import { viewport } from './camera'
import { paintHabitat } from './habitat'

export function snapshot() {
  const canvas = document.querySelector<HTMLCanvasElement>('.world > canvas')
  canvas?.toBlob((blob) => {
    if (!blob) return
    const a = document.createElement('a')
    a.download = 'EVOLVIA-' + usePlayback.getState().tick + '.png'
    a.href = URL.createObjectURL(blob)
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  })
}
export function Actions() {
  const busy = useLibrary((s) => s.busy)
  return (
    <div className="group labActions">
      <button title="บันทึกภาพแผนที่ (P)" onClick={snapshot}>
        <Camera />
      </button>
      <button className="saveNow" title="บันทึกโลก (S)" disabled={busy} onClick={() => saveWorld()}>
        <Save />
        <span>บันทึกโลก</span>
      </button>
    </div>
  )
}
export function Notice() {
  const notice = useLibrary((s) => s.notice)
  const revision = useLibrary((s) => s.revision)
  const [message, set] = useState('')
  useEffect(() => {
    if (!notice) return
    const show = setTimeout(() => set(notice), 0)
    const hide = setTimeout(() => set(''), 3200)
    return () => {
      clearTimeout(show)
      clearTimeout(hide)
    }
  }, [notice, revision])
  return message ? (
    <div role="status" className="labToast">
      {message}
    </div>
  ) : null
}
export function Hud() {
  const metrics = usePlayback((s) => s.metrics)
  return (
    <div className="hud">
      <div>
        <UsersRound />
        <small>ประชากร</small>
        <strong>{metrics.population}</strong>
      </div>
      <div>
        <Leaf />
        <small>อาหาร</small>
        <strong>{metrics.food}</strong>
      </div>
      <div>
        <Dna />
        <small>รุ่นล่าสุด</small>
        <strong>{metrics.generation}</strong>
      </div>
      <div>
        <Thermometer />
        <small>อุณหภูมิ</small>
        <strong>{metrics.temperature}°C</strong>
      </div>
    </div>
  )
}
export function MiniMap() {
  const [open, toggle] = useState(true)
  const ref = useRef<HTMLDivElement>(null)
  const [size, set] = useState({ w: 1, h: 1 })
  const { x, y, zoom } = useCamera()
  const active = useFrame((s) => s.active)
  const [dots, update] = useState(() => useFrame.getState().snapshot.organisms)
  useEffect(() => {
    const parent = ref.current!.parentElement!
    const observer = new ResizeObserver(() =>
      set({ w: parent.clientWidth, h: parent.clientHeight }),
    )
    observer.observe(parent)
    if (!open) return () => observer.disconnect()
    let timer: number | undefined
    const off = useFrame.subscribe(() => {
      if (!timer)
        timer = window.setTimeout(() => {
          update(useFrame.getState().snapshot.organisms)
          timer = undefined
        }, 180)
    })
    timer = window.setTimeout(() => {
      update(useFrame.getState().snapshot.organisms)
      timer = undefined
    }, 0)
    return () => {
      off()
      clearTimeout(timer)
      observer.disconnect()
    }
  }, [open])
  const view = viewport(size.w, size.h)
  const offset = view.fromScreen(x, y)
  const terrain = useMemo(() => {
    const map = document.createElement('canvas')
    map.width = 234
    map.height = 141
    const ctx = map.getContext('2d')
    if (!ctx) return undefined
    paintHabitat(ctx, active, false)
    return map.toDataURL()
  }, [active])
  const w = 156,
    h = 94
  return (
    <div className="mini" ref={ref}>
      <button aria-expanded={open} title="แผนที่ย่อ" onClick={() => toggle(!open)}>
        <MapIcon size={14} />
        {open && (
          <>
            แผนที่ย่อ
            <ChevronDown />
          </>
        )}
      </button>
      {open && (
        <button
          className="chart"
          title="แตะเพื่อย้ายกล้อง"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            const z = Math.max(1.8, zoom)
            const u = e.detail ? (e.clientX - rect.left) / rect.width : 0.5
            const v = e.detail ? (e.clientY - rect.top) / rect.height : 0.5
            useSelection.setState({ follow: false })
            useCamera.setState({
              ...view.toScreen((0.5 - u) * view.w * z, (0.5 - v) * view.h * z),
              zoom: z,
            })
          }}
        >
          <svg viewBox="0 0 156 94">
            <image href={terrain} width={w} height={h} />
            {dots
              .filter((_, i) => i % Math.ceil(dots.length / 180) === 0)
              .map((o) => (
                <circle
                  key={o.id}
                  cx={(o.x * w) / active.width}
                  cy={(o.y * h) / active.height}
                  r="1.15"
                  fill="#6affe1"
                />
              ))}
            <rect
              x={w * (0.5 - (0.5 + offset.x / view.w) / zoom)}
              y={h * (0.5 - (0.5 + offset.y / view.h) / zoom)}
              width={w / zoom}
              height={h / zoom}
              fill="#b1f9ff0b"
              stroke="#c4ffff"
              strokeWidth="2"
            />
          </svg>
        </button>
      )}
    </div>
  )
}
