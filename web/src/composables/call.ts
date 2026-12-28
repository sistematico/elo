import { reactive, shallowRef, watch } from 'vue'
import type { CallKind, Contact, EloEvent } from '../../../shared/types.ts'
import { release } from '../lib/media.ts'
import { person, send, state } from './elo.ts'
import { note } from './notice.ts'
import { stopRecording } from './recorder.ts'

interface Call {
  id: number
  video: boolean
  key: string
  offer?: RTCSessionDescriptionInit
  pc: RTCPeerConnection
  timer: ReturnType<typeof setTimeout>
}
interface Signal {
  key: string
  video: boolean
  data?: RTCSessionDescriptionInit
}

export const callView = reactive({
  open: false, status: '', video: false, canAccept: false, connected: false, person: undefined as Contact | undefined,
})
export const localStream = shallowRef<MediaStream>()
export const remoteStream = shallowRef<MediaStream>()
let call: Call | undefined

export const inCall = () => call !== undefined

const signal = (c: Call, kind: CallKind, data?: RTCSessionDescriptionInit | null) =>
  send(c.id, kind, JSON.stringify({ key: c.key, video: c.video, data }))

export function endCall(tell = true) {
  if (!call) return
  const c = call
  call = undefined
  clearTimeout(c.timer)
  if (tell) signal(c, 'end')
  c.pc.close()
  release(localStream.value)
  localStream.value = remoteStream.value = undefined
  callView.open = false
}

function begin(id: number, video: boolean, key: string = crypto.randomUUID(), offer?: RTCSessionDescriptionInit) {
  stopRecording(false)
  const pc = new RTCPeerConnection()
  const timer = setTimeout(() => {
    endCall()
    note('Chamada sem conexão.')
  }, 40000)
  const c: Call = { id, video, key, offer, pc, timer }
  call = c
  Object.assign(callView, {
    open: true, video, canAccept: !!offer, connected: false, person: person(id),
    status: offer ? `Chamada de ${video ? 'vídeo' : 'áudio'} recebida` : 'Ligando…',
  })
  pc.ontrack = event => { remoteStream.value = event.streams[0] }
  pc.onconnectionstatechange = () => {
    if (call !== c) return
    if (pc.connectionState === 'connected') {
      clearTimeout(timer)
      callView.connected = true
      callView.status = 'Em chamada'
    }
    if (pc.connectionState === 'failed') endCall()
  }
  if (!offer) connect(c)
}

async function connect(c: Call) {
  if (callView.canAccept) callView.status = 'Conectando…'
  callView.canAccept = false
  const { pc } = c
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: c.video })
    if (call !== c) return release(stream)
    localStream.value = stream
    for (const track of stream.getTracks()) pc.addTrack(track, stream)
    if (c.offer) await pc.setRemoteDescription(c.offer)
    await pc.setLocalDescription()
    // Envia todos os candidatos de uma vez, com limite de espera.
    if (pc.iceGatheringState !== 'complete') await new Promise<void>(resolve => {
      pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') resolve() }
      setTimeout(resolve, 3500)
    })
    if (call === c && pc.localDescription) await signal(c, c.offer ? 'answer' : 'offer', pc.localDescription)
  } catch {
    if (call !== c) return
    endCall()
    note('Confira a conexão e as permissões de câmera e microfone.')
  }
}

export const acceptCall = () => { if (call) connect(call) }

export function startCall(id: number, video: boolean) {
  if (person(id)?.online) begin(id, video)
  else note('A pessoa precisa estar com o Elo aberto para atender.')
}

export async function receiveSignal(event: EloEvent) {
  const { key, video, data } = JSON.parse(event.body) as Signal
  if (event.kind === 'offer' && !call && typeof video === 'boolean' && data?.type === 'offer') begin(event.sender, video, key, data)
  else if (call?.key === key && call.id === event.sender) {
    if (event.kind === 'end') endCall(false)
    if (event.kind === 'answer' && data) await call.pc.setRemoteDescription(data)
  }
}

// Quem foi bloqueado ou removido deixa a chamada.
watch(() => state.people, () => { if (call && !person(call.id)) endCall(false) })
