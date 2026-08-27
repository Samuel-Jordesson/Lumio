import { useEffect, useRef, useState, useLayoutEffect } from 'react'
import { Mic, MicOff, Video, VideoOff, PhoneOff, Minimize2, Maximize2, ScreenShare, ScreenShareOff } from 'lucide-react'
import { useVoiceRoom, VoiceParticipant } from '../contexts/VoiceRoomContext'
import { useAuth } from '../contexts/AuthContext'
import Avatar from './Avatar'
import useElapsedTime from '../hooks/useElapsedTime'

const TILE_ASPECT = 16 / 9

/**
 * Descobre quantas colunas deixam os quadros maiores no espaço disponível.
 *
 * Em vez de fixar "3 colunas", testa cada quantidade possível e escolhe a que
 * resulta na maior área por quadro. Assim 1 pessoa ocupa a tela toda, 2 ficam
 * lado a lado, 4 formam 2x2, e assim por diante — inclusive reagindo ao formato
 * da janela: a mesma quantidade de gente rende arranjos diferentes numa tela
 * larga e numa estreita.
 */
const bestGrid = (count: number, width: number, height: number) => {
  if (count <= 1) return { cols: 1, rows: 1 }

  let best = { cols: 1, rows: count, area: 0 }

  for (let cols = 1; cols <= count; cols += 1) {
    const rows = Math.ceil(count / cols)
    const cellWidth = width / cols
    const cellHeight = height / rows

    // Maior quadro 16:9 que cabe nesta célula.
    const tileWidth = Math.min(cellWidth, cellHeight * TILE_ASPECT)
    const area = tileWidth * (tileWidth / TILE_ASPECT)

    if (area > best.area) best = { cols, rows, area }
  }

  return { cols: best.cols, rows: best.rows }
}

// Cada participante tem seu próprio <video>; o stream entra por propriedade.
const Tile: React.FC<{
  name: string
  avatar?: string | null
  stream: MediaStream | null
  muted?: boolean
  micMuted?: boolean
  sharingScreen?: boolean
  label?: string
}> = ({ name, avatar, stream, muted = false, micMuted = false, sharingScreen = false, label }) => {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) {
      ref.current.srcObject = stream
    }
  }, [stream])

  const hasVideo = !!stream && stream.getVideoTracks().some((t) => t.enabled)

  return (
    <div className="relative w-full h-full min-h-0 rounded-xl overflow-hidden bg-gray-800 flex items-center justify-center">
      {/* O elemento fica montado sempre: remover e recriar ao ligar/desligar a
          câmera derrubaria a reprodução do áudio junto. */}
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        className={`w-full h-full ${
          // Cortar uma tela transmitida esconderia justamente o conteúdo;
          // a câmera, ao contrário, fica melhor preenchendo o quadro.
          sharingScreen ? 'object-contain' : 'object-cover'
        } ${hasVideo ? '' : 'hidden'}`}
      />

      {!hasVideo && <Avatar name={name} src={avatar} size={64} />}

      <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1">
        <span className="px-2 py-0.5 rounded-lg bg-black/60 text-white text-caption truncate">
          {label || name}
        </span>
        {sharingScreen && (
          <span className="px-2 py-0.5 rounded-lg bg-black/60 text-white text-caption whitespace-nowrap">
            transmitindo a tela
          </span>
        )}
        {micMuted && (
          <span className="p-1 rounded-lg bg-black/60">
            <MicOff className="w-3 h-3 text-red-400" />
          </span>
        )}
      </div>
    </div>
  )
}

