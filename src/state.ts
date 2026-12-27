import { hz } from '@/engine/contracts'
import type { Detail } from '@/engine/activity'
import { create } from 'zustand'
import { worlds } from './storage/worlds'
import type { Checkpoint, Saved } from './storage/contracts'
import { persist } from 'zustand/middleware'
import { defaults } from '@/engine/config'
import { collect } from '@/engine/metrics'
import { missions } from '@/engine/missions'
import type {
  Action,
  ExperimentConfig,
  SimulationCommand,
  SimulationResponse,
  WorldSnapshot,
  SimulationMetrics,
  SimulationStatus,
  Organism,
  SimulationEvent,
  LineageRecord,
} from '@/engine/contracts'
const pendingBrains = new Map<number, (rows: Detail[]) => void>()
export const useStudy = create(() => ({
  request: 0,
  archive: [] as import('./analytics/study').Dataset[],
}))
export function capture() {
  const request = ++nextRequest
  useStudy.setState({ request })
  command({ type: 'STUDY', request })
}
let nextRequest = 0
export function requestBrains(ids: string[], done: (rows: Detail[]) => void) {
  const request = ++nextRequest
  pendingBrains.set(request, done)
  command({ type: 'REQUEST_BRAINS', ids, request })
  return () => {
    pendingBrains.delete(request)
  }
}
export const preferences = {
  color: 'behavior',
  grid: false,
  debug: false,
  reduced: false,
  quality: 'High',
  speed: 1,
}
export const usePrefs = create(persist(() => preferences, { name: 'evolvia.prefs' }))
export const useDrafts = create(
  persist(() => ({ items: [] as ExperimentConfig[] }), { name: 'evolvia.drafts' }),
)
export function saveDraft(draft: ExperimentConfig) {
  useDrafts.setState((s) => ({
    items: [{ ...draft, experimentId: crypto.randomUUID() as string }, ...s.items],
  }))
}
export const useWorld = create(() => defaults)
export const useRecords = create(
  persist(() => ({ best: {} as Record<number, number> }), { name: 'evolvia.missions.v1' }),
)

export const useSelection = create(() => ({
  id: '',
  descendants: [] as LineageRecord[],
  count: 0,
  final: undefined as Organism | undefined,
  path: [] as LineageRecord[],
  follow: false,
}))
export function select(id: string) {
  // The explorer can lag the last worker frame by up to 250 ms.
  const final = id ? recentDeaths.get(id) : undefined
  useSelection.setState({ id, final, follow: false, path: [], descendants: [], count: 0 })
  if (id) command({ type: 'REQUEST_LINEAGE', id })
}
export const home = { zoom: 1, x: 0, y: 0 }
export const useCamera = create(() => home)
export function zoom(delta: number) {
  useCamera.setState((c) => {
    const zoom = Math.min(4, Math.max(0.5, Math.round((c.zoom + delta) * 100) / 100))
    return { zoom, x: (c.x * zoom) / c.zoom, y: (c.y * zoom) / c.zoom }
  })
}
const empty: WorldSnapshot = { version: 1, tick: 0, organisms: [], food: [] }
const initial: SimulationStatus = { version: 1, phase: 'READY', speed: 1, tick: 0, playing: false }
export const useFrame = create(() => ({ snapshot: empty, active: defaults }))
export const usePlayback = create(() => ({
  ...initial,
  error: '',
  snapshot: empty,
  baseline: collect(),
  metrics: collect(),
  history: [] as SimulationMetrics[],
  markers: [] as SimulationEvent[],
}))
export const events: SimulationEvent[] = []
export const recentDeaths = new Map<string, Organism>()
function identity() {
  return {
    experimentId: crypto.randomUUID() as string,
    experimentName: undefined as string | undefined,
    runId: crypto.randomUUID(),
    started: new Date().toISOString(),
    name: 'โลกของฉัน',
    favorite: undefined as string | undefined,
  }
}
export const useLibrary = create(() => ({
  ...identity(),
  notice: '',
  busy: false,
  revision: 0,
  auto: Number(localStorage.getItem('evolvia.auto')) || 0,
}))
let saving: { request: number; done: (p: Checkpoint) => void } | undefined
export async function saveWorld(auto = false) {
  const s = useLibrary.getState()
  if (s.busy || !worker) return
  useLibrary.setState({ busy: true, notice: 'กำลังบันทึก…' })
  try {
    const point = await new Promise<Checkpoint>((resolve, reject) => {
      const request = ++nextRequest
      const timer = setTimeout(() => reject(Error()), 10000)
      saving = {
        request,
        done: (p) => {
          clearTimeout(timer)
          resolve(p)
        },
      }
      command({ type: 'SAVE', request })
    })
    const now = new Date().toISOString()
    const finished = !point.population || usePlayback.getState().mission?.finished
    await worlds.put(
      {
        id: auto ? s.runId : crypto.randomUUID(),
        experimentId: s.experimentId,
        experimentName: s.experimentName,
        runId: s.runId,
        started: s.started,
        updated: now,
        ended: finished ? now : null,
        phase: !point.population ? 'EXTINCT' : finished ? 'FINISHED' : 'PAUSED',
        name: (s.name.trim() || 'โลกของฉัน').slice(0, auto ? 73 : 80) + (auto ? ' · Auto' : ''),
        point,
        favorite: s.favorite,
      },
      auto,
    )
    useLibrary.setState((v) => ({ notice: 'บันทึกแล้ว', revision: v.revision + 1 }))
  } catch {
    useLibrary.setState({ notice: 'บันทึกไม่สำเร็จ ตรวจพื้นที่จัดเก็บและขนาดข้อมูล' })
  } finally {
    saving = undefined
    useLibrary.setState({ busy: false })
  }
}
export function loadWorld(item: Saved) {
  if (useLibrary.getState().busy || !worker) return
  const old = worker,
    base = epoch
  command({ type: 'PAUSE' })
  const candidate = new Worker(new URL('./engine/simulation.worker.ts', import.meta.url), {
    type: 'module',
  })
  useLibrary.setState({ busy: true, notice: 'กำลังกู้คืนและตรวจสอบโลก…' })
  function abort() {
    clearTimeout(timer)
    candidate.terminate()
    useLibrary.setState({ busy: false, notice: 'โหลดไม่ได้หรือหมดเวลา โลกเดิมยังอยู่' })
  }
  const timer = setTimeout(abort, 120000)
  candidate.onerror = abort
  candidate.onmessage = (event: MessageEvent<SimulationResponse>) => {
    if (event.data.type !== 'READY' || epoch !== base || worker !== old) {
      abort()
      return
    }
    clearTimeout(timer)
    candidate.onmessage = old.onmessage
    candidate.onerror = old.onerror
    candidate.onmessageerror = old.onmessageerror
    old.terminate()
    worker = candidate
    epoch++
    pendingBrains.clear()
    select('')
    useCamera.setState(home)
    events.length = 0
    recentDeaths.clear()
    useStudy.setState({ request: 0 })
    useLibrary.setState({
      busy: false,
      notice: 'เปิดโลกแล้ว · กดเล่นเพื่อจำลองต่อ',
      name: item.name.replace(/ · Auto$/, ''),
      favorite: item.favorite,
      experimentId: item.experimentId,
      experimentName: item.experimentName,
      runId: crypto.randomUUID(),
      started: new Date().toISOString(),
    })
    candidate.onmessage?.call(candidate, event)
    useWorld.setState(event.data.config)
  }
  candidate.postMessage({ version: 1, type: 'LOAD', point: item.point, epoch: base + 1 })
}
let worker: Worker | undefined,
  epoch = 0,
  restart: undefined | (() => void)
