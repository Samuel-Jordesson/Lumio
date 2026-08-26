import { createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode } from 'react'
import toast from 'react-hot-toast'
import { useSocket } from './SocketContext'
import { useAuth } from './AuthContext'
import { acquireMedia, describeMedia } from '../utils/media'

export type CallKind = 'audio' | 'video'

// idle      — sem chamada
// outgoing  — liguei e estou esperando atender
// incoming  — estão me ligando
// active    — conectada
export type CallStatus = 'idle' | 'outgoing' | 'incoming' | 'active'

export interface CallPeer {
  id: string
  name: string
  username: string
  avatar?: string | null
}

interface CallContextType {
  status: CallStatus
  kind: CallKind
  peer: CallPeer | null
  localStream: MediaStream | null
  remoteStream: MediaStream | null
  minimized: boolean
  micMuted: boolean
  cameraOff: boolean
  receiveOnly: boolean
  startCall: (peer: CallPeer, kind: CallKind) => Promise<void>
  acceptCall: () => Promise<void>
  declineCall: () => void
  endCall: () => void
  setMinimized: (value: boolean) => void
  toggleMic: () => void
  toggleCamera: () => void
}

const CallContext = createContext<CallContextType | undefined>(undefined)

// STUN público descobre o IP externo de cada lado. Serve para a maioria das
// redes domésticas; atrás de NAT mais restritivo (algumas operadoras móveis e
// redes corporativas) seria preciso um servidor TURN, que retransmite a mídia.
const ICE_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
}

