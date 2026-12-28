import { ref } from 'vue'
import { release } from '../lib/media.ts'
import { inCall } from './call.ts'
import { send, state } from './elo.ts'
import { note } from './notice.ts'

const LIMIT_MS = 60000
export const recording = ref(false)
/** Segundos gravados até agora. */
export const recorded = ref(0)
let clock: ReturnType<typeof setInterval> | undefined
let current: { recorder: MediaRecorder; stream: MediaStream; timer: ReturnType<typeof setTimeout>; save: boolean } | undefined

export function stopRecording(save: boolean) {
  if (!current) return
  const { recorder, stream, timer } = current
  current.save = save
  current = undefined
  recording.value = false
  clearTimeout(timer)
  clearInterval(clock)
  recorder.stop()
  release(stream)
}

export async function startRecording(to: number) {
  let stream: MediaStream | undefined
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    // A pessoa pode ter trocado de conversa enquanto autorizava o microfone.
    if (state.peer !== to || current || inCall()) return release(stream)
    const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 48000 })
    const chunks: Blob[] = []
    const session = { recorder, stream, save: false, timer: setTimeout(() => stopRecording(true), LIMIT_MS) }
    recorder.ondataavailable = event => chunks.push(event.data)
    recorder.onstop = () => {
      if (!session.save) return
      const reader = new FileReader()
      reader.onload = () => send(to, 'audio', String(reader.result))
      reader.readAsDataURL(new Blob(chunks, { type: recorder.mimeType.split(';')[0] }))
    }
    recorder.start()
    current = session
    recording.value = true
    const started = Date.now()
    recorded.value = 0
    clock = setInterval(() => { recorded.value = Math.floor((Date.now() - started) / 1000) }, 250)
  } catch {
    release(stream)
    note('Confira a permissão do microfone.')
  }
}
