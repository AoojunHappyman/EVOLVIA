import { Replay, trial, replayFrame } from './replay'
import type { Checkpoint } from '../storage/contracts'
import type { ExperimentConfig } from './contracts'

type Request =
  | { type: 'trial'; draft: ExperimentConfig; index: number }
  | { type: 'seek'; point?: Checkpoint; tick: number; save?: boolean }
let replay: Replay | undefined
self.onmessage = ({ data }: MessageEvent<Request>) => {
  try {
    if (data.type === 'trial') {
      const point = trial(data.draft, data.index, (tick) => self.postMessage({ tick }))
      self.postMessage({ point })
      return
    }
    if (data.point) replay = new Replay(data.point)
    const runtime = replay!.seek(data.tick, (tick) =>
      self.postMessage({ progress: tick, target: data.tick }),
    )
    if (data.save) self.postMessage({ point: runtime.checkpoint() })
    else
      self.postMessage({
        snapshot: replayFrame(runtime.engine!),
        temperature: runtime.engine!.config.temperature,
      })
  } catch {
    self.postMessage({ error: true })
  }
}
