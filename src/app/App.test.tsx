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
      expect(await screen.findByText(path === '/' ? 'โลกจำลอง' : name)).toBeTruthy()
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
    expect(screen.getByText('โลกจำลอง')).toBeTruthy()
  })
  it('disconnects resources on navigation and shutdown', () => {
    const view = mount()
    fireEvent.click(screen.getByTitle('ประวัติการทดลอง'))
    expect(disconnect).toHaveBeenCalled()
    view.unmount()
    expect(terminate).toHaveBeenCalled()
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
