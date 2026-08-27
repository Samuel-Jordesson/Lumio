import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from 'react-query'
import { api } from '../services/api'
import { Search, MessageCircle } from 'lucide-react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import ConfirmDialog from '../components/ConfirmDialog'
import PostMedia from '../components/PostMedia'
import PostComments from '../components/PostComments'
import toast from 'react-hot-toast'
import useIsMobile from '../hooks/useIsMobile'
import Avatar from '../components/Avatar'
import LevelBadge from '../components/LevelBadge'
import TrendingHashtags from '../components/TrendingHashtags'
import type { MediaItem } from '../components/MediaAttachment'
import RichText from '../components/RichText'

interface User {
  id: string
  name: string
  username: string
  avatar?: string
  bio?: string
  xp?: number
  followersCount: number
  postsCount: number
  isFollowing: boolean
}

interface ExplorePost {
  id: string
  content: string
  images?: string[]
  media?: MediaItem[]
  author: {
    name: string
    username: string
    avatar?: string
    xp?: number
  }
  likesCount: number
  commentsCount: number
  createdAt: string
}

const TABS = [
  { key: 'posts', label: 'Posts' },
  { key: 'users', label: 'Usuários' },
  { key: 'photos', label: 'Fotos' },
  { key: 'videos', label: 'Vídeos' }
] as const

type Tab = (typeof TABS)[number]['key']

const isTab = (value: string | null): value is Tab =>
  TABS.some((tab) => tab.key === value)

