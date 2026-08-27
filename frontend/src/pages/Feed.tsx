import { useState, useEffect, useRef } from 'react'
import { useInfiniteQuery, useQueryClient } from 'react-query'
import { Heart, MessageCircle, Share, MoreHorizontal, Trash2 } from 'lucide-react'
import { api } from '../services/api'
import CreatePost from '../components/CreatePost'
import PostMedia from '../components/PostMedia'
import PostComments from '../components/PostComments'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import useIsMobile from '../hooks/useIsMobile'
import Avatar from '../components/Avatar'
import LevelBadge from '../components/LevelBadge'
import ConfirmDialog from '../components/ConfirmDialog'
import toast from 'react-hot-toast'
import type { MediaItem } from '../components/MediaAttachment'
import RichText from '../components/RichText'
import SharePostModal from '../components/SharePostModal'

interface Post {
  id: string
  content: string
  images?: string[]
  media?: MediaItem[]
  author: {
    id: string
    name: string
    username: string
    avatar?: string
    xp?: number
  }
  likesCount: number
  commentsCount: number
  isLiked: boolean
  createdAt: string
}

interface PostPage {
  posts: Post[]
  hasMore: boolean
  nextCursor: string | null
}

type Scope = 'all' | 'following'

const Feed = () => {
  const [showCreatePost, setShowCreatePost] = useState(false)
  const [postToRemove, setPostToRemove] = useState<Post | null>(null)
  const [postToShare, setPostToShare] = useState<Post | null>(null)
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null)
  const [scope, setScope] = useState<Scope>('all')
  const { user, isAdmin } = useAuth()
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()

  const {
    data,
    isLoading,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage
  } = useInfiniteQuery<PostPage>(
    ['posts', scope],
    async ({ pageParam }) => {
      const response = await api.get('/posts', {
        params: { scope, ...(pageParam ? { cursor: pageParam } : {}) }
      })
      return response.data
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined
    }
  )

  const posts = data?.pages.flatMap((page) => page.posts)

  // Carrega a próxima página quando a sentinela entra na viewport.
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || !hasNextPage) return

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !isFetchingNextPage) {
        fetchNextPage()
      }
    }, { rootMargin: '400px' })

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  // Atualiza só o post afetado no cache. Um refetch aqui recarregaria todas as
  // páginas já abertas — caro, já que as imagens vêm embutidas na resposta.
  const handleLike = async (postId: string) => {
    const applyLike = (page: PostPage): PostPage => ({
      ...page,
      posts: page.posts.map((post) =>
        post.id === postId
          ? {
              ...post,
              isLiked: !post.isLiked,
              likesCount: post.likesCount + (post.isLiked ? -1 : 1)
            }
          : post
      )
    })

    const rollback = queryClient.getQueryData<typeof data>(['posts', scope])

    queryClient.setQueryData<typeof data>(['posts', scope], (current) =>
      current ? { ...current, pages: current.pages.map(applyLike) } : current
    )

    try {
      await api.post(`/posts/${postId}/like`)
    } catch (error) {
      console.error('Error liking post:', error)
      queryClient.setQueryData(['posts', scope], rollback)
    }
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60))
    
    if (diffInHours < 1) return 'Agora mesmo'
    if (diffInHours < 24) return `${diffInHours}h atrás`
    
    const diffInDays = Math.floor(diffInHours / 24)
    if (diffInDays < 7) return `${diffInDays}d atrás`
    
    return date.toLocaleDateString('pt-BR')
  }


  if (isLoading) {
    return (
      <div
        className={`${isMobile ? '' : 'max-w-2xl border-x border-gray-200 dark:border-gray-800'} mx-auto -mt-4 -mb-6 min-h-screen bg-white dark:bg-gray-900`}
      >
        <div className="divide-y divide-gray-200 dark:divide-gray-800">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="px-4 py-4 animate-pulse">
              <div className="flex items-center space-x-3 mb-3">
                <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-full" />
                <div className="flex-1">
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-28 mb-2" />
                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-36" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded" />
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div
      className={`${isMobile ? '' : 'max-w-2xl border-x border-gray-200 dark:border-gray-800'} mx-auto -mt-4 -mb-6 min-h-screen bg-white dark:bg-gray-900`}
    >
      {/* Abas — grudam no topo ao rolar, como no X. */}
      <div className={`sticky ${isMobile ? 'top-16' : 'top-20'} z-20 flex bg-white/90 dark:bg-gray-900/90 backdrop-blur border-b border-gray-200 dark:border-gray-800`}>
        {([
          { key: 'all', label: 'Feed' },
          { key: 'following', label: 'Seguindo' }
        ] as const).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setScope(tab.key)}
            className={`relative flex-1 py-4 text-body-sm hover:bg-gray-50 dark:hover:bg-gray-800 ${
              scope === tab.key ? 'text-gray-900 dark:text-gray-100 font-semibold' : 'text-gray-500 dark:text-gray-400'
            }`}
          >
            {tab.label}
            {scope === tab.key && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-primary-600" />
            )}
          </button>
        ))}
      </div>

      {/* Compositor: também no celular, já que o botão de post saiu da barra
          inferior. */}
      <button
        onClick={() => setShowCreatePost(true)}
        className="w-full flex items-center gap-3 px-4 py-4 text-left border-b border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800"
      >
        <Avatar name={user?.name} src={user?.avatar} size={40} />
        <span className="text-body-lg text-gray-500 dark:text-gray-400">O que você está pensando?</span>
      </button>

      {/* Feed de posts */}
      <div className="divide-y divide-gray-200 dark:divide-gray-800">
        {posts?.map((post) => (
          <article key={post.id} className="px-4 py-4 hover:bg-gray-50 dark:hover:bg-gray-800">
            {/* Header do post */}
            <div className="flex items-center justify-between mb-3">
              <Link to={`/profile/${post.author.username}`} className="flex items-center space-x-3">
                <Avatar name={post.author.name} src={post.author.avatar} size={40} />
                <div>
                  <p className="flex items-center gap-1.5 text-heading-xs text-gray-900 dark:text-gray-100">
                    {post.author.name}
                    <LevelBadge xp={post.author.xp} size={20} />
                  </p>
                  <p className="text-caption">
                    @{post.author.username} • {formatDate(post.createdAt)}
                  </p>
                </div>
              </Link>
              {isAdmin && post.author.id !== user?.id ? (
                <button
                  onClick={() => setPostToRemove(post)}
                  title="Apagar publicação (moderação)"
                  aria-label="Apagar publicação"
                  className="p-1 text-gray-400 dark:text-gray-500 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <button className="p-1 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Conteúdo do post */}
            <div className="mb-3">
              <p className="text-body-md text-gray-900 dark:text-gray-100 whitespace-pre-wrap leading-relaxed">
                <RichText>{post.content}</RichText>
              </p>
              <PostMedia media={post.media} images={post.images} />
            </div>

            {/* Ações do post — só mudança de cor no hover, sem fundo nem
                animação. O estado curtido é indicado pelo ícone preenchido. */}
            <div className="flex items-center pt-1 space-x-6">
              <button
                onClick={() => handleLike(post.id)}
                title={post.isLiked ? 'Descurtir' : 'Curtir'}
                aria-label={post.isLiked ? 'Descurtir' : 'Curtir'}
                className={`flex items-center space-x-2 py-1 ${
                  post.isLiked ? 'text-red-500' : 'text-gray-500 dark:text-gray-400 hover:text-red-500'
                }`}
              >
                <Heart className={`w-5 h-5 ${post.isLiked ? 'fill-current' : ''}`} />
                <span className="text-body-sm">{post.likesCount}</span>
              </button>

              <button
                onClick={() => setCommentsPostId(post.id)}
                title="Comentar"
                aria-label="Comentar"
                className="flex items-center space-x-2 py-1 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
              >
                <MessageCircle className="w-5 h-5" />
                <span className="text-body-sm">{post.commentsCount}</span>
              </button>

              <button
                onClick={() => setPostToShare(post)}
                title="Compartilhar"
                className="flex items-center space-x-2 py-1 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
              >
                <Share className="w-5 h-5" />
                <span className="text-body-sm">Compartilhar</span>
              </button>
            </div>
          </article>
        ))}

        {posts?.length === 0 && (
          <div className="px-6 py-16 text-center">
            {scope === 'following' ? (
              <>
                <p className="text-body-md text-gray-900 dark:text-gray-100 mb-1">Nada por aqui ainda</p>
                <p className="text-body-sm text-gray-500 dark:text-gray-400">
                  Siga outras pessoas para ver os posts delas nesta aba.
                </p>
              </>
            ) : (
              <>
                <p className="text-body-md text-gray-900 dark:text-gray-100 mb-1">Nenhum post ainda</p>
                <p className="text-body-sm text-gray-500 dark:text-gray-400">Seja o primeiro a publicar algo.</p>
              </>
            )}
          </div>
        )}

        {/* Sentinela do scroll infinito */}
        <div ref={sentinelRef} className="h-1" />

        {isFetchingNextPage && (
          <p className="py-4 text-center text-body-sm text-gray-500 dark:text-gray-400">Carregando mais posts...</p>
        )}
      </div>

      {/* Modal para criar post */}
      {showCreatePost && (
        <CreatePost
          onClose={() => setShowCreatePost(false)}
          onSuccess={() => {
            setShowCreatePost(false)
            refetch()
          }}
        />
      )}

      {commentsPostId && (
        <PostComments
          postId={commentsPostId}
          isOpen={!!commentsPostId}
          onClose={() => setCommentsPostId(null)}
        />
      )}

      <SharePostModal post={postToShare} onClose={() => setPostToShare(null)} />

      <ConfirmDialog
        open={!!postToRemove}
        title="Apagar publicação"
        description={
          postToRemove
            ? `Apagar esta publicação de ${postToRemove.author.name}? A ação não pode ser desfeita.`
            : ''
        }
        confirmText="Apagar"
        onConfirm={async () => {
          const target = postToRemove
          setPostToRemove(null)
          if (!target) return

          try {
            await api.delete(`/admin/posts/${target.id}`)
            toast.success('Publicação apagada.')
            refetch()
          } catch (error: any) {
            toast.error(error.response?.data?.message || 'Não foi possível apagar.')
          }
        }}
        onClose={() => setPostToRemove(null)}
      />
    </div>
  )
}

export default Feed
