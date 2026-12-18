import { Runtime } from './protocol'
const runtime = new Runtime((reply) => self.postMessage(reply))
let timer: ReturnType<typeof setInterval> | undefined
let last = 0
function sync() {
  if (!runtime.status.playing) {
    clearInterval(timer)
    timer = undefined
    return
  }
  if (timer !== undefined) return
  last = performance.now()
  timer = setInterval(() => {
    const now = performance.now()
    try {
      runtime.advance(now - last)
    } catch {
      runtime.fail()
    }
    last = now
    if (!runtime.status.playing) sync()
  }, 10)
}
self.onmessage = ({ data }) => {
  try {
    runtime.handle(data)
  } catch {
    runtime.fail()
  }
  sync()
}