export const CallProvider = ({ children }: { children: ReactNode }) => {
  const { socket } = useSocket()
  const { user } = useAuth()

  const [status, setStatus] = useState<CallStatus>('idle')
  const [kind, setKind] = useState<CallKind>('audio')
  const [peer, setPeer] = useState<CallPeer | null>(null)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null)
  const [minimized, setMinimized] = useState(false)
  const [micMuted, setMicMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  // Chamada sem equipamento: só recebe áudio/vídeo do outro lado.
  const [receiveOnly, setReceiveOnly] = useState(false)

  // Refs porque os handlers do socket são registrados uma vez e precisam do
  // valor atual, não do capturado na criação.
  const pcRef = useRef<RTCPeerConnection | null>(null)
  const callIdRef = useRef<string | null>(null)
  const peerIdRef = useRef<string | null>(null)
  const localStreamRef = useRef<MediaStream | null>(null)
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null)
  // Candidatos que chegam antes da descrição remota precisam esperar; adicioná-los
  // cedo demais lança erro e derruba a conexão.
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([])

  const cleanup = useCallback(() => {
    pcRef.current?.close()
    pcRef.current = null

    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    localStreamRef.current = null

    callIdRef.current = null
    peerIdRef.current = null
    pendingOfferRef.current = null
    pendingCandidatesRef.current = []

    setLocalStream(null)
    setRemoteStream(null)
    setStatus('idle')
    setPeer(null)
    setMinimized(false)
    setMicMuted(false)
    setCameraOff(false)
    setReceiveOnly(false)
  }, [])

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection(ICE_SERVERS)

    pc.onicecandidate = (event) => {
      if (event.candidate && peerIdRef.current && callIdRef.current) {
        socket?.emit('call:ice', {
          callId: callIdRef.current,
          toUserId: peerIdRef.current,
          candidate: event.candidate.toJSON()
        })
      }
    }

    pc.ontrack = (event) => {
      setRemoteStream(event.streams[0])
    }

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        toast.error('A conexão da chamada caiu.')
        cleanup()
      }
    }

    pcRef.current = pc
    return pc
  }, [socket, cleanup])

  const getMedia = useCallback(async (callKind: CallKind) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error(
        window.isSecureContext
          ? 'Seu navegador não suporta chamadas.'
          : 'Chamadas exigem HTTPS. Abra o site por uma conexão segura.',
        { duration: 6000 }
      )
      return null
    }

    try {
      // Degradação progressiva: um computador com câmera mas sem microfone
      // ainda entra com vídeo, em vez de ficar sem nenhuma mídia.
      const media = await acquireMedia(callKind === 'video')

      if (!media) {
        toast.error('Nenhum microfone ou câmera encontrado neste dispositivo.', { duration: 6000 })
        return null
      }

      localStreamRef.current = media.stream
      setLocalStream(media.stream)
      setMicMuted(!media.hasAudio)

      const notice = describeMedia(media, callKind === 'video')
      if (notice) toast(notice, { duration: 6000 })

      // Sem faixa de vídeo a chamada é de voz, e o outro lado precisa saber.
      return { stream: media.stream, kind: (media.hasVideo ? callKind : 'audio') as CallKind }
    } catch (error: any) {
      if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
        toast.error(
          'Permissão negada. Clique no cadeado ao lado do endereço e libere microfone' +
            (callKind === 'video' ? ' e câmera.' : '.'),
          { duration: 8000 }
        )
      } else if (error?.name === 'NotReadableError') {
        toast.error('O microfone/câmera está sendo usado por outro programa.', { duration: 6000 })
      } else {
        toast.error('Não foi possível acessar o microfone/câmera.', { duration: 6000 })
      }
      return null
    }
  }, [])

  // Prepara a conexão quando não há microfone nem câmera: o WebRTC precisa
  // declarar que quer *receber* mídia, senão nenhuma faixa é negociada e a
  // chamada conecta muda dos dois lados.
  const addReceiveOnly = (pc: RTCPeerConnection, callKind: CallKind) => {
    pc.addTransceiver('audio', { direction: 'recvonly' })
    if (callKind === 'video') pc.addTransceiver('video', { direction: 'recvonly' })
  }

  const startCall = useCallback(async (target: CallPeer, callKind: CallKind) => {
    if (!socket || status !== 'idle') return

    const callId = `${user?.id}-${target.id}-${Date.now()}`
    callIdRef.current = callId
    peerIdRef.current = target.id

    setKind(callKind)
    setPeer(target)
    setStatus('outgoing')

    const media = await getMedia(callKind)
    const pc = createPeerConnection()

    if (media) {
      media.stream.getTracks().forEach((track) => pc.addTrack(track, media.stream))
    } else {
      // Sem equipamento: segue só ouvindo/assistindo em vez de cancelar.
      addReceiveOnly(pc, callKind)
      setReceiveOnly(true)
      toast('Sem microfone/câmera: você vai ouvir, mas não será ouvido.', { duration: 7000 })
    }

    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)

    // `media.kind` e não `callKind`: se a câmera falhou, o outro lado precisa
    // saber que a chamada é de voz.
    socket.emit('call:invite', {
      callId,
      toUserId: target.id,
      kind: media ? media.kind : callKind,
      offer
    })
  }, [socket, status, user?.id, getMedia, createPeerConnection, cleanup])

  const acceptCall = useCallback(async () => {
    const offer = pendingOfferRef.current
    if (!socket || !offer || !peerIdRef.current) return

    const media = await getMedia(kind)
    const pc = createPeerConnection()

    if (media) {
      media.stream.getTracks().forEach((track) => pc.addTrack(track, media.stream))
    } else {
      // Atender sem equipamento é melhor do que recusar: dá para ouvir o outro.
      addReceiveOnly(pc, kind)
      setReceiveOnly(true)
      toast('Sem microfone/câmera: você vai ouvir, mas não será ouvido.', { duration: 7000 })
    }

    await pc.setRemoteDescription(new RTCSessionDescription(offer))

    // Só agora os candidatos que chegaram antes podem ser aplicados.
    for (const candidate of pendingCandidatesRef.current) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
    }
    pendingCandidatesRef.current = []

    const answer = await pc.createAnswer()
    await pc.setLocalDescription(answer)

    socket.emit('call:accept', { callId: callIdRef.current, toUserId: peerIdRef.current, answer })
    setStatus('active')
  }, [socket, kind, getMedia, createPeerConnection, cleanup])

  const declineCall = useCallback(() => {
    socket?.emit('call:decline', { callId: callIdRef.current, toUserId: peerIdRef.current })
    cleanup()
  }, [socket, cleanup])

  const endCall = useCallback(() => {
    socket?.emit('call:end', { callId: callIdRef.current, toUserId: peerIdRef.current })
    cleanup()
  }, [socket, cleanup])

  const toggleMic = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    setMicMuted(!track.enabled)
  }, [])

  const toggleCamera = useCallback(() => {
    const track = localStreamRef.current?.getVideoTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    setCameraOff(!track.enabled)
  }, [])

  // Handlers de sinalização.
  useEffect(() => {
    if (!socket) return

    const onIncoming = ({ callId, kind: callKind, offer, from }: any) => {
      // Já em chamada: recusa automaticamente para o outro lado não ficar
      // esperando sem resposta.
      if (status !== 'idle') {
        socket.emit('call:decline', { callId, toUserId: from.id, reason: 'busy' })
        return
      }

      callIdRef.current = callId
      peerIdRef.current = from.id
      pendingOfferRef.current = offer
      setKind(callKind)
      setPeer(from)
      setStatus('incoming')
    }

    const onAccepted = async ({ callId, answer }: any) => {
      if (callId !== callIdRef.current || !pcRef.current) return
      await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer))

      for (const candidate of pendingCandidatesRef.current) {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
      }
      pendingCandidatesRef.current = []

      setStatus('active')
    }

    const onDeclined = ({ callId, reason }: any) => {
      if (callId !== callIdRef.current) return
      toast(reason === 'busy' ? 'A pessoa está em outra chamada.' : 'Chamada recusada.')
      cleanup()
    }

    const onIce = async ({ callId, candidate }: any) => {
      if (callId !== callIdRef.current) return

      const pc = pcRef.current
      if (!pc || !pc.remoteDescription) {
        pendingCandidatesRef.current.push(candidate)
        return
      }
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
    }

    const onEnded = ({ callId }: any) => {
      if (callId !== callIdRef.current) return
      toast('Chamada encerrada.')
      cleanup()
    }

    socket.on('call:incoming', onIncoming)
    socket.on('call:accepted', onAccepted)
    socket.on('call:declined', onDeclined)
    socket.on('call:ice', onIce)
    socket.on('call:ended', onEnded)

    return () => {
      socket.off('call:incoming', onIncoming)
      socket.off('call:accepted', onAccepted)
      socket.off('call:declined', onDeclined)
      socket.off('call:ice', onIce)
      socket.off('call:ended', onEnded)
    }
  }, [socket, status, cleanup])

  // Encerra a mídia se a aba for fechada no meio da chamada.
  useEffect(() => () => {
    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    pcRef.current?.close()
  }, [])

  return (
    <CallContext.Provider
      value={{
        status, kind, peer, localStream, remoteStream, minimized,
        micMuted, cameraOff, receiveOnly,
        startCall, acceptCall, declineCall, endCall,
        setMinimized, toggleMic, toggleCamera
      }}
    >
      {children}
    </CallContext.Provider>
  )
}

export const useCall = () => {
  const context = useContext(CallContext)
  if (!context) throw new Error('useCall precisa estar dentro de CallProvider')
  return context
}
