import { genes, registry, type Gene } from '@/engine/genetics'
import { useShallow } from 'zustand/react/shallow'
import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import {
  SlidersHorizontal,
  PanelLeftClose,
  PanelRightClose,
  EyeOff,
  Eye,
  Trophy,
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
  Gamepad2,
} from 'lucide-react'
import { Controls } from '@/components/Controls'
import { Inspector } from '@/components/Inspector'
import {
  useWorld,
  usePrefs,
  useSelection,
  usePlayback,
  command,
  reset,
  useFrame,
  useCamera,
  zoom,
  home,
  saveWorld,
} from '@/state'
import { speeds } from '@/engine/contracts'
import { palette, ramp } from './cells'
import { mountCanvas } from './render'
import { MissionPanel, MissionBar, launch } from './Missions'
import { Hud, MiniMap, Notice, snapshot } from './Hud'
import './immersive.css'
function World() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => mountCanvas(ref.current!), [])
  return (
    <canvas
      ref={ref}
      aria-label="โลกจำลอง ลากเพื่อเลื่อนมุมมอง หมุนล้อเมาส์หรือจีบสองนิ้วเพื่อซูม แตะเซลล์เพื่อดูรายละเอียด หากใช้แป้นพิมพ์ ให้เลือกสิ่งมีชีวิตจากหน้าสำรวจสิ่งมีชีวิต"
    />
  )
}
function Toolbar({ full, toggle }: { full: boolean; toggle: () => void }) {
  const { playing, speed, tick, phase, mission } = usePlayback(),
    z = useCamera((s) => s.zoom)
  return (
    <footer>
      <code>
        รอบที่ <b>{String(tick).padStart(6, '0')}</b>
      </code>
      <div className="group">
        <button
          title={mission ? 'เริ่มภารกิจใหม่' : 'เริ่มโลกใหม่'}
          onClick={() => (mission ? launch(mission.index) : reset())}
        >
          <RotateCcw />
        </button>
        <button
          className="primary play"
          disabled={mission?.finished || phase === 'EXTINCT' || phase === 'ERROR'}
          title={playing ? 'หยุดชั่วคราว' : 'เล่น'}
          onClick={() => command({ type: playing ? 'PAUSE' : 'START' })}
        >
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        <button
          disabled={mission?.finished || phase === 'EXTINCT' || phase === 'ERROR'}
          title="เดินหน้า 1 รอบ"
          onClick={() => command({ type: 'STEP' })}
        >
          <StepForward />
        </button>
        <i />
        <div className="speedStrip">
          {speeds.map((n) => (
            <button
              key={n}
              aria-pressed={speed === n}
              onClick={() => command({ type: 'SET_SPEED', speed: n })}
            >
              {n}×
            </button>
          ))}
        </div>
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
        <button
          title="คืนค่ามุมมอง"
          onClick={() => {
            useSelection.setState({ follow: false })
            useCamera.setState(home)
          }}
        >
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
  const active = useFrame((s) => s.active),
    phase = usePlayback((s) => s.phase),
    debug = usePrefs((s) => s.debug)
  const mode = usePrefs((s) => s.color),
    g = registry[mode as Gene]
  const config = useWorld(),
    grid = usePrefs((s) => s.grid),
    error = usePlayback((s) => s.error)
  const [left, L] = useState(false),
    [right, R] = useState(false),
    [quiet, Q] = useState(false),
    [full, F] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const panels = useRef<{ left: boolean; right: boolean; width: number } | null>(null)
  function restorePanels() {
    const saved = panels.current
    if (!saved) return
    panels.current = null
    F(false)
    L(saved.width === innerWidth && saved.left)
    R(saved.width === innerWidth && saved.right)
  }
  function toggleFull() {
    if (full) {
      if (document.fullscreenElement) void document.exitFullscreen()
      else restorePanels()
      return
    }
    panels.current = { left, right, width: innerWidth }
    L(false)
    R(false)
    F(true)
    // Keep the edge-to-edge layout on mobile browsers without native fullscreen.
    if (document.fullscreenEnabled) void root.current?.requestFullscreen().catch(() => {})
  }
  const run = usePlayback(useShallow((s) => s.mission))
  const [settings, showSettings] = useState(false)
  function openPlay() {
    showSettings(false)
    L(true)
    R(false)
  }
  useLayoutEffect(() => {
    const narrow = matchMedia('(max-width: 1020px)'),
      mobile = matchMedia('(max-width: 800px)')
    function resize() {
      if (panels.current) return
      L(false)
      R(false)
    }
    narrow.addEventListener('change', resize)
    mobile.addEventListener('change', resize)
    const sync = () => {
      if (!document.fullscreenElement) restorePanels()
    }
    const escape = (event: KeyboardEvent) => {
      if (
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.repeat ||
        (event.target instanceof HTMLElement &&
          event.target.closest('input,select,textarea,[contenteditable]'))
      )
        return
      const key = event.key.toLowerCase()
      const state = usePlayback.getState()
      if (key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        if (!state.mission?.finished && state.phase !== 'EXTINCT' && state.phase !== 'ERROR')
          command({ type: state.playing ? 'PAUSE' : 'START' })
      }
      if (key === 's') void saveWorld()
      if (key === 'p') snapshot()
      if (key === 'h') Q((v) => !v)
      if (key === '+' || key === '=') zoom(0.1)
      if (key === '-') zoom(-0.1)
      if (key === 'escape') {
        Q(false)
        L(false)
        R(false)
      }
      if (event.key === 'Escape' && !document.fullscreenElement) restorePanels()
    }
    document.addEventListener('keydown', escape)
    document.addEventListener('fullscreenchange', sync)
    const off = useSelection.subscribe((s, prev) => {
      if (s.id && (s.id !== prev.id || s.final !== prev.final)) {
        R(true)
        L(false)
      }
    })
    return () => {
      narrow.removeEventListener('change', resize)
      mobile.removeEventListener('change', resize)
      off()
      document.removeEventListener('keydown', escape)
      document.removeEventListener('fullscreenchange', sync)
    }
  }, [])
  return (
    <div className={'lab' + (full ? ' cinema' : '') + (quiet ? ' quiet' : '')} ref={root}>
      <div className="workspace">
        {left && (
          <aside className="left">
            <div className="row heading">
              {run ? (
                <h3>
                  <Gamepad2 />
                  {run.finished ? 'จบภารกิจ' : 'กำลังเล่นภารกิจ'}
                </h3>
              ) : (
                <div className="modeTabs">
                  <button aria-pressed={!settings} onClick={() => showSettings(false)}>
                    <Gamepad2 />
                    เล่น
                  </button>
                  <button aria-pressed={settings} onClick={() => showSettings(true)}>
                    <SlidersHorizontal />
                    ตั้งค่าโลก
                  </button>
                </div>
              )}
              <button title="ซ่อนแผงควบคุม" onClick={() => L(false)}>
                <PanelLeftClose />
              </button>
            </div>
            {(!settings || run) && (
              <MissionPanel
                key={run?.index ?? 'free'}
                close={() => {
                  L(false)
                }}
              />
            )}
            {!run && settings && (
              <div className="worldSettings">
                <Controls config={config} set={(c) => useWorld.setState(c)} />
                <p className="note">
                  <Info size={15} />
                  อาหารเพิ่มและอุณหภูมิมีผลทันที การกลายพันธุ์กายภาพมีผลกับลูก ค่าอื่นใช้เมื่อเริ่มใหม่
                </p>
              </div>
            )}
            {!run &&
              settings &&
              ((
                [
                  'controller',
                  'decisionHz',
                  'sharedBrain',
                  'brainScale',
                  'brainRate',
                  'brainStrength',
                  'variation',
                  'maxPopulation',
                  'shockTick',
                  'shockLoss',
                ] as const
              ).some((k) => active[k] !== config[k]) ||
                active.seed !== config.seed ||
                active.population !== config.population ||
                active.abundance !== config.abundance) && (
                <button className="primary applyWorld" onClick={reset}>
                  เริ่มโลกใหม่ด้วยค่านี้
                </button>
              )}
          </aside>
        )}
        <section className="world">
          <World />
          <Notice />
          <Hud />
          <MiniMap />
          {quiet && (
            <button className="showUI" title="แสดงแผงควบคุม (H)" onClick={() => Q(false)}>
              <Eye />
            </button>
          )}
          <div className="launchers">
            <button onClick={openPlay} title="แสดงแผงควบคุม" aria-label="เลือกภารกิจ">
              <Trophy />
              ภารกิจ
            </button>
            {!run && (
              <button
                title="ตั้งค่าโลก"
                onClick={() => {
                  showSettings(true)
                  L(true)
                  R(false)
                }}
              >
                <SlidersHorizontal />
                ตั้งค่าโลก
              </button>
            )}
          </div>
          <div className="topOverlay row">
            <div className="group">
              <span title="การแสดงสี">
                <Layers size={15} />
                {active.controller !== 'rules' &&
                  ` · ${active.controller === 'neural' ? 'Neural' : 'Random'} ${active.decisionHz} Hz`}
              </span>
              <select
                className="colorMode"
                aria-label="สีสิ่งมีชีวิต"
                value={mode}
                onChange={(e) => usePrefs.setState({ color: e.target.value })}
              >
                {Object.entries({
                  behavior: 'พฤติกรรม',
                  energy: 'พลังงาน',
                  generation: 'รุ่น',
                  founder: 'สายผู้ก่อตั้ง',
                  ...Object.fromEntries(genes.map((k) => [k, registry[k].name])),
                }).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="group">
              <button title="ซ่อนหน้าจอควบคุม (H)" onClick={() => Q(true)}>
                <EyeOff />
              </button>
              <button
                aria-pressed={debug}
                title="แสดงระยะมองเห็น ทิศทาง และเป้าหมายของตัวที่เลือก"
                onClick={() => usePrefs.setState({ debug: !debug })}
              >
                <Scan />
              </button>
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
                    L(false)
                  }}
                >
                  <PanelRightOpen />
                </button>
              )}
            </div>
          </div>
          {(error || (!run && phase === 'EXTINCT')) && (
            <div className="worldMessage" role="alert">
              {error || 'ประชากรสูญพันธุ์แล้ว'}
              <button className="primary" onClick={reset}>
                เริ่มโลกใหม่
              </button>
            </div>
          )}
          <div className="bottomOverlay row">
            <ul className="legend" aria-label="สีของสิ่งมีชีวิตและอาหาร">
              {(mode !== 'behavior'
                ? mode === 'founder'
                  ? ramp.map((c, i) => [c, 'ID % 8 = ' + i])
                  : [
                      [ramp[0], String(g?.min ?? 0)],
                      [ramp[3], '→'],
                      [ramp[7], String(g?.max ?? (mode === 'energy' ? '100%' : '7+'))],
                    ]
                : [
                    [palette.explore, 'สำรวจ'],
                    [palette.seek, 'หาอาหาร'],
                    [palette.rest, 'พัก'],
                    [palette.active, 'กิน / แบ่งตัว'],
                    [palette.low, 'พลังงานต่ำ'],
                  ]
              )
                .concat([['#b0fc69', 'อาหาร']])
                .map(([color, label]) => (
                  <li key={label}>
                    <em style={{ color }} />
                    {label}
                  </li>
                ))}
            </ul>
            <code>
              {mode === 'founder' ? (
                'เศษจากรหัสผู้ก่อตั้ง ÷ 8'
              ) : (
                <>
                  {active.width} × {active.height}
                </>
              )}
            </code>
          </div>
          <Toolbar full={full} toggle={toggleFull} />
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
      {!error && run && <MissionBar run={run} open={openPlay} />}
    </div>
  )
}
