import { useEffect, useState } from 'react'
import { useQueryClient } from 'react-query'
import { X, Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../services/api'

interface MediaViewerProps {
  image: string
  /** Figurinha ganha o botão "Adicionar"; foto abre em tela cheia. */
  isSticker?: boolean
  /** Id da mensagem de origem, usado para copiar a figurinha. */
  messageId?: string
  scope?: 'global' | 'direct'
  onClose: () => void
}

const MediaViewer: React.FC<MediaViewerProps> = ({
  image,
  isSticker = false,
  messageId,
  scope,
  onClose
}) => {
  const [isAdding, setIsAdding] = useState(false)
  const queryClient = useQueryClient()

  // Fecha com Esc e trava a rolagem do fundo enquanto está aberto.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  const addSticker = async () => {
    if (!messageId || !scope) return

    setIsAdding(true)
    try {
      await api.post('/stickers/from-message', { messageId, scope })
      await queryClient.invalidateQueries('stickers')
      toast.success('Figurinha adicionada às suas!')
      onClose()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível adicionar a figurinha.')
    } finally {
      setIsAdding(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex flex-col items-center justify-center p-4"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        title="Fechar"
        aria-label="Fechar"
        className="absolute top-4 right-4 p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10"
      >
        <X className="w-6 h-6" />
      </button>

      {/* Para o clique no conteúdo de fechar junto com o fundo. */}
      <div className="flex flex-col items-center gap-4" onClick={(e) => e.stopPropagation()}>
        <img
          src={image}
          alt={isSticker ? 'Figurinha' : 'Imagem'}
          className={
            isSticker
              ? 'max-h-64 max-w-64 object-contain'
              : 'max-h-[85vh] max-w-[90vw] object-contain'
          }
        />

        {isSticker && messageId && (
          <button
            onClick={addSticker}
            disabled={isAdding}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 font-medium hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {isAdding ? 'Adicionando...' : 'Adicionar'}
          </button>
        )}
      </div>
    </div>
  )
}

export default MediaViewer
