import { handle, initial } from './protocol'
import type { SimulationCommand, SimulationResponse } from './contracts'
let status = initial
let timer: ReturnType<typeof setInterval> | undefined
function send(response: SimulationResponse) {
  self.postMessage(response)
}
self.onmessage = ({ data }: MessageEvent<SimulationCommand>) => {
  for (const reply of handle(status, data)) {
    if (reply.type === 'STATUS') {
      const changed = status.playing !== reply.status.playing || status.speed !== reply.status.speed
      status = reply.status
      if (changed) {
        clearInterval(timer)
        if (status.playing)
          timer = setInterval(() => {
            status = { ...status, tick: status.tick + 1 }
            send({ version: 1, type: 'STATUS', status })
          }, 1000 / status.speed)
      }
    }
    send(reply)
  }
}
