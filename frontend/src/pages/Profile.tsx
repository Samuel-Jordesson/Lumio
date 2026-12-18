import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useInfiniteQuery, useQueryClient } from 'react-query'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import { Edit, Calendar, MessageCircle, LinkIcon } from 'lucide-react'
import { useState } from 'react'
import EditProfileModal from '../components/EditProfileModal'
import ProfilePostCard from '../components/ProfilePostCard'
import toast from 'react-hot-toast'
import ConfirmDialog from '../components/ConfirmDialog'
import useIsMobile from '../hooks/useIsMobile'
import Avatar from '../components/Avatar'
import { getImageUrl } from '../utils/imageUtils'
import LevelBadge from '../components/LevelBadge'
import { levelFromXp } from '../lib/levels'

interface UserProfile {
  id: string
  name: string
  username: string
  email: string
  avatar?: string
  coverImage?: string | null
  bio?: string
  website?: string | null
  xp?: number
  followersCount: number
  followingCount: number
  postsCount: number
  createdAt: string
  isFollowing: boolean
}

interface Post {
  id: string
  content: string
  images?: string[]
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

const Profile = () => {
  const { username } = useParams<{ username: string }>()
  const { user: currentUser } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [showEdit, setShowEdit] = useState(false)
  const [isTogglingFollow, setIsTogglingFollow] = useState(false)
  const [confirmUnfollowOpen, setConfirmUnfollowOpen] = useState(false)
  const isMobile = useIsMobile()

  const { data: profile, isLoading: profileLoading, refetch: refetchProfile } = useQuery<UserProfile>(
    ['profile', username],
    async () => {
      const response = await api.get(`/users/${username}`)
      return response.data
    }
  )

  const {
    data: postsData,
    isLoading: postsLoading,
    refetch: refetchPosts,
    fetchNextPage: fetchMorePosts,
    hasNextPage: hasMorePosts,
    isFetchingNextPage: isFetchingMorePosts
  } = useInfiniteQuery<PostPage>(
    ['posts', username],
    async ({ pageParam }) => {
      const response = await api.get(`/users/${username}/posts`, {
        params: pageParam ? { cursor: pageParam } : undefined
      })
      return response.data
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined
    }
  )

  const posts = postsData?.pages.flatMap((page) => page.posts)

  const doFollowToggle = async () => {
    if (!profile || !currentUser) return
    if (profile.id === currentUser.id) return

    setIsTogglingFollow(true)
    try {
      if (profile.isFollowing) {
        await api.delete(`/users/${username}/follow`)
        toast.success(`Você parou de seguir ${profile.name}`)
      } else {
        await api.post(`/users/${username}/follow`)
        toast.success(`Agora você está seguindo ${profile.name}`)
      }
      await Promise.all([refetchProfile(), refetchPosts()])
    } catch (error: any) {
      const message = error.response?.data?.message || 'Erro ao seguir usuário'
      toast.error(message)
      console.error('Error following user:', error)
    } finally {
      setIsTogglingFollow(false)
    }
  }

  const handleFollow = async () => {
    if (!profile?.isFollowing) {
      // seguir direto
      await doFollowToggle()
    } else {
      // confirmar deixar de seguir
      setConfirmUnfollowOpen(true)
    }
  }

  const handleMessage = async () => {
    if (!profile || !currentUser) return

    try {
      // A rota devolve a conversa existente ou cria uma nova; nos dois casos
      // vem o id, que serve para já abrir a conversa do lado em vez de só
      // deixá-la na lista.
      const { data } = await api.post('/conversations', { userId: profile.id })

      queryClient.invalidateQueries('conversations')
      navigate(`/messages?c=${data.id}`)
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Erro ao iniciar conversa')
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('pt-BR', {
      year: 'numeric',
      month: 'long'
    })
  }

  if (profileLoading) {
    return (
      <div className={`${isMobile ? '' : 'max-w-4xl'} mx-auto`}>
        <div className={`${isMobile ? 'bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-800 p-4' : 'card'} animate-pulse`}>
          <div className={`flex items-center space-x-4 mb-6 ${isMobile ? 'flex-col text-center space-x-0 space-y-4' : ''}`}>
            <div className={`${isMobile ? 'w-24 h-24' : 'w-20 h-20'} bg-gray-300 rounded-full`}></div>
            <div className="flex-1">
              <div className="h-6 bg-gray-300 rounded w-32 mb-2"></div>
              <div className="h-4 bg-gray-300 rounded w-24"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="card text-center">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2">Usuário não encontrado</h2>
          <p className="text-gray-600 dark:text-gray-400">O usuário que você está procurando não existe.</p>
        </div>
      </div>
    )
  }

  const isOwnProfile = !!currentUser && profile.id === currentUser.id

  const stats = [
    { value: profile.postsCount, label: 'posts' },
    { value: profile.followersCount, label: 'seguidores' },
    { value: profile.followingCount, label: 'seguindo' }
  ]

  return (
    <div
      className={`${isMobile ? '' : 'max-w-2xl border-x border-gray-200 dark:border-gray-800'} mx-auto -mt-4 -mb-6 min-h-screen bg-white dark:bg-gray-900`}
    >
      {/* Capa */}
      <div className="h-40 w-full bg-gray-100 dark:bg-gray-800">
        {profile.coverImage && (
          <img src={getImageUrl(profile.coverImage)} alt="Capa do perfil" className="w-full h-full object-cover" />
        )}
      </div>

      {/* Cabeçalho do perfil */}
      <div className="px-4 pb-5 border-b border-gray-200 dark:border-gray-800">
        {/* O avatar sobe sobre a capa, como no X. */}
        <div className="flex items-start justify-between gap-4 mb-4 -mt-10">
          <div className="rounded-full ring-4 ring-white dark:ring-gray-900 bg-white dark:bg-gray-900">
            <Avatar name={profile.name} src={profile.avatar} size={80} />
          </div>

          <div className="mt-12 flex items-center gap-2">
          {isOwnProfile ? (
            <button
              onClick={() => setShowEdit(true)}
              title="Editar perfil"
              aria-label="Editar perfil"
              className="p-2 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Edit className="w-5 h-5" />
            </button>
          ) : currentUser ? (
            <div className="flex items-center gap-2">
              <button
                onClick={handleFollow}
                disabled={isTogglingFollow}
                className={`px-4 py-2 rounded-xl text-body-sm font-medium disabled:opacity-50 ${
                  profile.isFollowing
                    ? 'border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800'
                    : 'bg-primary-600 text-white hover:bg-primary-700'
                }`}
              >
                {profile.isFollowing ? 'Seguindo' : 'Seguir'}
              </button>
              <button
                onClick={handleMessage}
                title={`Conversar com ${profile.name}`}
                className="p-2 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <MessageCircle className="w-5 h-5" />
              </button>
            </div>
          ) : null}
          </div>
        </div>

        <h1 className="flex items-center gap-2 text-heading-md text-gray-900 dark:text-gray-100">
          {profile.name}
          <LevelBadge xp={profile.xp} size={26} />
        </h1>
        <p className="text-body-sm text-gray-500 dark:text-gray-400">@{profile.username}</p>

        {profile.bio && <p className="text-body-md text-gray-900 dark:text-gray-100 mt-3">{profile.bio}</p>}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3">
          {profile.website && (
            <a
              href={profile.website}
              target="_blank"
              // noopener/noreferrer: sem isso a página de destino ganha acesso
              // à janela do Lumio via window.opener.
              rel="noopener noreferrer nofollow"
              className="flex items-center gap-1 text-body-sm text-primary-600 hover:underline break-all"
            >
              <LinkIcon className="w-4 h-4 shrink-0" />
              {profile.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
            </a>
          )}

          <p className="flex items-center gap-1 text-body-sm text-gray-500 dark:text-gray-400">
            <Calendar className="w-4 h-4" />
            Membro desde {formatDate(profile.createdAt)}
          </p>
        </div>

        <div className="flex items-center gap-5 mt-3 flex-wrap">
          {stats.map((stat) => (
            <span key={stat.label} className="text-body-sm text-gray-500 dark:text-gray-400">
              <strong className="font-semibold text-gray-900 dark:text-gray-100">{stat.value}</strong> {stat.label}
            </span>
          ))}

          <span className="text-body-sm text-gray-500 dark:text-gray-400">
            <strong className="font-semibold text-gray-900 dark:text-gray-100">
              {levelFromXp(profile.xp)}
            </strong>{' '}
            nível
          </span>
        </div>
      </div>

      {/* Posts do usuário */}
      {postsLoading ? (
        <div className="divide-y divide-gray-200 dark:divide-gray-800">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="px-4 py-4 animate-pulse">
              <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-3/4 mb-2" />
              <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : posts && posts.length > 0 ? (
        <>
          <div className="divide-y divide-gray-200 dark:divide-gray-800">
            {posts.map((post) => (
              <div key={post.id} className="px-4 py-4 hover:bg-gray-50 dark:hover:bg-gray-800">
                <ProfilePostCard
                  post={post}
                  isOwnProfile={isOwnProfile}
                  onPostUpdate={() => {
                    refetchPosts()
                    refetchProfile()
                  }}
                />
              </div>
            ))}
          </div>

          {hasMorePosts && (
            <button
              onClick={() => fetchMorePosts()}
              disabled={isFetchingMorePosts}
              className="w-full py-4 text-body-sm text-gray-600 dark:text-gray-400 border-t border-gray-200 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
            >
              {isFetchingMorePosts ? 'Carregando...' : 'Carregar mais posts'}
            </button>
          )}
        </>
      ) : (
        <div className="px-6 py-16 text-center">
          <p className="text-body-sm text-gray-500 dark:text-gray-400">Nenhum post ainda.</p>
        </div>
      )}

      {showEdit && (
        <EditProfileModal
          currentName={profile.name}
          currentBio={profile.bio}
          currentWebsite={profile.website}
          currentCover={profile.coverImage}
          onClose={() => setShowEdit(false)}
          onSuccess={async () => {
            setShowEdit(false)
            await refetchProfile()
          }}
        />
      )}

      <ConfirmDialog
        open={confirmUnfollowOpen}
        title={`Deixar de seguir @${profile.username}?`}
        description={`Você deixará de ver os posts de ${profile.name} no seu feed.`}
        confirmText="Deixar de seguir"
        cancelText="Cancelar"
        onConfirm={doFollowToggle}
        onClose={() => setConfirmUnfollowOpen(false)}
      />
    </div>
  )
}

export default Profile
