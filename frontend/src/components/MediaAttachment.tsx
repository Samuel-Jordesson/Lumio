import { FileText, Download } from 'lucide-react'

export interface MediaItem {
  url: string
  kind: 'image' | 'video' | 'audio' | 'file'
  mimeType: string
  size: number
  name: string
}

// Os anexos ficam em disco no backend e são servidos por URL, então precisam do
// host da API na frente (o frontend roda em outra origem).
const API_ORIGIN = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export const mediaUrl = (url: string) =>
  url.startsWith('http') || url.startsWith('data:') ? url : `${API_ORIGIN}${url}`

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

interface MediaAttachmentProps {
  item: MediaItem
  onOpenImage?: (url: string) => void
  className?: string
  /** Numa grade de vários anexos, recortar em quadrado fica melhor; sozinho,
      o anexo respeita a proporção original. */
  cropToFit?: boolean
}

const MediaAttachment: React.FC<MediaAttachmentProps> = ({
  item,
  onOpenImage,
  className = '',
  cropToFit = false
}) => {
  const src = mediaUrl(item.url)

  if (item.kind === 'image') {
    return (
      <button
        onClick={() => onOpenImage?.(src)}
        className={`block ${className}`}
        title="Ver imagem"
      >
        <img
          src={src}
          alt={item.name}
          loading="lazy"
          className={
            cropToFit
              ? 'w-full h-40 object-cover rounded-xl border border-gray-200 dark:border-gray-800'
              // Sem largura fixa, a imagem assume a proporção real: uma foto em
              // pé fica alta e estreita, não esticada nem recortada.
              : 'max-h-[32rem] max-w-full rounded-xl border border-gray-200 dark:border-gray-800'
          }
        />
      </button>
    )
  }

  if (item.kind === 'video') {
    return (
      <video
        src={src}
        controls
        // `metadata` baixa só o cabeçalho para mostrar duração e primeiro frame;
        // o resto vem por Range quando a pessoa der play.
        preload="metadata"
        // Sem `w-full`: com largura forçada, um vídeo 9:16 era encaixotado numa
        // moldura larga e ganhava tarjas pretas nas laterais. Limitado só por
        // altura e largura máximas, o elemento assume a proporção do vídeo.
        className={`max-h-[32rem] max-w-full rounded-xl border border-gray-200 dark:border-gray-800 ${className}`}
      >
        Seu navegador não suporta vídeo.
      </video>
    )
  }

  if (item.kind === 'audio') {
    return (
      <audio src={src} controls preload="metadata" className={`w-full ${className}`}>
        Seu navegador não suporta áudio.
      </audio>
    )
  }

  return (
    <a
      href={src}
      download={item.name}
      className={`flex items-center gap-3 px-3 py-3 rounded-xl border border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800 ${className}`}
    >
      <FileText className="w-6 h-6 shrink-0 text-gray-500 dark:text-gray-400" />
      <span className="flex-1 min-w-0">
        <span className="block text-body-sm text-gray-900 dark:text-gray-100 truncate">{item.name}</span>
        <span className="block text-caption">{formatSize(item.size)}</span>
      </span>
      <Download className="w-4 h-4 shrink-0 text-gray-400 dark:text-gray-500" />
    </a>
  )
}

export default MediaAttachment
