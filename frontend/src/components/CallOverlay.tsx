import { useEffect, useRef } from 'react'
import { Phone, PhoneOff, Mic, MicOff, Video, VideoOff, Minimize2, Maximize2 } from 'lucide-react'
import { useCall } from '../contexts/CallContext'
import Avatar from './Avatar'
import useElapsedTime from '../hooks/useElapsedTime'

// Um <video> só toca se receber o MediaStream via propriedade — não dá para
// passar por atributo, então precisa de ref.
const StreamVideo: React.FC<{
  stream: MediaStream | null
  muted?: boolean
  className?: string
}> = ({ stream, muted = false, className = '' }) => {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) {
      ref.current.srcObject = stream
    }
  }, [stream])

  return <video ref={ref} autoPlay playsInline muted={muted} className={className} />
}

const CallOverlay = () => {
  const {
    status, kind, peer, localStream, remoteStream, minimized,
    micMuted, cameraOff, receiveOnly, acceptCall, declineCall, endCall,
    setMinimized, toggleMic, toggleCamera
  } = useCall()

  // O áudio remoto precisa de um elemento tocando mesmo em chamada de voz, onde
  // não há vídeo na tela.
  //
  // Só conta depois que a pessoa atende — "chamando" não é tempo de conversa.
  const elapsed = useElapsedTime(status === 'active')

  // `status` e `minimized` entram nas dependências porque o <audio> só existe
  // depois de atender: quem recebe a chamada tem o fluxo remoto chegando ainda
  // no estado "incoming", quando o elemento não está montado. Sem reexecutar o
  // efeito na montagem, o srcObject nunca era atribuído e a chamada de voz
  // ficava muda para quem atendeu.
  const audioRef = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    if (audioRef.current && audioRef.current.srcObject !== remoteStream) {
      audioRef.current.srcObject = remoteStream
    }
  }, [remoteStream, status, minimized])

  if (status === 'idle' || !peer) return null

  const isVideo = kind === 'video'

  // --- Chamada recebida: card no canto, sem tomar a tela ---
  if (status === 'incoming') {
    return (
      <div className="fixed bottom-4 right-4 z-[60] w-80 max-w-[calc(100vw-2rem)] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl shadow-lg p-4">
        <div className="flex items-center gap-3 mb-4">
          <Avatar name={peer.name} src={peer.avatar} size={48} />
          <div className="min-w-0">
            <p className="text-heading-xs text-gray-900 dark:text-gray-100 truncate">{peer.name}</p>
            <p className="text-body-sm text-gray-500 dark:text-gray-400">
              Chamada de {isVideo ? 'vídeo' : 'voz'}...
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={declineCall}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-red-600 text-white text-body-sm font-medium hover:bg-red-700"
          >
            <PhoneOff className="w-4 h-4" />
            Recusar
          </button>
          <button
            onClick={acceptCall}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-600 text-white text-body-sm font-medium hover:bg-green-700"
          >
            <Phone className="w-4 h-4" />
            Atender
          </button>
        </div>
      </div>
    )
  }

  const controls = (
    <div className="flex items-center justify-center gap-3">
      {!receiveOnly && (
      <button
        onClick={toggleMic}
        title={micMuted ? 'Ligar microfone' : 'Desligar microfone'}
        aria-label={micMuted ? 'Ligar microfone' : 'Desligar microfone'}
        className={`p-3 rounded-full ${
          micMuted ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-white/15 text-white hover:bg-white/25'
        }`}
      >
        {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
      </button>
      )}

      {isVideo && !receiveOnly && (
        <button
          onClick={toggleCamera}
          title={cameraOff ? 'Ligar câmera' : 'Desligar câmera'}
          aria-label={cameraOff ? 'Ligar câmera' : 'Desligar câmera'}
          className={`p-3 rounded-full ${
            cameraOff ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-white/15 text-white hover:bg-white/25'
          }`}
        >
          {cameraOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>
      )}

      <button
        onClick={endCall}
        title="Encerrar"
        aria-label="Encerrar chamada"
        className="p-3 rounded-full bg-red-600 text-white hover:bg-red-700"
      >
        <PhoneOff className="w-5 h-5" />
      </button>
    </div>
  )

  // --- Minimizada: fica no canto e a pessoa segue usando o app ---
  if (minimized) {
    return (
      <>
        <audio ref={audioRef} autoPlay />
        <div className="fixed bottom-4 right-4 z-[60] w-56 bg-gray-900 border border-gray-700 rounded-xl overflow-hidden shadow-lg">
          <button
            onClick={() => setMinimized(false)}
            title="Abrir chamada"
            className="block w-full text-left"
          >
            {isVideo && remoteStream ? (
              <StreamVideo stream={remoteStream} className="w-full h-32 object-cover bg-black" />
            ) : (
              <div className="h-32 flex items-center justify-center bg-gray-800">
                <Avatar name={peer.name} src={peer.avatar} size={56} />
              </div>
            )}

            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0">
                <span className="block text-body-sm text-white truncate">{peer.name}</span>
                {elapsed && (
                  <span className="block text-caption text-white/60 tabular-nums">{elapsed}</span>
                )}
              </span>
              <Maximize2 className="w-4 h-4 shrink-0 text-white/70" />
            </div>
          </button>

          <div className="px-3 pb-3">{controls}</div>
        </div>
      </>
    )
  }

  // --- Tela cheia ---
  return (
    <div className="fixed inset-0 z-[60] bg-gray-900 flex flex-col">
      <audio ref={audioRef} autoPlay />

      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar name={peer.name} src={peer.avatar} size={36} />
          <div className="min-w-0">
            <p className="text-body-sm font-medium text-white truncate">{peer.name}</p>
            <p className="text-caption text-white/60">
              {status === 'outgoing'
                ? 'Chamando...'
                : [
                    elapsed,
                    receiveOnly ? 'Só ouvindo — sem microfone' : `Chamada de ${isVideo ? 'vídeo' : 'voz'}`
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </p>
          </div>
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

      <div className="flex-1 relative min-h-0">
        {isVideo && remoteStream ? (
          <StreamVideo stream={remoteStream} className="w-full h-full object-contain bg-black" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-4">
            <Avatar name={peer.name} src={peer.avatar} size={112} />
            <p className="text-body-lg text-white">{peer.name}</p>
            {status === 'outgoing' ? (
              <p className="text-body-sm text-white/60">Chamando...</p>
            ) : (
              elapsed && <p className="text-heading-sm text-white/80 tabular-nums">{elapsed}</p>
            )}
          </div>
        )}

        {/* Autopreview sempre mudo: ouvir a própria voz causa eco. */}
        {isVideo && localStream && (
          <div className="absolute bottom-4 right-4 w-40 rounded-xl overflow-hidden border border-white/20">
            <StreamVideo stream={localStream} muted className="w-full h-full object-cover bg-black" />
          </div>
        )}
      </div>

      <div className="px-4 py-6">{controls}</div>
    </div>
  )
}

export default CallOverlay
