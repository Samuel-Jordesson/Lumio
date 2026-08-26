import { createContext, useContext, useEffect, useRef, useState, useCallback, ReactNode } from 'react'
import toast from 'react-hot-toast'
import { useSocket } from './SocketContext'
import { acquireMedia, describeMedia } from '../utils/media'

export interface VoicePeer {
  id: string
  name: string
  username: string
  avatar?: string | null
}

export interface VoiceParticipant extends VoicePeer {
  stream: MediaStream | null
  micMuted: boolean
  cameraOff: boolean
  sharingScreen: boolean
}

interface VoiceRoomContextType {
  roomId: string | null
  roomName: string | null
  connected: boolean
  joining: boolean
  localStream: MediaStream | null
  participants: VoiceParticipant[]
  micMuted: boolean
  cameraOff: boolean
  sharingScreen: boolean
  minimized: boolean
  join: (roomId: string, roomName: string, withVideo: boolean) => Promise<void>
  leave: () => void
  toggleMic: () => void
  toggleCamera: () => void
  toggleScreenShare: () => Promise<void>
  setMinimized: (value: boolean) => void
}

const VoiceRoomContext = createContext<VoiceRoomContextType | undefined>(undefined)

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
}

export const VoiceRoomProvider = ({ children }: { children: ReactNode }) => {
  const { socket } = useSocket()

  const [roomId, setRoomId] = useState<string | null>(null)
  const [roomName, setRoomName] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [joining, setJoining] = useState(false)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [participants, setParticipants] = useState<VoiceParticipant[]>([])
  const [micMuted, setMicMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [sharingScreen, setSharingScreen] = useState(false)

  // Uma conexão por participante (malha).
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map())
  const localStreamRef = useRef<MediaStream | null>(null)
  const roomIdRef = useRef<string | null>(null)
  // Candidatos que chegam antes da descrição remota estar aplicada.
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map())
  // Guardados para poder voltar à câmera quando a transmissão parar.
  const screenStreamRef = useRef<MediaStream | null>(null)
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null)

  const upsertParticipant = useCallback((peer: VoicePeer, patch: Partial<VoiceParticipant> = {}) => {
    setParticipants((current) => {
      const existing = current.find((p) => p.id === peer.id)
      if (existing) {
        return current.map((p) => (p.id === peer.id ? { ...p, ...peer, ...patch } : p))
      }
      return [...current, { ...peer, stream: null, micMuted: false, cameraOff: false, sharingScreen: false, ...patch }]
    })
  }, [])

  const closePeer = useCallback((userId: string) => {
    peersRef.current.get(userId)?.close()
    peersRef.current.delete(userId)
    pendingIceRef.current.delete(userId)
    setParticipants((current) => current.filter((p) => p.id !== userId))
  }, [])

  const cleanup = useCallback(() => {
    peersRef.current.forEach((pc) => pc.close())
    peersRef.current.clear()
    pendingIceRef.current.clear()

    localStreamRef.current?.getTracks().forEach((track) => track.stop())
    localStreamRef.current = null
    screenStreamRef.current?.getTracks().forEach((track) => track.stop())
    screenStreamRef.current = null
    cameraTrackRef.current = null
    roomIdRef.current = null

    setLocalStream(null)
    setParticipants([])
    setConnected(false)
    setJoining(false)
    setRoomId(null)
    setRoomName(null)
    setMinimized(false)
    setMicMuted(false)
    setCameraOff(false)
    setSharingScreen(false)
  }, [])

  // Cria a conexão com um participante. `initiator` decide quem manda a oferta:
  // quem entra na sala oferece para quem já estava, evitando os dois lados
  // ofertarem ao mesmo tempo (glare).
  const createPeer = useCallback((peer: VoicePeer, initiator: boolean) => {
    const pc = new RTCPeerConnection(ICE_SERVERS)
    peersRef.current.set(peer.id, pc)

    localStreamRef.current?.getTracks().forEach((track) => {
      pc.addTrack(track, localStreamRef.current!)
    })

    if (!localStreamRef.current) {
      // Sem mídia local, ainda queremos receber a dos outros.
      pc.addTransceiver('audio', { direction: 'recvonly' })
    }

    // Garante um emissor de vídeo mesmo sem câmera. Sem ele, começar a
    // transmitir a tela exigiria renegociar a conexão com todo mundo; com ele,
    // basta trocar a faixa.
    if (!localStreamRef.current?.getVideoTracks().length) {
      pc.addTransceiver('video', { direction: 'sendrecv' })
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket?.emit('voice:ice', {
          roomId: roomIdRef.current,
          toUserId: peer.id,
          candidate: event.candidate.toJSON()
        })
      }
    }

    pc.ontrack = (event) => {
      upsertParticipant(peer, { stream: event.streams[0] })
    }

    if (initiator) {
      pc.onnegotiationneeded = async () => {
        try {
          const offer = await pc.createOffer()
          await pc.setLocalDescription(offer)
          socket?.emit('voice:offer', { roomId: roomIdRef.current, toUserId: peer.id, offer })
        } catch {
          // negociação falhou; o participante simplesmente não aparece
        }
      }
    }

    upsertParticipant(peer)
    return pc
  }, [socket, upsertParticipant])

  const join = useCallback(async (targetRoomId: string, targetRoomName: string, withVideo: boolean) => {
    if (!socket || connected || joining) return

    setJoining(true)
    setRoomId(targetRoomId)
    setRoomName(targetRoomName)
    roomIdRef.current = targetRoomId

    // Aproveita o que a máquina tiver: com câmera mas sem microfone, entra só
    // com vídeo em vez de ficar sem nada.
    try {
      const media = await acquireMedia(withVideo)

      if (media) {
        localStreamRef.current = media.stream
        setLocalStream(media.stream)
        // Sem faixa de áudio não há o que silenciar; o botão fica desabilitado.
        setMicMuted(!media.hasAudio)
        setCameraOff(withVideo && !media.hasVideo)
      }

      const notice = describeMedia(media, withVideo)
      if (notice) toast(notice, { duration: 6000 })
    } catch {
      toast.error(
        'Permissão negada. Clique no cadeado ao lado do endereço e libere microfone e câmera.',
        { duration: 8000 }
      )
    }

    socket.emit('voice:join', { roomId: targetRoomId })
    setConnected(true)
    setJoining(false)
  }, [socket, connected, joining])

  const leave = useCallback(() => {
    socket?.emit('voice:leave', { roomId: roomIdRef.current })
    cleanup()
  }, [socket, cleanup])

  const broadcastState = useCallback(
    (nextMic: boolean, nextCamera: boolean, nextScreen = false) => {
      socket?.emit('voice:state', {
        roomId: roomIdRef.current,
        micMuted: nextMic,
        cameraOff: nextCamera,
        sharingScreen: nextScreen
      })
    },
    [socket]
  )

  const toggleMic = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    setMicMuted(!track.enabled)
    broadcastState(!track.enabled, cameraOff, sharingScreen)
  }, [broadcastState, cameraOff, sharingScreen])

  const toggleCamera = useCallback(() => {
    const track = localStreamRef.current?.getVideoTracks()[0]
    if (!track) return
    track.enabled = !track.enabled
    setCameraOff(!track.enabled)
    broadcastState(micMuted, !track.enabled, sharingScreen)
  }, [broadcastState, micMuted, sharingScreen])

  // Troca a faixa de vídeo enviada a todos os participantes de uma vez.
  // `replaceTrack` não exige renegociar a conexão — a troca é imediata.
  const replaceVideoEverywhere = useCallback(async (track: MediaStreamTrack | null) => {
    await Promise.all(
      [...peersRef.current.values()].map((pc) => {
        // Um emissor sem faixa não revela o tipo por `sender.track`; o
        // transceiver sim, pelo lado que já está negociado.
        const transceiver = pc.getTransceivers().find(
          (t) => t.sender.track?.kind === 'video' || t.receiver.track?.kind === 'video'
        )
        return transceiver?.sender.replaceTrack(track).catch(() => {})
      })
    )
  }, [])

  const stopScreenShare = useCallback(async () => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop())
    screenStreamRef.current = null

    // Volta para a câmera, se havia uma.
    const camera = cameraTrackRef.current
    await replaceVideoEverywhere(camera)

    if (camera && localStreamRef.current) {
      const stream = new MediaStream([
        ...localStreamRef.current.getAudioTracks(),
        camera
      ])
      localStreamRef.current = stream
      setLocalStream(stream)
    }

    setSharingScreen(false)
    broadcastState(micMuted, cameraOff, false)
  }, [replaceVideoEverywhere, broadcastState, micMuted, cameraOff])

  const toggleScreenShare = useCallback(async () => {
    if (sharingScreen) {
      await stopScreenShare()
      return
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Seu navegador não permite transmitir a tela.', { duration: 6000 })
      return
    }

    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
      const track = screen.getVideoTracks()[0]
      if (!track) return

      screenStreamRef.current = screen
      // Guarda a câmera para restaurar quando a transmissão parar.
      cameraTrackRef.current = localStreamRef.current?.getVideoTracks()[0] || null

      await replaceVideoEverywhere(track)

      // A prévia local passa a mostrar a tela transmitida.
      const stream = new MediaStream([
        ...(localStreamRef.current?.getAudioTracks() || []),
        track
      ])
      localStreamRef.current = stream
      setLocalStream(stream)
      setSharingScreen(true)
      broadcastState(micMuted, cameraOff, true)

      // O navegador tem o próprio botão de parar; precisamos reagir a ele.
      track.onended = () => { stopScreenShare() }
    } catch (error: any) {
      // Cancelar o seletor de janela não é erro.
      if (error?.name !== 'NotAllowedError' && error?.name !== 'AbortError') {
        toast.error('Não foi possível transmitir a tela.', { duration: 6000 })
      }
    }
  }, [sharingScreen, stopScreenShare, replaceVideoEverywhere, broadcastState, micMuted, cameraOff])

  useEffect(() => {
    if (!socket) return

    // Lista de quem já estava: mandamos oferta para cada um.
    const onPeers = ({ roomId: id, peers }: { roomId: string; peers: VoicePeer[] }) => {
      if (id !== roomIdRef.current) return
      peers.forEach((peer) => createPeer(peer, true))
    }

    // Alguém entrou depois: quem chega é que oferece, então só preparamos a
    // conexão e esperamos a oferta.
    const onPeerJoined = ({ roomId: id, user }: { roomId: string; user: VoicePeer }) => {
      if (id !== roomIdRef.current) return
      if (!peersRef.current.has(user.id)) createPeer(user, false)
    }

    const onOffer = async ({ roomId: id, fromUserId, offer }: any) => {
      if (id !== roomIdRef.current) return

      const pc = peersRef.current.get(fromUserId)
      if (!pc) return

      await pc.setRemoteDescription(new RTCSessionDescription(offer))

      for (const candidate of pendingIceRef.current.get(fromUserId) || []) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
      }
      pendingIceRef.current.delete(fromUserId)

      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      socket.emit('voice:answer', { roomId: id, toUserId: fromUserId, answer })
    }

    const onAnswer = async ({ roomId: id, fromUserId, answer }: any) => {
      if (id !== roomIdRef.current) return

      const pc = peersRef.current.get(fromUserId)
      if (!pc) return

      await pc.setRemoteDescription(new RTCSessionDescription(answer))
      for (const candidate of pendingIceRef.current.get(fromUserId) || []) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
      }
      pendingIceRef.current.delete(fromUserId)
    }

    const onIce = async ({ roomId: id, fromUserId, candidate }: any) => {
      if (id !== roomIdRef.current) return

      const pc = peersRef.current.get(fromUserId)
      if (!pc || !pc.remoteDescription) {
        const list = pendingIceRef.current.get(fromUserId) || []
        list.push(candidate)
        pendingIceRef.current.set(fromUserId, list)
        return
      }
      await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {})
    }

    const onPeerLeft = ({ roomId: id, userId }: any) => {
      if (id !== roomIdRef.current) return
      closePeer(userId)
    }

    const onState = ({ roomId: id, userId, micMuted: m, cameraOff: c, sharingScreen: sh }: any) => {
      if (id !== roomIdRef.current) return
      setParticipants((current) =>
        current.map((p) =>
          p.id === userId ? { ...p, micMuted: m, cameraOff: c, sharingScreen: !!sh } : p
        )
      )
    }

    const onFull = ({ max }: any) => {
      toast.error(`A chamada está cheia (máximo ${max} pessoas).`)
      cleanup()
    }

    socket.on('voice:peers', onPeers)
    socket.on('voice:peer-joined', onPeerJoined)
    socket.on('voice:offer', onOffer)
    socket.on('voice:answer', onAnswer)
    socket.on('voice:ice', onIce)
    socket.on('voice:peer-left', onPeerLeft)
    socket.on('voice:state', onState)
    socket.on('voice:full', onFull)

    return () => {
      socket.off('voice:peers', onPeers)
      socket.off('voice:peer-joined', onPeerJoined)
      socket.off('voice:offer', onOffer)
      socket.off('voice:answer', onAnswer)
      socket.off('voice:ice', onIce)
      socket.off('voice:peer-left', onPeerLeft)
      socket.off('voice:state', onState)
      socket.off('voice:full', onFull)
    }
  }, [socket, createPeer, closePeer, cleanup])

  useEffect(() => () => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop())
    peersRef.current.forEach((pc) => pc.close())
  }, [])

  return (
    <VoiceRoomContext.Provider
      value={{
        roomId, roomName, connected, joining, localStream, participants,
        micMuted, cameraOff, sharingScreen, minimized,
        join, leave, toggleMic, toggleCamera, toggleScreenShare, setMinimized
      }}
    >
      {children}
    </VoiceRoomContext.Provider>
  )
}

export const useVoiceRoom = () => {
  const context = useContext(VoiceRoomContext)
  if (!context) throw new Error('useVoiceRoom precisa estar dentro de VoiceRoomProvider')
  return context
}
