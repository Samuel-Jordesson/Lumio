import { useState } from 'react'
import { getImageUrl } from '../utils/imageUtils'

interface AvatarProps {
  name?: string
  src?: string | null
  /** Diâmetro em px. Combina com o tamanho da fonte da inicial. */
  size?: number
  className?: string
}

// Paleta de fundos para as iniciais. Todas escuras o bastante para texto branco
// passar em contraste AA.
const COLORS = [
  'bg-red-500',
  'bg-orange-500',
  'bg-amber-600',
  'bg-green-600',
  'bg-teal-600',
  'bg-sky-600',
  'bg-blue-600',
  'bg-indigo-600',
  'bg-violet-600',
  'bg-fuchsia-600',
  'bg-pink-600',
  'bg-rose-600'
]

// Hash estável: a mesma pessoa recebe sempre a mesma cor, em qualquer tela e
// entre sessões.
const colorFor = (seed: string): string => {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  return COLORS[Math.abs(hash) % COLORS.length]
}

const initialOf = (name?: string): string => {
  const trimmed = (name || '').trim()
  if (!trimmed) return '?'
  // Intl.Segmenter evita quebrar emoji e letras acentuadas compostas.
  return [...trimmed][0].toUpperCase()
}

/**
 * Avatar do usuário. Mostra a foto quando existe; caso contrário (ou se a
 * imagem falhar ao carregar) mostra a inicial do nome sobre uma cor derivada
 * do nome.
 *
 * Existe porque `/default-avatar.png` é um PNG transparente de 1x1, que
 * renderizava como imagem quebrada para quem não tem foto de perfil.
 */
const Avatar: React.FC<AvatarProps> = ({ name, src, size = 40, className = '' }) => {
  const [failed, setFailed] = useState(false)

  const resolved = src ? getImageUrl(src) : ''
  // O placeholder 1x1 antigo conta como "sem foto".
  const isPlaceholder = !resolved || resolved.includes('default-avatar')
  const showImage = !isPlaceholder && !failed

  const style = { width: size, height: size }

  if (showImage) {
    return (
      <img
        src={resolved}
        alt={name || 'Avatar'}
        style={style}
        onError={() => setFailed(true)}
        className={`rounded-full object-cover shrink-0 bg-gray-100 dark:bg-gray-800 ${className}`}
      />
    )
  }

  return (
    <div
      style={{ ...style, fontSize: Math.round(size * 0.42) }}
      aria-label={name || 'Avatar'}
      title={name}
      className={`rounded-full shrink-0 flex items-center justify-center font-semibold text-white select-none ${colorFor(name || '?')} ${className}`}
    >
      {initialOf(name)}
    </div>
  )
}

export default Avatar
