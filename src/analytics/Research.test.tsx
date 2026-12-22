import { it, expect, vi } from 'vitest'
import { render, fireEvent, screen, cleanup } from '@testing-library/react'
import Research from './Research'
import { useStudy } from '../state'
import { defaults } from '../engine/config'
it('cancels analysis on filter change and ignores a late reply', () => {
  const terminate = vi.fn(),
    postMessage = vi.fn()
  const port = {
    terminate,
    postMessage,
    onmessage: undefined as undefined | ((e: unknown) => void),
  }
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        return port
      }
    },
  )
  try {
    useStudy.setState({
      archive: [
        {
          config: defaults,
          tick: 0,
          food: [],
          rows: [],
          history: [],
          markers: [],
          run: 2,
          version: 4,
          deaths: 0,
        },
      ],
    })
    render(<Research />)
    fireEvent.click(screen.getByText('คำนวณผล'))
    expect(postMessage.mock.calls[0][0].data.version).toBe(4)
    fireEvent.change(screen.getByLabelText('สถานะ'), { target: { value: 'dead' } })
    expect(terminate).toHaveBeenCalledOnce()
    port.onmessage?.({ data: { id: 4, error: 'stale' } })
    expect(screen.queryByText(/stale/)).toBeNull()
    fireEvent.click(screen.getByText('ทดลองจับคู่'))
    fireEvent.click(screen.getByText('เริ่มเปรียบเทียบ'))
    expect(postMessage.mock.calls[1][0].filters.status).toBe('dead')
    fireEvent.click(screen.getByText(/ยกเลิก/))
    expect(terminate).toHaveBeenCalledTimes(2)
  } finally {
    cleanup()
    vi.unstubAllGlobals()
    useStudy.setState({ archive: [] })
  }
})
