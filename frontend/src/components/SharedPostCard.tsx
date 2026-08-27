import { Link } from 'react-router-dom'
import { Share2 } from 'lucide-react'
import Avatar from './Avatar'
import LevelBadge from './LevelBadge'
import RichText from './RichText'
import PostMedia from './PostMedia'
import type { MediaItem } from './MediaAttachment'

export interface SharedPost {
  id?: string
  content?: string
  media?: MediaItem[]
  createdAt?: string
  author?: {
    id: string
    name: string
    username: string
    avatar?: string | null
    xp?: number
  }
}

export interface Sharer {
  name: string
  username: string
  avatar?: string | null
}

interface SharedPostCardProps {
  post: SharedPost
  /** Quem enviou a publicação no chat — nem sempre é quem publicou. */
  sharedBy?: Sharer | null
  /** Se quem compartilhou é a própria pessoa que está vendo. */
  sharedByMe?: boolean
}

/**
 * Publicação compartilhada, exibida como card dentro da mensagem.
 *
 * O conteúdo é lido da publicação no momento da consulta, não copiado para
 * dentro da mensagem: se o autor editar o post, o card acompanha.
 *
 * As cores são sempre as do card, e não herdadas do balão da mensagem: um
 * compartilhamento chega sem texto, e nesse caso o balão fica transparente —
 * um card que dependesse dele ficaria sem fundo nenhum.
 */
const SharedPostCard: React.FC<SharedPostCardProps> = ({
  post,
  sharedBy = null,
  sharedByMe = false
}) => {
  // Rodapé com quem mandou a publicação no chat. Em sala com várias pessoas é
  // a única forma de saber quem compartilhou, já que o card mostra o autor do
  // post — que costuma ser outra pessoa.
  const footer = sharedBy ? (
    <div className="flex items-center gap-1.5 px-3 py-2 border-t border-gray-200 dark:border-gray-700">
      <Share2 className="w-3.5 h-3.5 shrink-0 text-gray-400 dark:text-gray-500" />
      {sharedByMe ? (
        <span className="text-caption">Você compartilhou</span>
      ) : (
        <>
          <Avatar name={sharedBy.name} src={sharedBy.avatar} size={16} />
          <span className="text-caption truncate">
            Compartilhado por @{sharedBy.username}
          </span>
        </>
      )}
    </div>
  ) : (
    <div className="px-3 py-2 border-t border-gray-200 dark:border-gray-700">
      <span className="text-caption">Publicação compartilhada</span>
    </div>
  )

  if (!post.author) {
    return (
      <div className="text-left rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden max-w-xs">
        <p className="px-3 py-2.5 text-body-sm text-gray-500 dark:text-gray-400">
          Esta publicação foi removida.
        </p>
        {footer}
      </div>
    )
  }

  const author = post.author

  return (
    <div className="text-left rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden max-w-xs">
      <div className="flex items-center gap-2 px-3 pt-2.5">
        <Avatar name={author.name} src={author.avatar} size={28} />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {/* O clique não deve abrir a mídia nem a mensagem em volta. */}
            <Link
              to={`/profile/${author.username}`}
              onClick={(event) => event.stopPropagation()}
              className="text-body-sm font-medium text-gray-900 dark:text-gray-100 truncate hover:underline"
            >
              {author.name}
            </Link>
            <LevelBadge xp={author.xp} size={18} />
          </div>
          <p className="text-caption truncate">@{author.username}</p>
        </div>
      </div>

      {post.content && (
        <p className="px-3 pt-2 pb-1 text-body-sm text-gray-900 dark:text-gray-100 whitespace-pre-wrap">
          <RichText>{post.content}</RichText>
        </p>
      )}

      {post.media && post.media.length > 0 && (
        <div className="mt-1">
          <PostMedia media={post.media} />
        </div>
      )}

      {!post.content && (!post.media || post.media.length === 0) && (
        <p className="px-3 pt-2 pb-1 text-body-sm text-gray-500 dark:text-gray-400">
          Publicação sem conteúdo.
        </p>
      )}

      {footer}
    </div>
  )
}

export default SharedPostCard
