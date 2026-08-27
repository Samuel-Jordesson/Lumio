import { Image as ImageIcon, Video, Mic, FileText, Smile } from 'lucide-react'

export interface ReplyTarget {
  id: string
  content: string
  isSticker?: boolean
  mediaKind?: 'image' | 'video' | 'audio' | 'file' | 'sticker' | null
  author?: { id: string; name: string; username: string } | null
}

interface ReplyQuoteProps {
  reply: ReplyTarget
  /** Nome mostrado quando a mensagem citada é da própria pessoa. */
  meId?: string
  /** Dentro do balão azul da própria mensagem as cores precisam ser claras. */
  onOwnBubble?: boolean
  className?: string
}

const KIND_ICON = {
  image: ImageIcon,
  video: Video,
  audio: Mic,
  file: FileText,
  sticker: Smile
} as const

const KIND_LABEL = {
  image: 'Foto',
  video: 'Vídeo',
  audio: 'Áudio',
  file: 'Arquivo',
  sticker: 'Figurinha'
} as const

/**
 * Citação da mensagem respondida, no estilo do WhatsApp: barra colorida à
 * esquerda, nome de quem escreveu e um resumo do conteúdo.
 *
 * Quando a original não tinha texto — só foto, áudio ou figurinha — o resumo
 * mostra o tipo do anexo, senão a citação apareceria vazia.
 */
const ReplyQuote: React.FC<ReplyQuoteProps> = ({
  reply,
  meId,
  onOwnBubble = false,
  className = ''
}) => {
  const kind = reply.mediaKind || (reply.isSticker ? 'sticker' : null)
  const Icon = kind ? KIND_ICON[kind] : null

  const nome = reply.author
    ? reply.author.id === meId
      ? 'Você'
      : reply.author.name
    : 'Alguém'

  const resumo = reply.content?.trim() || (kind ? KIND_LABEL[kind] : 'Mensagem')

  const fundo = onOwnBubble ? 'bg-black/15' : 'bg-black/5 dark:bg-white/5'
  const barra = onOwnBubble ? 'bg-white/70' : 'bg-primary-500'
  const nomeCor = onOwnBubble ? 'text-white' : 'text-primary-600 dark:text-primary-400'
  const textoCor = onOwnBubble ? 'text-white/80' : 'text-gray-600 dark:text-gray-400'

  return (
    <div className={`flex gap-2 rounded-lg overflow-hidden ${fundo} ${className}`}>
      <span className={`w-1 shrink-0 ${barra}`} />

      <div className="min-w-0 py-1.5 pr-2">
        <p className={`text-caption font-medium ${nomeCor}`}>{nome}</p>
        <p className={`flex items-center gap-1 text-body-sm truncate ${textoCor}`}>
          {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
          <span className="truncate">{resumo}</span>
        </p>
      </div>
    </div>
  )
}

export default ReplyQuote
