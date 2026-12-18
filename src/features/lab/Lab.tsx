import { useEffect, useRef, useState } from 'react'
import {
  SlidersHorizontal,
  PanelLeftClose,
  PanelRightClose,
  PanelLeftOpen,
  PanelRightOpen,
  Play,
  Pause,
  StepForward,
  RotateCcw,
  Minus,
  Plus,
  Maximize,
  Minimize,
  Scan,
  Grid2X2,
  Layers,
  Info,
} from 'lucide-react'
import { Controls } from '@/components/Controls'
import { Inspector } from '@/components/Inspector'
import {
  useWorld,
  usePrefs,
  useSelection,
  usePlayback,
  command,
  useCamera,
  zoom,
  home,
  select,
} from '@/state'
import { speeds } from '@/engine/contracts'
import { mountCanvas } from './render'
function World() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => mountCanvas(ref.current!), [])
  return (
    <canvas
      ref={ref}
      aria-label="โลกตัวอย่าง ลากเพื่อเลื่อนมุมมอง หมุนล้อเมาส์เพื่อซูม คลิกเพื่อดูรายละเอียด หากใช้แป้นพิมพ์ ให้เลือกสิ่งมีชีวิตจากหน้าสำรวจสิ่งมีชีวิต"
    />
  )
}
function Toolbar({ full, toggle }: { full: boolean; toggle: () => void }) {
  const { playing, speed, tick } = usePlayback(),
    z = useCamera((s) => s.zoom)
  return (
    <footer>
      <code>
        รอบที่ <b>{String(tick).padStart(6, '0')}</b>
      </code>
      <div className="group">
        <button
          title="เริ่มตัวอย่างใหม่"
          onClick={() => {
            command({ type: 'RESET' })
            select('')
            useCamera.setState(home)
          }}
        >
          <RotateCcw />
        </button>
        <button
          className="primary play"
          title={playing ? 'หยุดชั่วคราว' : 'เล่น'}
          onClick={() => command({ type: playing ? 'PAUSE' : 'START' })}
        >
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <button title="เดินหน้า 1 รอบ" onClick={() => command({ type: 'STEP' })}>
          <StepForward />
        </button>
        <i />
        <select
          aria-label="ความเร็วในการเล่น"
          value={speed}
          onChange={(e) => command({ type: 'SET_SPEED', speed: +e.target.value })}
        >
          {speeds.map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
      </div>
      <div className="group">
        <button title="ซูมออก" onClick={() => zoom(-0.1)}>
          <Minus />
        </button>
        <code>{Math.round(z * 100)}%</code>
        <button title="ซูมเข้า" onClick={() => zoom(0.1)}>
          <Plus />
        </button>
        <button title="คืนค่ามุมมอง" onClick={() => useCamera.setState(home)}>
          <Scan />
        </button>
        <i />
        <button title={full ? 'ออกจากโหมดเต็มจอ' : 'เต็มจอ'} onClick={toggle}>
          {full ? <Minimize /> : <Maximize />}
        </button>
      </div>
    </footer>
  )
}
export default function Lab() {
  const config = useWorld(),
    grid = usePrefs((s) => s.grid),
    error = usePlayback((s) => s.error)
  const [left, L] = useState(() => innerWidth > 1020),
    [right, R] = useState(() => innerWidth > 800),
    [full, F] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const narrow = matchMedia('(max-width: 1020px)'),
      mobile = matchMedia('(max-width: 800px)')
    function resize() {
      L(!narrow.matches)
      R(!mobile.matches)
    }
    narrow.addEventListener('change', resize)
    mobile.addEventListener('change', resize)
    const sync = () => F(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', sync)
    const off = useSelection.subscribe((s) => {
      if (s.id) {
        R(true)
        if (innerWidth <= 1020) L(false)
      }
    })
    return () => {
      narrow.removeEventListener('change', resize)
      mobile.removeEventListener('change', resize)
      off()
      document.removeEventListener('fullscreenchange', sync)
    }
  }, [])
  return (
    <div className="lab" ref={root}>
      <div className="workspace">
        {left && (
          <aside className="left">
            <div className="row heading">
              <h3>
                <SlidersHorizontal />
                ตั้งค่าโลก
              </h3>
              <button title="ซ่อนแผงควบคุม" onClick={() => L(false)}>
                <PanelLeftClose />
              </button>
            </div>
            <Controls config={config} set={(c) => useWorld.setState(c)} />
            <p className="note">
              <Info size={15} />
              การตั้งค่านี้ยังไม่มีผลต่อโลกตัวอย่าง
            </p>
          </aside>
        )}
        <section className="world">
          <World />
          <div className="topOverlay row">
            <div className="group">
              {!left && (
                <button
                  title="แสดงแผงควบคุม"
                  onClick={() => {
                    L(true)
                    if (innerWidth <= 1020) R(false)
                  }}
                >
                  <PanelLeftOpen />
                </button>
              )}
              <span>
                <Layers size={15} />
                โลกตัวอย่าง
              </span>
            </div>
            <div className="group">
              <button
                aria-pressed={grid}
                title="เปิดหรือปิดเส้นตาราง"
                onClick={() => usePrefs.setState({ grid: !grid })}
              >
                <Grid2X2 />
              </button>
              {!right && (
                <button
                  title="แสดงแผงข้อมูล"
                  onClick={() => {
                    R(true)
                    if (innerWidth <= 1020) L(false)
                  }}
                >
                  <PanelRightOpen />
                </button>
              )}
            </div>
          </div>
          {error && <div role="alert">{error}</div>}
          <div className="bottomOverlay row">
            <span>
              <em />
              สิ่งมีชีวิต <em />
              อาหาร
            </span>
            <code>0–100 หน่วย</code>
          </div>
        </section>
        {right && (
          <aside className="right">
            <button className="close" title="ซ่อนแผงข้อมูล" onClick={() => R(false)}>
              <PanelRightClose />
            </button>
            <Inspector />
          </aside>
        )}
      </div>
      <Toolbar
        full={full}
        toggle={() =>
          document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen()
        }
      />
    </div>
  )
}
