import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { defaults } from '@/engine/config'
import { initial } from '@/engine/protocol'
import { demo, metrics } from '@/engine/demo'
import type {
  Action,
  ExperimentConfig,
  SimulationCommand,
  SimulationResponse,
} from '@/engine/contracts'
export const preferences = { grid: false, reduced: false, quality: 'High', speed: 1 }
export const usePrefs = create(persist(() => preferences, { name: 'evolvia.prefs' }))
export const useDrafts = create(
  persist(() => ({ items: [] as ExperimentConfig[] }), { name: 'evolvia.drafts' }),
)
export function saveDraft(draft: ExperimentConfig) {
  useDrafts.setState((s) => ({ items: [draft, ...s.items] }))
}
export const useWorld = create(() => defaults)
export const useSelection = create(() => ({ id: '' }))
export const select = (id: string) => useSelection.setState({ id })
export const home = { zoom: 1, x: 0, y: 0 }
export const useCamera = create(() => home)
export function zoom(delta: number) {
  useCamera.setState((c) => ({
    zoom: Math.min(4, Math.max(0.5, Math.round((c.zoom + delta) * 10) / 10)),
  }))
}
export const usePlayback = create(() => ({ ...initial, error: '', snapshot: demo, metrics }))
let worker: Worker | undefined
export function command(action: Action) {
  worker?.postMessage({ version: 1, ...action } satisfies SimulationCommand)
}
export function connect() {
  const instance = new Worker(new URL('./engine/preview.worker.ts', import.meta.url), {
    type: 'module',
  })
  worker = instance
  instance.onmessage = ({ data }: MessageEvent<SimulationResponse>) => {
    switch (data.type) {
      case 'STATUS':
        usePlayback.setState(data.status)
        break
      case 'SNAPSHOT':
        usePlayback.setState({ snapshot: data.snapshot })
        break
      case 'METRICS':
        usePlayback.setState({ metrics: data.metrics })
        break
      case 'ERROR':
        usePlayback.setState({ error: 'คำสั่งสำหรับโหมดตัวอย่างไม่ถูกต้อง' })
        break
    }
  }
  instance.onerror = () =>
    usePlayback.setState({ error: 'ไม่สามารถเริ่มระบบแสดงตัวอย่างได้', playing: false })
  command({ type: 'INIT' })
  command({ type: 'SET_SPEED', speed: usePrefs.getState().speed })
  const unsubscribe = useWorld.subscribe((config) => command({ type: 'UPDATE_CONFIG', config }))
  return () => {
    unsubscribe()
    instance.terminate()
    worker = undefined
  }
}