const Explore = () => {
  const { user: currentUser } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '')
  const [activeTab, setActiveTab] = useState<Tab>(
    isTab(searchParams.get('tab')) ? (searchParams.get('tab') as Tab) : 'posts'
  )
  const [confirmUser, setConfirmUser] = useState<User | null>(null)
  const [commentsPostId, setCommentsPostId] = useState<string | null>(null)
  const isMobile = useIsMobile()

  // Mantém a URL em sincronia com busca e aba, para o estado sobreviver a um
  // reload e a página ser linkável.
  useEffect(() => {
    const q = searchTerm.trim()
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (q) next.set('q', q); else next.delete('q')
        next.set('tab', activeTab)
        return next
      },
      { replace: true }
    )
  }, [searchTerm, activeTab, setSearchParams])

  const query = (searchTerm.startsWith('@') ? searchTerm.slice(1) : searchTerm).trim()
  const hasQuery = query.length >= 2

  const media =
    activeTab === 'photos' ? 'photos' : activeTab === 'videos' ? 'videos' : undefined

  const { data: posts, isLoading: postsLoading } = useQuery<ExplorePost[]>(
    ['explore-posts', activeTab, hasQuery ? query : ''],
    async () => {
      const response = await api.get('/posts/recent', {
        params: { ...(media ? { media } : {}), ...(hasQuery ? { q: query } : {}) }
      })
      return response.data.posts
    },
    { enabled: activeTab !== 'users' }
  )

  // Sem busca mostramos sugestões; com busca, o resultado da pesquisa.
  const { data: users, isLoading: usersLoading, refetch: refetchUsers } = useQuery<User[]>(
    ['explore-users', hasQuery ? query : ''],
    async () => {
      const response = hasQuery
        ? await api.get(`/users/search?q=${encodeURIComponent(query)}`)
        : await api.get('/users/suggested')
      return response.data
    },
    { enabled: activeTab === 'users' }
  )

  const handleFollow = async (user: User) => {
    if (user.isFollowing) {
      setConfirmUser(user)
      return
    }

    try {
      await api.post(`/users/${user.username}/follow`)
      toast.success(`Agora você está seguindo ${user.name}`)
      await refetchUsers()
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao seguir usuário')
    }
  }

  const confirmUnfollow = async () => {
    if (!confirmUser) return

    try {
      await api.delete(`/users/${confirmUser.username}/follow`)
      toast.success(`Você parou de seguir ${confirmUser.name}`)
      setConfirmUser(null)
      await refetchUsers()
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao deixar de seguir usuário')
    }
  }

  const handleMessage = async (user: User) => {
    try {
      await api.post('/conversations', { userId: user.id })
      queryClient.invalidateQueries('conversations')
      toast.success(`Conversa iniciada com ${user.name}`)
      navigate('/messages')
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao iniciar conversa')
    }
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const diffInHours = Math.floor((Date.now() - date.getTime()) / (1000 * 60 * 60))

    if (diffInHours < 1) return 'Agora mesmo'
    if (diffInHours < 24) return `${diffInHours}h atrás`

    const diffInDays = Math.floor(diffInHours / 24)
    if (diffInDays < 7) return `${diffInDays}d atrás`

    return date.toLocaleDateString('pt-BR')
  }

  const isLoading = activeTab === 'users' ? usersLoading : postsLoading
  const results = activeTab === 'users' ? users : posts

  const emptyMessage = () => {
    // O upload só aceita `image/*`, então esta aba fica sempre vazia até
    // existir suporte a vídeo (ver backend/src/middleware/upload.js).
    if (activeTab === 'videos') {
      return 'O Lumio ainda não aceita vídeos nos posts — por enquanto, só imagens.'
    }
    if (hasQuery) return `Nada encontrado para "${query}".`
    if (activeTab === 'photos') return 'Nenhum post com foto ainda.'
    if (activeTab === 'users') return 'Nenhum usuário para mostrar.'
    return 'Nenhum post ainda.'
  }

  return (
    <div className={isMobile ? '' : 'flex justify-center gap-6 -mt-4 -mb-6'}>
    <div
      className={`${isMobile ? '' : 'w-full max-w-2xl border-x border-gray-200 dark:border-gray-800'} ${isMobile ? '-mt-4 -mb-6' : ''} min-h-screen bg-white dark:bg-gray-900`}
    >
      {/* Busca */}
      <div className="relative p-3 border-b border-gray-200 dark:border-gray-800">
        <Search className="absolute left-7 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4 pointer-events-none" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Pesquisar no Lumio"
          className="w-full pl-11 pr-4 py-3 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-800 rounded-xl placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:bg-white dark:focus:bg-gray-900 focus:border-gray-400 dark:focus:border-gray-500"
        />
      </div>

      {/* Abas */}
      <div className={`sticky ${isMobile ? 'top-16' : 'top-20'} z-20 flex bg-white/90 dark:bg-gray-900/90 backdrop-blur border-b border-gray-200 dark:border-gray-800`}>
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`relative flex-1 py-4 text-body-sm hover:bg-gray-50 dark:hover:bg-gray-800 ${
              activeTab === tab.key ? 'text-gray-900 dark:text-gray-100 font-semibold' : 'text-gray-500 dark:text-gray-400'
            }`}
          >
            {tab.label}
            {activeTab === tab.key && (
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-primary-600" />
            )}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="divide-y divide-gray-200 dark:divide-gray-800">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="px-4 py-4 animate-pulse">
              <div className="flex items-center space-x-3 mb-3">
                <div className="w-10 h-10 bg-gray-200 dark:bg-gray-700 rounded-full" />
                <div className="flex-1">
                  <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-32 mb-2" />
                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-20" />
                </div>
              </div>
              <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4" />
            </div>
          ))}
        </div>
      ) : !results || results.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-body-sm text-gray-500 dark:text-gray-400">{emptyMessage()}</p>
        </div>
      ) : activeTab === 'users' ? (
        <div className="divide-y divide-gray-200 dark:divide-gray-800">
          {users?.map((user) => (
            <div
              key={user.id}
              className="px-4 py-4 flex items-center justify-between gap-4 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Link to={`/profile/${user.username}`} className="flex items-center space-x-3 min-w-0">
                <Avatar name={user.name} src={user.avatar} size={48} />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-heading-xs text-gray-900 dark:text-gray-100">
                    <span className="truncate">{user.name}</span>
                    <LevelBadge xp={user.xp} size={20} />
                  </p>
                  <p className="text-body-sm text-gray-500 dark:text-gray-400 truncate">@{user.username}</p>
                  {user.bio && <p className="text-body-sm text-gray-600 dark:text-gray-400 truncate">{user.bio}</p>}
                  <p className="text-caption">
                    {user.followersCount} seguidores • {user.postsCount} posts
                  </p>
                </div>
              </Link>

              {currentUser && currentUser.username !== user.username && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleFollow(user)}
                    className={`px-4 py-2 rounded-xl text-body-sm font-medium ${
                      user.isFollowing
                        ? 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100 hover:bg-gray-200 dark:hover:bg-gray-700'
                        : 'bg-primary-600 text-white hover:bg-primary-700'
                    }`}
                  >
                    {user.isFollowing ? 'Seguindo' : 'Seguir'}
                  </button>
                  <button
                    onClick={() => handleMessage(user)}
                    title={`Conversar com ${user.name}`}
                    className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <MessageCircle className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-gray-200 dark:divide-gray-800">
          {posts?.map((post) => (
            <article key={post.id} className="px-4 py-4 hover:bg-gray-50 dark:hover:bg-gray-800">
              <Link
                to={`/profile/${post.author.username}`}
                className="flex items-center space-x-3 mb-3"
              >
                <Avatar name={post.author.name} src={post.author.avatar} size={40} />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-heading-xs text-gray-900 dark:text-gray-100">
                    <span className="truncate">{post.author.name}</span>
                    <LevelBadge xp={post.author.xp} size={20} />
                  </p>
                  <p className="text-caption">
                    @{post.author.username} • {formatDate(post.createdAt)}
                  </p>
                </div>
              </Link>

              <div className="mb-3">
                <p className="text-body-md text-gray-900 dark:text-gray-100 whitespace-pre-wrap leading-relaxed">
                  <RichText>{post.content}</RichText>
                </p>
                <PostMedia media={post.media} images={post.images} />
              </div>

              <div className="flex items-center space-x-6 pt-1 text-body-sm text-gray-500 dark:text-gray-400">
                <span>{post.likesCount} curtidas</span>
                <button onClick={() => setCommentsPostId(post.id)} className="hover:text-gray-900 dark:hover:text-gray-100">
                  {post.commentsCount} comentários
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmUser}
        title={`Deixar de seguir @${confirmUser?.username}?`}
        description={`Você deixará de ver os posts de ${confirmUser?.name} no seu feed.`}
        confirmText="Deixar de seguir"
        cancelText="Cancelar"
        onConfirm={confirmUnfollow}
        onClose={() => setConfirmUser(null)}
      />

      {commentsPostId && (
        <PostComments
          postId={commentsPostId}
          isOpen={!!commentsPostId}
          onClose={() => setCommentsPostId(null)}
        />
      )}
    </div>

    {/* O painel de assuntos fica ao lado no desktop. No celular não há largura
        para uma segunda coluna, e a busca já é o caminho principal. */}
    {!isMobile && (
      <TrendingHashtags
        className="w-72 shrink-0 pt-3 sticky top-4 self-start"
        onSelect={(tag) => {
          setSearchTerm(`#${tag}`)
          setActiveTab('posts')
        }}
      />
    )}
    </div>
  )
}

export default Explore
