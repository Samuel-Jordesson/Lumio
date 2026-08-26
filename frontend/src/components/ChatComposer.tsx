import { useState, useRef, useEffect } from 'react'
import { useQuery, useQueryClient } from 'react-query'
import { api } from '../services/api'
import { Plus, Send, Image as ImageIcon, Video, FileText, Mic, X, Smile, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'

interface Sticker {
  id: string
  image: string
}

interface ChatComposerProps {
  onSend: (payload: { content: string; image: File | null; stickerId?: string }) => Promise<void>
  placeholder?: string
  disabled?: boolean
  /** Notifica cada mudança no texto — usado pelo indicador de "digitando". */
  onDraftChange?: (value: string) => void
}

// Tipos de anexo do menu "+". Cada um filtra o seletor de arquivos e tem o
// próprio teto de tamanho, espelhando os limites do backend.
const MB = 1024 * 1024

const ATTACHMENTS = [
  { key: 'image', label: 'Imagem', icon: ImageIcon, accept: 'image/*', max: 10 * MB },
  { key: 'video', label: 'Vídeo', icon: Video, accept: 'video/*', max: 100 * MB },
  {
    key: 'file',
    label: 'Arquivo',
    icon: FileText,
    accept: '.pdf,.zip,.txt,.csv,.doc,.docx,.xls,.xlsx',
    max: 25 * MB
  },
  { key: 'audio', label: 'Áudio', icon: Mic, accept: 'audio/*', max: 25 * MB }
] as const

type Attachment = (typeof ATTACHMENTS)[number]

const ChatComposer: React.FC<ChatComposerProps> = ({
  onSend,
  placeholder = 'Escreva uma mensagem...',
  disabled = false,
  onDraftChange
}) => {
  const [content, setContent] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [accept, setAccept] = useState('image/*')
  const [limit, setLimit] = useState(10 * MB)
  const [isSending, setIsSending] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const [stickersOpen, setStickersOpen] = useState(false)
  const [isAddingSticker, setIsAddingSticker] = useState(false)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const stickerInputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const stickerRef = useRef<HTMLDivElement>(null)

  const queryClient = useQueryClient()

  // Só busca as figurinhas quando o painel abre pela primeira vez.
  const { data: stickers = [] } = useQuery<Sticker[]>(
    'stickers',
    async () => (await api.get('/stickers')).data,
    { enabled: stickersOpen }
  )

  const addSticker = async (file: File | null) => {
    if (!file) return

    setIsAddingSticker(true)
    try {
      const form = new FormData()
      form.append('image', file)
      await api.post('/stickers', form)
      await queryClient.invalidateQueries('stickers')
      toast.success('Figurinha adicionada!')
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível criar a figurinha.')
    } finally {
      setIsAddingSticker(false)
      if (stickerInputRef.current) stickerInputRef.current.value = ''
    }
  }

  const removeSticker = async (id: string) => {
    try {
      await api.delete(`/stickers/${id}`)
      await queryClient.invalidateQueries('stickers')
    } catch {
      toast.error('Não foi possível apagar a figurinha.')
    }
  }

  const sendSticker = async (sticker: Sticker) => {
    setStickersOpen(false)
    try {
      await onSend({ content: '', image: null, stickerId: sticker.id })
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível enviar a figurinha.')
    }
  }

  // Fecha o menu ao clicar fora ou apertar Esc.
  useEffect(() => {
    if (!menuOpen && !stickersOpen) return

    const onClickOutside = (event: MouseEvent) => {
      const target = event.target as Node
      if (menuRef.current && !menuRef.current.contains(target)) setMenuOpen(false)
      if (stickerRef.current && !stickerRef.current.contains(target)) setStickersOpen(false)
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      setStickersOpen(false)
    }

    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onEscape)
    }
  }, [menuOpen, stickersOpen])

  // A preview vive numa object URL, que precisa ser liberada.
  useEffect(() => {
    if (!image) {
      setPreview(null)
      return
    }

    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  const pickFile = (file: File | null) => {
    if (!file) return

    if (file.size > limit) {
      toast.error(`O arquivo pode ter no máximo ${Math.round(limit / MB)}MB.`)
      return
    }

    setImage(file)
  }

  const openPicker = (item: Attachment) => {
    setAccept(item.accept)
    setLimit(item.max)
    setMenuOpen(false)
    // Espera o `accept` novo chegar ao input antes de abrir o seletor.
    requestAnimationFrame(() => fileInputRef.current?.click())
  }

  const clearImage = () => {
    setImage(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const submit = async () => {
    const text = content.trim()
    if ((!text && !image) || isSending || disabled) return

    setIsSending(true)
    try {
      await onSend({ content: text, image })
      setContent('')
      onDraftChange?.('')
      clearImage()
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível enviar a mensagem.')
    } finally {
      setIsSending(false)
    }
  }

  const canSend = (content.trim().length > 0 || !!image) && !isSending && !disabled

  return (
    <div className="border-t border-gray-200 dark:border-gray-800">
      {image && (
        <div className="px-4 pt-3 flex items-center gap-2">
          {preview && image.type.startsWith('image/') ? (
            <img
              src={preview}
              alt="Imagem selecionada"
              className="h-20 w-20 object-cover rounded-xl border border-gray-200 dark:border-gray-800"
            />
          ) : (
            <div className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-800 text-body-sm text-gray-700 dark:text-gray-300 truncate max-w-xs">
              {image.name}
            </div>
          )}
          <button
            onClick={clearImage}
            title="Remover imagem"
            aria-label="Remover imagem"
            className="p-1 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="px-4 py-3 flex items-center gap-2">
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((open) => !open)}
            disabled={disabled}
            title="Anexar"
            aria-label="Anexar"
            aria-expanded={menuOpen}
            className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            <Plus className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute bottom-12 left-0 w-48 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl shadow-sm py-1 z-30">
              {ATTACHMENTS.map((item) => (
                <button
                  key={item.key}
                  onClick={() => openPicker(item)}
                  className="w-full flex items-center gap-3 px-3 py-2 text-left text-body-sm text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                  <span className="text-caption">{Math.round(item.max / MB)}MB</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />

        {/* Figurinhas */}
        <div className="relative" ref={stickerRef}>
          <button
            onClick={() => setStickersOpen((open) => !open)}
            disabled={disabled}
            title="Figurinhas"
            aria-label="Figurinhas"
            aria-expanded={stickersOpen}
            className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            <Smile className="w-5 h-5" />
          </button>

          {stickersOpen && (
            <div className="absolute bottom-12 left-0 w-72 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl shadow-sm p-3 z-30">
              <div className="flex items-center justify-between mb-2">
                <span className="text-body-sm font-medium text-gray-900 dark:text-gray-100">Figurinhas</span>
                <button
                  onClick={() => stickerInputRef.current?.click()}
                  disabled={isAddingSticker}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-caption text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  {isAddingSticker ? 'Enviando...' : 'Nova'}
                </button>
              </div>

              {stickers.length === 0 ? (
                <p className="py-6 text-center text-body-sm text-gray-500 dark:text-gray-400">
                  Você ainda não tem figurinhas. Toque em "Nova" e escolha uma imagem.
                </p>
              ) : (
                <div className="grid grid-cols-4 gap-2 max-h-56 overflow-y-auto">
                  {stickers.map((sticker) => (
                    <div key={sticker.id} className="relative group">
                      <button
                        onClick={() => sendSticker(sticker)}
                        title="Enviar figurinha"
                        className="w-full aspect-square rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 p-1"
                      >
                        <img
                          src={sticker.image}
                          alt="Figurinha"
                          className="w-full h-full object-contain"
                        />
                      </button>
                      <button
                        onClick={() => removeSticker(sticker.id)}
                        title="Apagar figurinha"
                        aria-label="Apagar figurinha"
                        className="absolute -top-1 -right-1 p-1 rounded-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-gray-400 dark:text-gray-500 hover:text-red-600 opacity-0 group-hover:opacity-100"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <input
          ref={stickerInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => addSticker(e.target.files?.[0] ?? null)}
        />

        <input
          type="text"
          value={content}
          onChange={(e) => {
            setContent(e.target.value)
            onDraftChange?.(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit()
          }}
          maxLength={500}
          disabled={disabled}
          placeholder={placeholder}
          className="flex-1 px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-800 rounded-xl placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:bg-white dark:focus:bg-gray-900 focus:border-gray-400 dark:focus:border-gray-500 disabled:opacity-50"
        />

        <button
          onClick={submit}
          disabled={!canSend}
          title="Enviar"
          aria-label="Enviar"
          className="p-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Send className="w-5 h-5" />
        </button>
      </div>
    </div>
  )
}

export default ChatComposer
