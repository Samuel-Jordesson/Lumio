import { useQuery, useMutation, useQueryClient } from 'react-query'
import { Link } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../services/api'
import Avatar from './Avatar'

interface BlockedUser {
  id: string
  name: string
  username: string
  avatar?: string | null
  blockedAt: string
}

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })

const BlockedUsers = () => {
  const queryClient = useQueryClient()

  const { data: blocked = [], isLoading } = useQuery<BlockedUser[]>(
    'blocked-users',
    async () => (await api.get('/users/blocked')).data
  )

  const unblock = useMutation((username: string) => api.delete(`/users/${username}/block`), {
    onSuccess: () => {
      toast.success('Pessoa desbloqueada.')
      queryClient.invalidateQueries('blocked-users')
      // A lista de conversas mostra o estado de bloqueio no menu de opções.
      queryClient.invalidateQueries('conversations')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || 'Não foi possível desbloquear.')
    }
  })

  if (isLoading) {
    return <p className="text-body-sm text-gray-500 dark:text-gray-400">Carregando...</p>
  }

  if (blocked.length === 0) {
    return (
      <p className="text-body-sm text-gray-500 dark:text-gray-400">
        Você não bloqueou ninguém. Para bloquear alguém, abra a conversa com a pessoa e use o menu
        de opções no topo.
      </p>
    )
  }

  return (
    <ul className="divide-y divide-gray-200 dark:divide-gray-800 border-t border-gray-200 dark:border-gray-800">
      {blocked.map((person) => (
        <li key={person.id} className="py-3 flex items-center gap-3">
          <Avatar name={person.name} src={person.avatar} size={40} />

          <div className="min-w-0 flex-1">
            <Link
              to={`/profile/${person.username}`}
              className="text-body-sm font-medium text-gray-900 dark:text-gray-100 truncate hover:underline"
            >
              {person.name}
            </Link>
            <p className="text-caption truncate">
              @{person.username} · bloqueado em {formatDate(person.blockedAt)}
            </p>
          </div>

          <button
            onClick={() => unblock.mutate(person.username)}
            disabled={unblock.isLoading}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-300 dark:border-gray-700 text-body-sm text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            <ShieldOff className="w-4 h-4" />
            Desbloquear
          </button>
        </li>
      ))}
    </ul>
  )
}

export default BlockedUsers
