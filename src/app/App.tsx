import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import {
  BookOpen,
  Dna,
  FlaskConical,
  Settings2,
  History,
  ChartNoAxesCombined,
  Microscope,
  PanelLeft,
  Settings,
  Hexagon,
  ScanSearch,
  Earth,
} from 'lucide-react'
import { phases } from '@/features/labels'
import Lab from '@/features/lab/Lab'
import { Actions } from '@/features/lab/Hud'
import { connect, usePlayback } from '@/state'
const Guide = lazy(() => import('@/features/Guide'))
const Worlds = lazy(() => import('@/features/Worlds'))
const pages = () => import('@/features/Pages')
const Explorer = lazy(() => pages().then((m) => ({ default: m.Explorer })))
const Experiments = lazy(() => pages().then((m) => ({ default: m.Experiments })))
const Archive = lazy(() => pages().then((m) => ({ default: m.Archive })))
const SettingsPage = lazy(() => pages().then((m) => ({ default: m.SettingsPage })))
const Analytics = lazy(() => import('@/features/Analytics'))
export const routes = [
  ['/', 'ห้องจำลอง', Microscope, Lab],
  ['/worlds', 'โลกของฉัน', Earth, Worlds],
  ['/analytics', 'วิเคราะห์วิวัฒนาการ', ChartNoAxesCombined, Analytics],
  ['/organisms', 'สำรวจสิ่งมีชีวิต', ScanSearch, Explorer],
  ['/experiments', 'ห้องทดลอง', FlaskConical, Experiments],
  ['/history', 'ประวัติการทดลอง', History, Archive],
  ['/guide', 'คู่มือการใช้งาน', BookOpen, Guide],
  ['/settings', 'ตั้งค่า', Settings2, SettingsPage],
] as const
export default function App() {
  const [open, set] = useState(false),
    phase = usePlayback((s) => s.phase),
    finished = usePlayback((s) => s.mission?.finished)
  const path = useLocation().pathname
  useEffect(connect, [])
  useEffect(() => {
    document.title = 'EVOLVIA · ' + (routes.find((r) => r[0] === path)?.[1] ?? 'ห้องจำลอง')
  }, [path])
  return (
    <>
      <header>
        <div className="brand">
          <div>
            <Hexagon size={37} />
            <Dna size={23} />
          </div>
          EVOLVIA
        </div>
        <i />
        <span className="experiment">
          <FlaskConical size={17} />
          {import.meta.env.VITE_EXPERIMENT_NAME || 'แอ่งกำเนิดชีวิต'}
        </span>
        <span className={'status ' + (phase === 'RUNNING' ? 'running' : '')}>
          <b />
          {finished && phase !== 'ERROR' ? 'จบภารกิจ' : phases[phase]}
        </span>
        {path === '/' && <Actions />}
        <i />
        <NavLink to="/settings" title="ตั้งค่า">
          <Settings size={20} />
        </NavLink>
      </header>
      <div className="body">
        <nav className={open ? 'expanded' : ''}>
          {routes.map(([path, name, Icon]) => (
            <NavLink key={path} to={path} title={name} aria-label={name} onClick={() => set(false)}>
              <Icon size={21} />
              {open && name}
            </NavLink>
          ))}
          <button title="เปิดหรือปิดเมนู" aria-expanded={open} onClick={() => set(!open)}>
            <PanelLeft />
            {open && 'ย่อเมนู'}
          </button>
        </nav>
        <main key={path}>
          <Suspense fallback={<p>กำลังโหลด…</p>}>
            <Routes>
              {routes.map(([path, name, , Page]) => (
                <Route
                  path={path}
                  key={path}
                  element={
                    path === '/' ? (
                      <Page />
                    ) : (
                      <div className="page">
                        <h1>{name}</h1>
                        <Page />
                      </div>
                    )
                  }
                />
              ))}
              <Route path="*" element={<Navigate replace to="/" />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </>
  )
}