export function command(action: Action) {
  if (action.type === 'RESET' || action.type === 'INIT' || action.type === 'MISSION') {
    pendingBrains.clear()
    useLibrary.setState(identity())
    useStudy.setState({ request: 0 })
    epoch++
    select('')
    useCamera.setState(home)
    events.length = 0
    usePlayback.setState({ markers: [] })
    recentDeaths.clear()
    if (action.type === 'RESET' && usePlayback.getState().error) {
      restart?.()
      return
    }
  }
  worker?.postMessage({ version: 1, epoch, ...action } satisfies SimulationCommand)
}
export function reset() {
  command({ type: 'RESET', config: useWorld.getState() })
}
export function connect() {
  let lastUI = -Infinity
  function fail(error: string) {
    usePlayback.setState({ phase: 'ERROR', error, playing: false })
    worker?.terminate()
    worker = undefined
  }
  function launch() {
    worker?.terminate()
    try {
      const instance = new Worker(new URL('./engine/simulation.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker = instance
      instance.onmessage = function ({ data }: MessageEvent<SimulationResponse>) {
        if (this !== worker || data.epoch !== epoch) return
        switch (data.type) {
          case 'SAVED':
            if (saving?.request === data.request) saving.done(data.point)
            break
          case 'RESTORED':
            usePlayback.setState({ baseline: data.baseline, markers: data.markers })
            break
          case 'STUDY': {
            const { history, markers } = usePlayback.getState()
            if (data.request === useStudy.getState().request)
              useStudy.setState((s) => ({
                archive: [
                  {
                    ...data.data,
                    history: data.data.current
                      ? [
                          ...history.filter((m) => m.tick < data.data.tick),
                          data.data.current,
                        ].slice(-600)
                      : history,
                    markers,
                    run: epoch,
                    version: data.request,
                    runId: useLibrary.getState().runId,
                    experimentId: useLibrary.getState().experimentId,
                    datasetId: crypto.randomUUID(),
                  },
                  ...s.archive,
                ].slice(0, 3),
              }))
            break
          }
          case 'READY':
            useFrame.setState({ active: data.config, snapshot: empty })
            usePlayback.setState({
              ...initial,
              mission: undefined,
              error: '',
              history: [],
              markers: [],
              metrics: collect(),
              snapshot: empty,
            })
            lastUI = -Infinity
            break
          case 'STATUS': {
            const run = data.status.mission
            if (run?.finished && !usePlayback.getState().mission?.finished) {
              const best = useRecords.getState().best
              const score = usePlayback.getState().metrics[missions[run.index].metric]
              if (score > (best[run.index] ?? -1)) {
                try {
                  useRecords.setState({ best: { ...best, [run.index]: score } })
                } catch {
                  // A full browser store must not interrupt the final status or replay controls.
                  console.warn('บันทึกสถิติไว้ได้เฉพาะรอบการใช้งานนี้')
                }
              }
            }
            usePlayback.setState(data.status)
            if (!data.status.playing)
              usePlayback.setState({ snapshot: useFrame.getState().snapshot })
            break
          }
          case 'SNAPSHOT':
            useFrame.setState({ snapshot: data.snapshot })
            if (performance.now() - lastUI >= 250 || !usePlayback.getState().playing) {
              lastUI = performance.now()
              usePlayback.setState({ snapshot: data.snapshot })
            }
            break
          case 'BRAINS':
            pendingBrains.get(data.request)?.(data.rows)
            pendingBrains.delete(data.request)
            break
          case 'LINEAGE':
            if (data.id === useSelection.getState().id)
              useSelection.setState({
                path: data.path,
                descendants: data.descendants,
                count: data.count,
              })
            break
          case 'METRICS':
            usePlayback.setState((s) => {
              const history = data.samples?.length
                ? [...s.history, ...data.samples].slice(-600)
                : s.history.at(-1)?.tick === data.metrics.tick
                  ? [...s.history.slice(0, -1), data.metrics]
                  : s.history
              const earliest = history[0]?.tick ?? 0
              return {
                history,
                markers:
                  s.markers.length && s.markers[0].tick < earliest
                    ? s.markers.filter((v) => v.tick >= earliest)
                    : s.markers,
                baseline: data.metrics.tick === 0 ? data.metrics : s.baseline,
                metrics: data.metrics,
                ...(useFrame.getState().snapshot.tick === data.metrics.tick
                  ? { snapshot: useFrame.getState().snapshot }
                  : {}),
              }
            })
            break
          case 'EVENT': {
            const ev = data.event
            if (ev.type === 'ENVIRONMENT' || ev.type === 'POPULATION_EXTINCT') {
              usePlayback.setState(({ markers }) => {
                // Keep separate edits made while paused, but bound bursts at a single tick.
                const next = markers.slice()
                if (ev.type === 'ENVIRONMENT' && ev.environment !== 'bottleneck') {
                  const first = next.length - 16
                  if (
                    first >= 0 &&
                    next[first].tick === ev.tick &&
                    next[first].type === 'ENVIRONMENT' &&
                    next[first].environment !== 'bottleneck'
                  )
                    next.splice(first, 1)
                }
                next.push(ev)
                return { markers: next.slice(-(600 * hz * 16 + 2)) }
              })
            }
            const { id, path } = useSelection.getState()
            if (
              id &&
              ((ev.type === 'ORGANISM_REPRODUCED' && ev.id === id) ||
                (ev.final && (ev.id === id || path.some((a) => a.id === ev.id))))
            )
              command({ type: 'REQUEST_LINEAGE', id })
            if (ev.final && ev.id === useSelection.getState().id)
              useSelection.setState({ final: ev.final, follow: false })
            if (ev.final) recentDeaths.set(ev.final.id, ev.final)
            if (events.length >= 1000) {
              const old = events.shift()
              if (old?.final) recentDeaths.delete(old.final.id)
            }
            events.push(ev)
            break
          }
          case 'ERROR':
            fail(data.message)
            break
        }
      }
      instance.onerror = instance.onmessageerror = function (this: AbstractWorker) {
        if (this === worker) fail('ระบบจำลองขัดข้อง กรุณาเริ่มโลกใหม่')
      }
      command({ type: 'INIT', config: useWorld.getState() })
      command({ type: 'SET_SPEED', speed: usePrefs.getState().speed })
    } catch {
      fail('ไม่สามารถเปิดระบบจำลองได้')
    }
  }
  restart = launch
  launch()
  let lastAuto = Date.now()
  const timer = setInterval(() => {
    const { auto } = useLibrary.getState()
    if (auto && usePlayback.getState().playing && Date.now() - lastAuto >= auto * 1000) {
      lastAuto = Date.now()
      void saveWorld(true)
    }
  }, 1000)
  const unsubscribe = useWorld.subscribe((config) => command({ type: 'UPDATE_CONFIG', config }))
  function visibility() {
    if (document.hidden) command({ type: 'PAUSE' })
  }
  document.addEventListener('visibilitychange', visibility)
  return () => {
    unsubscribe()
    clearInterval(timer)
    document.removeEventListener('visibilitychange', visibility)
    worker?.terminate()
    worker = undefined
    restart = undefined
  }
}
