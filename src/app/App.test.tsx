import { Runtime } from '@/engine/protocol'
import type { SimulationCommand, SimulationResponse } from '@/engine/contracts'
import { batch, type Batch } from '@/engine/experiments'
import { useFrame, useRecords } from '@/state'
import { collect } from '@/engine/metrics'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App, { routes } from './App'
import { defaults, valid } from '@/engine/config'
import { Engine } from '@/engine/engine'
import { usePlayback } from '@/state'
import { useDrafts, usePrefs, useSelection, useWorld } from '@/state'

const terminate = vi.fn()
const disconnect = vi.fn()
beforeEach(() => {
  vi.stubGlobal(
    'Worker',
    class {
      postMessage = vi.fn()
      terminate = terminate
    },
  )
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn()
      disconnect = disconnect
    },
  )
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
function mount(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}
describe('workspace', () => {
  for (const [path, name] of routes)
    it('renders ' + name, async () => {
      mount(path)
      expect(
        await screen.findByText(path === '/' ? 'รุ่นล่าสุด' : name, {}, { timeout: 3000 }),
      ).toBeTruthy()
      expect(
        within(screen.getByRole('navigation'))
          .getByRole('link', { name })
          .getAttribute('aria-current'),
      ).toBe('page')
    })
  it('opens the Thai guide and returns to the simulation', () => {
    mount()
    fireEvent.click(screen.getByTitle('คู่มือการใช้งาน'))
    expect(screen.getByText('เดินหน้า 1 รอบ')).toBeTruthy()
    fireEvent.click(screen.getByText('ตั้งค่าโลกและคืนค่าเริ่มต้น'))
    expect(screen.getByText('สุ่มค่าใหม่').closest('details')?.open).toBe(true)
    fireEvent.click(screen.getByRole('link', { name: 'ไปห้องจำลอง' }))
    expect(screen.getByText('รุ่นล่าสุด')).toBeTruthy()
  })
  it('disconnects resources on navigation and shutdown', () => {
    const view = mount()
    fireEvent.click(screen.getByTitle('ประวัติการทดลอง'))
    expect(disconnect).toHaveBeenCalled()
    view.unmount()
    expect(terminate).toHaveBeenCalled()
  })
  it('temporarily hides panels in the immersive layout and restores custom visibility on Escape', () => {
    mount()
    expect(document.querySelectorAll('aside')).toHaveLength(0)
    fireEvent.click(screen.getByTitle('แสดงแผงข้อมูล'))
    fireEvent.click(screen.getByTitle('ซ่อนแผงข้อมูล'))
    fireEvent.click(screen.getByTitle('แสดงแผงควบคุม'))
    fireEvent.click(screen.getByTitle('เต็มจอ'))
    expect(document.querySelector('.lab.cinema')).toBeTruthy()
    expect(document.querySelectorAll('aside')).toHaveLength(0)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('.lab.cinema')).toBeNull()
    expect(document.querySelector('aside.left')).toBeTruthy()
    expect(document.querySelector('aside.right')).toBeNull()
  })
  it('selects a shared organism and shows traits', () => {
    usePlayback.setState({ snapshot: new Engine(defaults).snapshot() })
    mount('/organisms')
    fireEvent.click(screen.getByText('ORG-1001'))
    expect(useSelection.getState().id).toBe('ORG-1001')
    expect(screen.getByText('ลักษณะทางพันธุกรรม')).toBeTruthy()
  })
  it('stores preferences between sessions', async () => {
    mount('/settings')
    fireEvent.click(screen.getByLabelText('เส้นตารางพิกัด'))
    expect(JSON.parse(localStorage.getItem('evolvia.prefs')!).state.grid).toBe(true)
    expect(usePrefs.getState().grid).toBe(true)
  })
  it('creates a draft with the chosen world', () => {
    mount('/experiments')
    fireEvent.change(screen.getByLabelText('ชื่อการทดลอง'), { target: { value: 'การทดลอง ก' } })
    fireEvent.change(screen.getByLabelText('รูปแบบโลก'), { target: { value: 'อาหารอุดมสมบูรณ์' } })
    fireEvent.click(screen.getByText('บันทึกฉบับร่าง'))
    expect(useDrafts.getState().items[0]).toMatchObject({
      name: 'การทดลอง ก',
      world: { abundance: 100 },
    })
    expect(localStorage.getItem('evolvia.drafts')).toContain('การทดลอง ก')
  })
  it('clamps numeric configuration and resets defaults', () => {
    mount()
    fireEvent.click(screen.getByText('ตั้งค่าโลก'))
    fireEvent.blur(screen.getByLabelText('ประชากรเริ่มต้น'), { target: { value: '9999' } })
    expect(useWorld.getState().population).toBe(1000)
    fireEvent.click(screen.getByText('คืนค่าเริ่มต้น'))
    expect(useWorld.getState()).toEqual(defaults)
  })
})
describe('world configuration', () => {
  it('validates bounds and integer seeds', () => {
    expect(valid(defaults)).toBe(true)
    for (const change of [{ temperature: 61 }, { abundance: -1 }, { seed: 1.1 }, { mutation: NaN }])
      expect(valid({ ...defaults, ...change })).toBe(false)
  })
})
it('controls new births and visualization', () => {
  mount()
  fireEvent.click(screen.getByText('ตั้งค่าโลก'))
  fireEvent.change(screen.getByLabelText('สีสิ่งมีชีวิต'), { target: { value: 'speed' } })
  expect(usePrefs.getState().color).toBe('speed')
  fireEvent.change(screen.getByLabelText('แถบเลื่อนอัตราการกลายพันธุ์'), { target: { value: '0' } })
  expect(useWorld.getState().mutation).toBe(0)
  useWorld.setState(defaults)
})
it('terminates cancelled batches', () => {
  mount('/experiments')
  fireEvent.click(screen.getByText('เริ่มทดลอง'))
  terminate.mockClear()
  fireEvent.click(screen.getByText(/ยกเลิก ·/))
  expect(terminate).toHaveBeenCalledTimes(1)
  expect(screen.getByText('ยกเลิกแล้ว')).toBeTruthy()
})
it('explores mutations and compares two organisms with a parent link', () => {
  const e = new Engine({ ...defaults, mutation: 100 })
  for (let i = 0; i < 390; i++) e.step()
  const child = e.organisms.find((a) => a.generation === 1)!
  usePlayback.setState({ snapshot: e.snapshot(), metrics: collect(e) })
  mount('/organisms')
  act(() => useSelection.setState({ id: child.id, path: e.lineage.trace(child.id) }))
  expect(screen.getByText('กลายพันธุ์เมื่อเกิด · 6')).toBeTruthy()
  fireEvent.click(screen.getByText(/ผังสายเลือด/))
  const parent = screen.getByText(child.parentIds[0] + ' · รุ่น 0')
  fireEvent.click(parent)
  expect(parent.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByText(/เพิ่มเพื่อเปรียบเทียบ/))
  fireEvent.click(screen.getByText('ORG-1001', { selector: 'button.spec' }))
  fireEvent.click(screen.getByText(/เพิ่มเพื่อเปรียบเทียบ/))
  expect(document.querySelectorAll('.matrix tr:first-child td')).toHaveLength(2)
})
it('renders actual histogram counts', async () => {
  const e = new Engine({ ...defaults, variation: 0 })
  const baseline = collect(e)
  e.step()
  usePlayback.setState({
    snapshot: e.snapshot(),
    baseline,
    metrics: collect(e),
    history: [baseline],
  })
  mount('/analytics')
  expect(await screen.findByText('ลูก / 100 วินาทีชีวิต')).toBeTruthy()
  expect(document.querySelectorAll('.matrix progress[value="100"]')).toHaveLength(2)
})
it('plays a mission, saves the best score, advances and returns to the original settings', () => {
  const rt = new Runtime((data) => port.onmessage?.({ data }))
  const port = {
    onmessage: undefined as undefined | ((e: { data: SimulationResponse }) => void),
    postMessage: (msg: SimulationCommand) => rt.handle(msg),
    terminate,
  }
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        return port
      }
    },
  )
  const custom = { ...defaults, temperature: 32 }
  useWorld.setState(custom)
  mount()
  fireEvent.click(screen.getByTitle('แสดงแผงควบคุม'))
  fireEvent.click(screen.getByText('เริ่มภารกิจ'))
  expect(screen.queryByText('ตั้งค่าโลก')).toBeNull()
  fireEvent.click(screen.getByText(/โปรยอาหาร \+80/))
  expect(screen.getByText('×1')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('ความเร็วในการเล่น'), { target: { value: '5' } })
  act(() => {
    for (let i = 0; i < 40; i++) rt.advance(100)
  })
  expect(screen.getByText(/ผ่านภารกิจ/)).toBeTruthy()
  const best = useRecords.getState().best[0]
  expect(JSON.parse(localStorage.getItem('evolvia.missions.v1')!).state.best[0]).toBe(best)
  fireEvent.click(screen.getByText('เล่นซ้ำ'))
  act(() => {
    for (let i = 0; i < 40; i++) rt.advance(100)
  })
  expect(usePlayback.getState().metrics.births).toBeLessThan(best)
  expect(useRecords.getState().best[0]).toBe(best)
  fireEvent.click(screen.getByText('ด่านถัดไป'))
  expect(screen.getByText('ลดร้อน 15 วิ')).toBeTruthy()
  fireEvent.click(screen.getByTitle('แสดงแผงควบคุม'))
  expect(screen.getByText(/ที่ 56°C/)).toBeTruthy()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  fireEvent.click(screen.getByText('กลับไปเล่นอิสระ'))
  expect(usePlayback.getState().mission?.index).toBe(1)
  fireEvent.click(screen.getByText('กลับไปเล่นอิสระ'))
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(usePlayback.getState().mission).toBeUndefined()
  expect(useFrame.getState().active).toEqual(custom)
  act(() => useWorld.setState(defaults))
})
it('stages neural settings without altering the active world', () => {
  useFrame.setState({ active: defaults })
  mount()
  fireEvent.click(screen.getByText('ตั้งค่าโลก'))
  fireEvent.change(screen.getByLabelText(/ตัวควบคุม · เริ่มโลกใหม่/), { target: { value: 'neural' } })
  fireEvent.change(screen.getByLabelText(/โอกาสกลายพันธุ์ต่อค่า/), { target: { value: '0' } })
  expect(useWorld.getState().brainRate).toBe(0)
  expect(useFrame.getState().active.controller).toBe('rules')
  expect(screen.getByText('เริ่มโลกใหม่ด้วยค่านี้')).toBeTruthy()
  useWorld.setState(defaults)
})
it('inspects live activations, freezes and compares real worker brains', async () => {
  useWorld.setState({ ...defaults, controller: 'neural' })
  vi.stubGlobal(
    'Worker',
    class {
      onmessage?: (e: { data: SimulationResponse }) => void
      rt = new Runtime((data) => queueMicrotask(() => this.onmessage?.({ data })))
      postMessage(msg: SimulationCommand) {
        this.rt.handle(msg)
        if (msg.type === 'INIT') this.rt.handle({ ...msg, type: 'STEP' })
      }
      terminate() {}
    },
  )
  mount('/organisms')
  await screen.findByText('ORG-1001', { selector: 'button.spec' })
  fireEvent.click(screen.getByText('ORG-1001', { selector: 'button.spec' }))
  const freeze = await screen.findByText('ตรึงภาพ')
  expect(document.querySelectorAll('.brainGraph circle')).toHaveLength(43)
  expect(document.querySelectorAll('.brainGraph line')).toHaveLength(392)
  fireEvent.click(freeze)
  expect(screen.getByText('ดูสด')).toBeTruthy()
  fireEvent.click(screen.getByText('ดูสด'))
  fireEvent.click(screen.getByText(/เพิ่มเพื่อเปรียบเทียบ/))
  fireEvent.click(screen.getByText('ORG-1002', { selector: 'button.spec' }))
  fireEvent.click(screen.getByText(/เพิ่มเพื่อเปรียบเทียบ/))
  expect(await screen.findByText('ORG-1002', { selector: '.matrix td' })).toBeTruthy()
  useWorld.setState(defaults)
})
it('shows measured controller comparisons', async () => {
  vi.stubGlobal(
    'Worker',
    class {
      onmessage?: (e: unknown) => void
      postMessage(msg: Batch) {
        if (msg.preset)
          batch(msg, (v) => queueMicrotask(() => this.onmessage?.({ data: { version: 1, ...v } })))
      }
      terminate() {}
    },
  )
  mount('/experiments')
  fireEvent.change(screen.getByLabelText('ชุดทดลอง'), {
    target: { value: 'AI A · เปรียบเทียบตัวควบคุม' },
  })
  fireEvent.change(screen.getByLabelText('จำนวน Seed'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('รอบต่อโลก'), { target: { value: '60' } })
  fireEvent.click(screen.getByText('เริ่มทดลอง'))
  expect(await screen.findByText('Evolution', { selector: 'summary' })).toBeTruthy()
  expect(document.querySelectorAll('.matrix tbody tr')).toHaveLength(4)
})
it('renders behavioral measurements from the current neural world', async () => {
  const e = new Engine({ ...defaults, controller: 'neural' })
  for (let i = 0; i < 30; i++) e.step()
  const metrics = collect(e)
  usePlayback.setState({ snapshot: e.snapshot(), metrics, history: [metrics] })
  mount('/analytics')
  expect(await screen.findByText('พฤติกรรม · neural')).toBeTruthy()
  expect(screen.getByText(metrics.activity.neural!.toFixed(5))).toBeTruthy()
})
it('marks extinction between graph intervals and hides undefined averages', async () => {
  const e = new Engine({ ...defaults, shockTick: 1, shockLoss: 100 })
  const start = collect(e)
  e.step()
  const end = collect(e)
  mount('/analytics')
  act(() =>
    usePlayback.setState({
      baseline: start,
      history: [start, end],
      metrics: end,
      markers: e.events.filter((v) => v.type === 'POPULATION_EXTINCT'),
    }),
  )
  expect(await screen.findByText(/สูญพันธุ์รอบ 1/)).toBeTruthy()
  expect(screen.getByText(/อายุเฉลี่ย —/)).toBeTruthy()
})
