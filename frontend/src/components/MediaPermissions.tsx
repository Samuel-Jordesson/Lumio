import { useState, useEffect, useCallback } from 'react'
import { Mic, Video, Check, X, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'

type PermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported'

interface DeviceCounts {
  microphones: number
  cameras: number
}

const MediaPermissions = () => {
  const [mic, setMic] = useState<PermissionState>('prompt')
  const [camera, setCamera] = useState<PermissionState>('prompt')
  const [devices, setDevices] = useState<DeviceCounts>({ microphones: 0, cameras: 0 })
  const [isAsking, setIsAsking] = useState(false)

  const secure = typeof window !== 'undefined' && window.isSecureContext
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

  const refresh = useCallback(async () => {
    // A Permissions API para câmera/microfone não existe em todos os
    // navegadores (Firefox, por exemplo); nesses casos só dá para descobrir o
    // estado tentando de fato.
    const read = async (name: 'microphone' | 'camera'): Promise<PermissionState> => {
      try {
        const result = await navigator.permissions.query({ name: name as PermissionName })
        return result.state as PermissionState
      } catch {
        return 'unsupported'
      }
    }

    setMic(await read('microphone'))
    setCamera(await read('camera'))

    try {
      const list = await navigator.mediaDevices.enumerateDevices()
      setDevices({
        microphones: list.filter((d) => d.kind === 'audioinput').length,
        cameras: list.filter((d) => d.kind === 'videoinput').length
      })
    } catch {
      setDevices({ microphones: 0, cameras: 0 })
    }
  }, [])

  useEffect(() => {
    if (supported) refresh()
  }, [supported, refresh])

  const ask = async () => {
    setIsAsking(true)
    try {
      // Pedir os dois de uma vez falha inteiro se faltar um deles, então pedimos
      // separadamente: quem só tem microfone ainda consegue liberá-lo.
      let granted = 0

      for (const constraints of [{ audio: true }, { video: true }]) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(constraints)
          // Solta o dispositivo na hora: aqui só queremos a permissão, e manter
          // o stream aberto deixaria a luz da câmera acesa.
          stream.getTracks().forEach((track) => track.stop())
          granted += 1
        } catch {
          // segue para o próximo
        }
      }

      await refresh()

      if (granted === 0) {
        toast.error('Nenhuma permissão concedida. Verifique o cadeado ao lado do endereço.', {
          duration: 7000
        })
      } else {
        toast.success(granted === 2 ? 'Microfone e câmera liberados!' : 'Permissão concedida.')
      }
    } finally {
      setIsAsking(false)
    }
  }

  const Row: React.FC<{ label: string; icon: typeof Mic; state: PermissionState; count: number }> = ({
    label, icon: Icon, state, count
  }) => {
    const badge =
      state === 'granted'
        ? { text: 'Liberado', className: 'text-green-600', Sign: Check }
        : state === 'denied'
          ? { text: 'Bloqueado', className: 'text-red-600', Sign: X }
          : { text: 'Não solicitado', className: 'text-yellow-600', Sign: AlertTriangle }

    return (
      <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-xl">
        <div className="flex items-center gap-3 min-w-0">
          <Icon className="w-5 h-5 shrink-0 text-gray-500 dark:text-gray-400" />
          <div className="min-w-0">
            <p className="text-body-sm text-gray-900 dark:text-gray-100">{label}</p>
            <p className="text-caption">
              {count === 0 ? 'Nenhum detectado' : `${count} detectado${count > 1 ? 's' : ''}`}
            </p>
          </div>
        </div>

        <span className={`flex items-center gap-1 text-body-sm ${badge.className}`}>
          <badge.Sign className="w-4 h-4" />
          {badge.text}
        </span>
      </div>
    )
  }

  if (!supported) {
    return (
      <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-xl">
        <p className="text-body-sm text-yellow-800">
          {secure
            ? 'Seu navegador não suporta chamadas.'
            : 'Chamadas exigem HTTPS. Abra o Lumio por uma conexão segura para liberar microfone e câmera.'}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <Row label="Microfone" icon={Mic} state={mic} count={devices.microphones} />
      <Row label="Câmera" icon={Video} state={camera} count={devices.cameras} />

      <button
        onClick={ask}
        disabled={isAsking}
        className="w-full py-2.5 rounded-xl bg-primary-600 text-white text-body-sm font-medium hover:bg-primary-700 disabled:opacity-50"
      >
        {isAsking ? 'Pedindo permissão...' : 'Permitir microfone e câmera'}
      </button>

      {(mic === 'denied' || camera === 'denied') && (
        <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-xl">
          <p className="text-body-sm text-yellow-800">
            <strong>Bloqueado antes:</strong> o navegador guarda essa decisão e não pergunta de
            novo. Clique no cadeado ao lado do endereço, mude Câmera e Microfone para "Permitir" e
            recarregue a página.
          </p>
        </div>
      )}

      <p className="text-caption">
        Você pode participar de chamadas mesmo sem microfone ou câmera — vai ouvir e ver a outra
        pessoa, sem ser ouvido.
      </p>
    </div>
  )
}

export default MediaPermissions