const VoiceRoomPanel = () => {
  const {
    roomName, connected, participants, localStream,
    micMuted, cameraOff, sharingScreen, minimized,
    leave, toggleMic, toggleCamera, toggleScreenShare, setMinimized
  } = useVoiceRoom()
  const { user } = useAuth()

  // Tempo desde que entrou na sala.
  const elapsed = useElapsedTime(connected)

  // Mede o espaço da grade para recalcular o arranjo quando a janela muda.
  const gridRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const element = gridRef.current
    if (!element) return

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width, height })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [connected, minimized])

  if (!connected) return null

  // Praticamente nenhum navegador de celular expõe getDisplayMedia.
  const canShareScreen = !!navigator.mediaDevices?.getDisplayMedia

  const controls = (
    <div className="flex items-center justify-center gap-2">
      <button
        onClick={toggleMic}
        disabled={!localStream}
        title={micMuted ? 'Ligar microfone' : 'Desligar microfone'}
        aria-label={micMuted ? 'Ligar microfone' : 'Desligar microfone'}
        className={`p-3 rounded-full disabled:opacity-40 ${
          micMuted ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-white/15 text-white hover:bg-white/25'
        }`}
      >
        {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
      </button>

      <button
        onClick={toggleCamera}
        disabled={!localStream?.getVideoTracks().length}
        title={cameraOff ? 'Ligar câmera' : 'Desligar câmera'}
        aria-label={cameraOff ? 'Ligar câmera' : 'Desligar câmera'}
        className={`p-3 rounded-full disabled:opacity-40 ${
          cameraOff ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-white/15 text-white hover:bg-white/25'
        }`}
      >
        {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
      </button>

      <button
        onClick={toggleScreenShare}
        disabled={!canShareScreen}
        title={
          canShareScreen
            ? sharingScreen ? 'Parar de transmitir a tela' : 'Transmitir minha tela'
            : 'Seu navegador não permite transmitir a tela'
        }
        aria-label={sharingScreen ? 'Parar de transmitir a tela' : 'Transmitir minha tela'}
        className={`p-3 rounded-full disabled:opacity-40 ${
          sharingScreen
            ? 'bg-primary-600 text-white hover:bg-primary-700'
            : 'bg-white/15 text-white hover:bg-white/25'
        }`}
      >
        {sharingScreen ? <ScreenShareOff className="w-5 h-5" /> : <ScreenShare className="w-5 h-5" />}
      </button>

      <button
        onClick={leave}
        title="Sair da chamada"
        aria-label="Sair da chamada"
        className="p-3 rounded-full bg-red-600 text-white hover:bg-red-700"
      >
        <PhoneOff className="w-5 h-5" />
      </button>
    </div>
  )

  const total = participants.length + 1
  const layout = bestGrid(total, size.width, size.height)

  if (minimized) {
    return (
      <div className="fixed bottom-4 right-4 z-[60] w-56 bg-gray-900 border border-gray-700 rounded-xl overflow-hidden shadow-lg">
        <button
          onClick={() => setMinimized(false)}
          title="Abrir chamada"
          className="w-full flex items-center justify-between gap-2 px-3 py-3 text-left"
        >
          <span className="min-w-0">
            <span className="block text-body-sm text-white truncate">{roomName}</span>
            <span className="block text-caption text-white/60 tabular-nums">
              {[elapsed, `${total} ${total === 1 ? 'pessoa' : 'pessoas'}`].filter(Boolean).join(' · ')}
            </span>
          </span>
          <Maximize2 className="w-4 h-4 shrink-0 text-white/70" />
        </button>

        {/* Sem vídeo visível, o áudio ainda precisa de um elemento tocando. */}
        <div className="hidden">
          {participants.map((p) => (
            <Tile key={p.id} name={p.name} avatar={p.avatar} stream={p.stream} />
          ))}
        </div>

        <div className="px-3 pb-3">{controls}</div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-[60] bg-gray-900 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="min-w-0">
          <p className="text-body-sm font-medium text-white truncate">{roomName}</p>
          <p className="text-caption text-white/60 tabular-nums">
            {[
              elapsed,
              `${total} ${total === 1 ? 'pessoa na chamada' : 'pessoas na chamada'}`
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>

        <button
          onClick={() => setMinimized(true)}
          title="Minimizar"
          aria-label="Minimizar chamada"
          className="p-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10"
        >
          <Minimize2 className="w-5 h-5" />
        </button>
      </div>

      <div ref={gridRef} className="flex-1 px-4 pb-2 min-h-0">
        <div
          className="grid gap-3 w-full h-full"
          style={{
            gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`
          }}
        >
          {/* O próprio sempre mudo: ouvir a própria voz causa eco. */}
          <Tile
            name={user?.name || 'Você'}
            avatar={user?.avatar}
            stream={localStream}
            muted
            micMuted={micMuted}
            sharingScreen={sharingScreen}
            label="Você"
          />

          {participants.map((p: VoiceParticipant) => (
            <Tile
              key={p.id}
              name={p.name}
              avatar={p.avatar}
              stream={p.stream}
              micMuted={p.micMuted}
              sharingScreen={p.sharingScreen}
            />
          ))}
        </div>
      </div>

      <div className="px-4 py-6">{controls}</div>
    </div>
  )
}

export default VoiceRoomPanel
