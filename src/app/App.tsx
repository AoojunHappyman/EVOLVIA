import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import {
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
} from 'lucide-react'
import Lab from '@/features/lab/Lab'
import { Explorer, Experiments, Archive, SettingsPage } from '@/features/Pages'
import { connect, usePlayback } from '@/state'
const Analytics = lazy(() => import('@/features/Analytics'))
export const routes = [
  ['/', 'Simulation Lab', Microscope, Lab],
  ['/analytics', 'Evolution Analytics', ChartNoAxesCombined, Analytics],
  ['/organisms', 'Organism Explorer', ScanSearch, Explorer],
  ['/experiments', 'Experiment Lab', FlaskConical, Experiments],
  ['/history', 'Evolution History', History, Archive],
  ['/settings', 'Settings', Settings2, SettingsPage],
] as const
export default function App() {
  const [open, set] = useState(false),
    playing = usePlayback((s) => s.playing)
  const path = useLocation().pathname
  useEffect(connect, [])
  useEffect(() => {
    document.title = 'EVOLVIA · ' + (routes.find((r) => r[0] === path)?.[1] ?? 'Lab')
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
          {import.meta.env.VITE_EXPERIMENT_NAME || 'Genesis Basin'}
        </span>
        <span className={'status ' + (playing ? 'running' : '')}>
          <b />
          Preview mode · {playing ? 'Playing' : 'Paused'}
        </span>
        <i />
        <NavLink to="/settings" title="Settings">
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
          <button title="Toggle navigation" aria-expanded={open} onClick={() => set(!open)}>
            <PanelLeft />
            {open && 'Collapse'}
          </button>
        </nav>
        <main>
          <Suspense fallback={<p>Loading…</p>}>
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
