import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { hz, speeds, type WorldSnapshot } from '@/engine/contracts'
import { useLibrary } from '@/state'
import { worlds } from '@/storage/worlds'
import type { Saved } from '@/storage/contracts'
import { paintHabitat } from './lab/habitat'
import { tint } from './lab/cells'

function renderer(canvas: HTMLCanvasElement, item: Saved) {
  const c = canvas.getContext('2d')!,
    bg = document.createElement('canvas')
  bg.width = canvas.width
  bg.height = canvas.height
  const config = item.point.initial
  paintHabitat(bg.getContext('2d')!, config, false)
  const sx = canvas.width / config.width,
    sy = canvas.height / config.height
  return (frame: WorldSnapshot) => {
    c.drawImage(bg, 0, 0)
    c.fillStyle = '#ccff82'
    for (const f of frame.food) c.fillRect(f.x * sx - 1, f.y * sy - 1, 2, 2)
    for (const o of frame.organisms) {
      const x = o.x * sx,
        y = o.y * sy
      c.fillStyle = tint(o)
      c.beginPath()
      c.arc(x, y, 5, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = o.id === item.favorite ? 'gold' : '#edfaff'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + 7 * Math.cos(o.heading), y + 7 * Math.sin(o.heading))
      c.stroke()
    }
  }
}

export default function ReplayPanel({ item, close }: { item: Saved; close: () => void }) {
  const point = item.point,
    end = point.tick
  const canvas = useRef<HTMLCanvasElement>(null),
    worker = useRef<Worker | null>(null)
  const [frame, set] = useState({ tick: 0, count: 0, temp: 0 }),
    [playing, play] = useState(false),
    [speed, rate] = useState(1)
  const [busy, wait] = useState(true),
    [error, fail] = useState(false),
    [notice, say] = useState('')
  const { tick } = frame
  const [preview, scrub] = useState<number | null>(null)
  const dragging = useRef(false)
  useEffect(() => {
    const w = new Worker(new URL('../engine/replay.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    const draw = renderer(canvas.current!, item)
    function abort() {
      play(false)
      fail(true)
      wait(false)
      w.terminate()
    }
    w.onerror = abort
    w.onmessage = async ({ data }) => {
      if (data.error) return abort()
      if (data.point) {
        const now = new Date().toISOString()
        try {
          await worlds.put({
            ...item,
            id: crypto.randomUUID(),
            name: item.name.slice(0, 53) + ' · รอบ ' + data.point.tick,
            updated: now,
            point: data.point,
            phase: data.point.tick === end ? item.phase : 'PAUSED',
            ended: data.point.tick === end ? item.ended : null,
          })
          useLibrary.setState((s) => ({ revision: s.revision + 1 }))
          say('เก็บจุดบันทึกแล้ว เปิดเล่นต่อได้ในโลกของฉัน')
        } catch {
          say('บันทึกไม่ได้ ตรวจสอบพื้นที่จัดเก็บ')
        }
      } else {
        const snapshot: WorldSnapshot = data.snapshot
        draw(snapshot)
        set({ tick: snapshot.tick, count: snapshot.organisms.length, temp: data.temperature })
        if (snapshot.tick === end) play(false)
      }
      wait(false)
    }
    w.postMessage({ type: 'seek', point, tick: 0 })
    return () => {
      w.terminate()
      worker.current = null
    }
  }, [item, point, end])
  function seek(target: number, save = false) {
    wait(true)
    say('')
    worker.current?.postMessage({ type: 'seek', tick: target, save })
  }
  useEffect(() => {
    if (!playing || busy || error) return
    const timer = setTimeout(
      () => seek(Math.min(end, tick + Math.max(1, speed))),
      1000 / (hz * Math.min(1, speed)),
    )
    return () => clearTimeout(timer)
  }, [playing, busy, error, tick, end, speed])
  return (
    <div id="replay">
      <div className="group">
        <strong>
          {item.name} · Seed {point.initial.seed}
        </strong>
        <button onClick={close}>ปิดรีเพลย์</button>
      </div>
      <canvas ref={canvas} width={960} height={640} aria-label="ภาพจำลองย้อนหลัง" />
      {error ? (
        <p role="alert">ตรวจสอบรีเพลย์ไม่ผ่าน โปรดตรวจสอบไฟล์หรือรุ่นของตัวจำลอง</p>
      ) : (
        <>
          <p>
            รอบ {tick} / {end} · {(tick / hz).toFixed(2)} วินาที · ประชากร {frame.count} ·{' '}
            {frame.temp} °C {tick === end && !busy ? ' · ตรวจสอบผลปลายทางตรงกัน' : ''}
          </p>
          {preview !== null && <small>ไปยังรอบ {preview}</small>}
          <input
            type="range"
            aria-label="รอบรีเพลย์"
            min={0}
            max={end}
            value={preview ?? tick}
            disabled={playing || busy}
            onPointerDown={(e) => {
              dragging.current = true
              e.currentTarget.setPointerCapture(e.pointerId)
            }}
            onPointerUp={(e) => {
              dragging.current = false
              scrub(null)
              seek(+e.currentTarget.value)
            }}
            onPointerCancel={() => {
              dragging.current = false
              scrub(null)
            }}
            onChange={(e) => (dragging.current ? scrub(+e.target.value) : seek(+e.target.value))}
          />
          <div className="group">
            <button
              className="primary"
              disabled={!end || (!playing && busy)}
              onClick={() => {
                if (tick === end) seek(0)
                play(!playing)
              }}
            >
              {playing ? 'หยุดชั่วคราว' : tick === end ? 'เล่นซ้ำ' : 'เล่นรีเพลย์'}
            </button>
            <select aria-label="ความเร็วรีเพลย์" value={speed} onChange={(e) => rate(+e.target.value)}>
              {speeds.map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <button disabled={playing || busy || !tick} onClick={() => seek(0)}>
              เริ่มต้น
            </button>
            <button disabled={playing || busy || !tick} onClick={() => seek(tick - 1)}>
              −1 รอบ
            </button>
            <button disabled={playing || busy || tick === end} onClick={() => seek(tick + 1)}>
              +1 รอบ
            </button>
            <button disabled={playing || busy || tick === end} onClick={() => seek(end)}>
              ไปท้ายสุด
            </button>
            <button disabled={playing || busy} onClick={() => seek(tick, true)}>
              บันทึกรอบนี้
            </button>
          </div>
          {point.edits.length > 0 && (
            <select
              aria-label="ข้ามไปเหตุการณ์"
              disabled={playing || busy}
              value=""
              onChange={(e) => seek(+e.target.value)}
            >
              <option value="" disabled>
                ข้ามไปเหตุการณ์ ({point.edits.length})
              </option>
              {point.edits.slice(-1000).map((edit, i) => (
                <option key={i} value={edit.tick}>
                  รอบ {edit.tick} ·{' '}
                  {edit.type === 'ASSIST'
                    ? edit.power === 'food'
                      ? 'เติมอาหาร'
                      : 'ลดอุณหภูมิ'
                    : 'ตั้งค่า ' +
                      edit.config.temperature +
                      ' °C · อาหาร ' +
                      edit.config.regeneration +
                      '/วิ'}
                </option>
              ))}
            </select>
          )}
          <p role="status">
            {busy && !playing ? 'กำลังจำลอง…' : notice} <Link to="/worlds">โลกของฉัน</Link>
          </p>
        </>
      )}
    </div>
  )
}
