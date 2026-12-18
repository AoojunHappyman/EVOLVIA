import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App, { routes } from './App'
import { defaults, valid } from '@/engine/config'
import { initial, handle } from '@/engine/protocol'
import type { Action, SimulationStatus } from '@/engine/contracts'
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
      expect(await screen.findByText(path === '/' ? 'โลกตัวอย่าง' : name)).toBeTruthy()
      expect(
        within(screen.getByRole('navigation'))
          .getByRole('link', { name })
          .getAttribute('aria-current'),
      ).toBe('page')
    })
  it('opens the Thai guide and returns to the preview', () => {
    mount()
    fireEvent.click(screen.getByTitle('คู่มือการใช้งาน'))
    expect(screen.getByText('เดินหน้า 1 รอบ')).toBeTruthy()
    fireEvent.click(screen.getByText('ตั้งค่าโลกและคืนค่าเริ่มต้น'))
    expect(screen.getByText('สุ่มค่าใหม่').closest('details')?.open).toBe(true)
    fireEvent.click(screen.getByRole('link', { name: 'ไปห้องจำลอง' }))
    expect(screen.getByText('โลกตัวอย่าง')).toBeTruthy()
  })
  it('disconnects resources on navigation and shutdown', () => {
    const view = mount()
    fireEvent.click(screen.getByTitle('ประวัติการทดลอง'))
    expect(disconnect).toHaveBeenCalled()
    view.unmount()
    expect(terminate).toHaveBeenCalled()
  })
  it('selects a shared organism and shows traits', () => {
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
    fireEvent.change(screen.getByLabelText('รูปแบบโลก'), { target: { value: 'การกลายพันธุ์สูง' } })
    fireEvent.click(screen.getByText('บันทึกฉบับร่าง'))
    expect(useDrafts.getState().items[0]).toMatchObject({
      name: 'การทดลอง ก',
      world: { mutation: 18 },
    })
    expect(localStorage.getItem('evolvia.drafts')).toContain('การทดลอง ก')
  })
  it('clamps numeric configuration and resets defaults', () => {
    mount()
    fireEvent.blur(screen.getByLabelText('ประชากรเริ่มต้น'), { target: { value: '999' } })
    expect(useWorld.getState().population).toBe(500)
    fireEvent.click(screen.getByText('คืนค่าเริ่มต้น'))
    expect(useWorld.getState()).toEqual(defaults)
  })
})
describe('preview protocol', () => {
  it('validates bounds and integer seeds', () => {
    expect(valid(defaults)).toBe(true)
    for (const change of [{ temperature: 61 }, { abundance: -1 }, { seed: 1.1 }, { mutation: NaN }])
      expect(valid({ ...defaults, ...change })).toBe(false)
  })
  it('initializes the versioned snapshot', () => {
    const replies = handle(initial, { version: 1, type: 'INIT' })
    expect(replies.map((r) => r.type)).toEqual(['READY', 'SNAPSHOT', 'METRICS', 'STATUS'])
    expect(replies[1]).toMatchObject({ version: 1, snapshot: { version: 1 } })
  })
  it('rejects invalid commands', () => {
    expect(handle(initial, { version: 1, type: 'SET_SPEED', speed: 10 })[0].type).toBe('ERROR')
    expect(
      handle(initial, { version: 1, type: 'UPDATE_CONFIG', config: { ...defaults, seed: -1 } })[0]
        .type,
    ).toBe('ERROR')
  })
  it('plays, pauses, steps and resets at the requested speed', () => {
    let state: SimulationStatus = initial
    function send(action: Action) {
      const response = handle(state, { version: 1, ...action })[0]
      if (response.type !== 'STATUS') throw Error('Missing status')
      state = response.status
      return state
    }
    expect(send({ type: 'START' }).playing).toBe(true)
    expect(send({ type: 'SET_SPEED', speed: 5 }).speed).toBe(5)
    expect(send({ type: 'PAUSE' }).playing).toBe(false)
    expect(send({ type: 'STEP' }).tick).toBe(1)
    expect(send({ type: 'RESET' })).toEqual({ ...initial, speed: 5 })
  })
})
