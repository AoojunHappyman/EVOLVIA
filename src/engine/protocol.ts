import {
  speeds,
  type SimulationCommand,
  type SimulationResponse,
  type SimulationStatus,
} from './contracts'
import { valid } from './config'
import { demo, metrics } from './demo'
export const initial: SimulationStatus = { version: 1, playing: false, speed: 1, tick: 0 }
export function handle(status: SimulationStatus, c: SimulationCommand): SimulationResponse[] {
  const error: SimulationResponse[] = [
    { version: 1, type: 'ERROR', message: 'Invalid preview command' },
  ]
  if (c?.version !== 1) return error
  const out: SimulationResponse[] = []
  switch (c.type) {
    case 'INIT':
      status = initial
      out.push(
        { version: 1, type: 'READY' },
        { version: 1, type: 'SNAPSHOT', snapshot: demo },
        { version: 1, type: 'METRICS', metrics },
      )
      break
    case 'RESET':
      status = { ...initial, speed: status.speed }
      break
    case 'START':
    case 'PAUSE':
      status = { ...status, playing: c.type === 'START' }
      break
    case 'STEP':
      status = { ...status, tick: status.tick + 1, playing: false }
      break
    case 'SET_SPEED':
      if (!speeds.includes(c.speed)) return error
      status = { ...status, speed: c.speed }
      break
    case 'UPDATE_CONFIG':
      if (!valid(c.config)) return error
      break
    default:
      return error
  }
  return [...out, { version: 1, type: 'STATUS', status }]
}
