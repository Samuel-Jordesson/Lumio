import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { Link } from 'react-router-dom'
import { Search, Shield, ShieldOff, MicOff, MessageCircle, Ban, BadgeCheck, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import Avatar from '../components/Avatar'
import ConfirmDialog from '../components/ConfirmDialog'

interface AdminUser {
  id: string
  name: string
  username: string
  email: string
  avatar?: string | null
  role: 'user' | 'admin'
  isBanned: boolean
  canMessage: boolean
  postsCount: number
  createdAt: string
}

const AdminUsers = () => {
  const { user: me } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [toDelete, setToDelete] = useState<AdminUser | null>(null)

  const { data: users = [], isLoading } = useQuery<AdminUser[]>(
    ['admin-users', search],
    async () => (await api.get('/admin/users', { params: search ? { search } : {} })).data,
    { keepPreviousData: true }
  )

  const patch = useMutation(
    ({ id, changes }: { id: string; changes: Partial<AdminUser> }) =>
      api.patch(`/admin/users/${id}`, changes),
    {
      onSuccess: () => queryClient.invalidateQueries('admin-users'),
      onError: (error: any) => {
        toast.error(error.response?.data?.message || 'Não foi possível atualizar.')
      }
    }
  )

  const remove = useMutation((id: string) => api.delete(`/admin/users/${id}`), {
    onSuccess: () => {
      toast.success('Usuário apagado.')
      queryClient.invalidateQueries('admin-users')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Não foi possível apagar.')
    }
  })

  const Action: React.FC<{
    onClick: () => void
    title: string
    danger?: boolean
    children: React.ReactNode
  }> = ({ onClick, title, danger = false, children }) => (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`p-2 rounded-xl border border-gray-200 dark:border-gray-800 ${
        danger
          ? 'text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20'
          : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
      }`}
    >
      {children}
    </button>
  )

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-heading-sm text-gray-900 dark:text-gray-100">Usuários</h1>
        <p className="text-body-sm text-gray-500 dark:text-gray-400">
          Todas as contas do Lumio. Você não pode alterar a sua própria por aqui.
        </p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, usuário ou email"
          className="pl-10 input-field"
        />
      </div>

      {isLoading ? (
        <p className="text-body-sm text-gray-500 dark:text-gray-400">Carregando...</p>
      ) : users.length === 0 ? (
        <p className="text-body-sm text-gray-500 dark:text-gray-400">Nenhum usuário encontrado.</p>
      ) : (
        <ul className="divide-y divide-gray-200 dark:divide-gray-800 border-t border-gray-200 dark:border-gray-800">
          {users.map((u) => {
            const isMe = u.id === me?.id

            return (
              <li key={u.id} className="py-3 flex items-center gap-3">
                <Avatar name={u.name} src={u.avatar} size={40} />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      to={`/profile/${u.username}`}
                      className="text-body-sm font-medium text-gray-900 dark:text-gray-100 truncate hover:underline"
                    >
                      {u.name}
                    </Link>
                    {u.role === 'admin' && (
                      <span className="px-2 py-0.5 rounded-lg bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 text-caption">
                        admin
                      </span>
                    )}
                    {u.isBanned && (
                      <span className="px-2 py-0.5 rounded-lg bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-caption">
                        bloqueado
                      </span>
                    )}
                    {!u.canMessage && (
                      <span className="px-2 py-0.5 rounded-lg bg-yellow-50 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300 text-caption">
                        sem mensagens
                      </span>
                    )}
                  </div>
                  <p className="text-caption truncate">
                    @{u.username} · {u.email} · {u.postsCount}{' '}
                    {u.postsCount === 1 ? 'post' : 'posts'}
                  </p>
                </div>

                {isMe ? (
                  <span className="text-caption shrink-0">você</span>
                ) : (
                  <div className="flex items-center gap-1 shrink-0">
                    <Action
                      title={u.role === 'admin' ? 'Remover administrador' : 'Tornar administrador'}
                      onClick={() =>
                        patch.mutate({
                          id: u.id,
                          changes: { role: u.role === 'admin' ? 'user' : 'admin' }
                        })
                      }
                    >
                      {u.role === 'admin' ? (
                        <ShieldOff className="w-4 h-4" />
                      ) : (
                        <Shield className="w-4 h-4" />
                      )}
                    </Action>

                    <Action
                      title={u.canMessage ? 'Impedir de enviar mensagens' : 'Liberar mensagens'}
                      onClick={() => patch.mutate({ id: u.id, changes: { canMessage: !u.canMessage } })}
                    >
                      {u.canMessage ? (
                        <MicOff className="w-4 h-4" />
                      ) : (
                        <MessageCircle className="w-4 h-4" />
                      )}
                    </Action>

                    <Action
                      title={u.isBanned ? 'Desbloquear acesso' : 'Bloquear acesso'}
                      onClick={() => patch.mutate({ id: u.id, changes: { isBanned: !u.isBanned } })}
                    >
                      {u.isBanned ? (
                        <BadgeCheck className="w-4 h-4" />
                      ) : (
                        <Ban className="w-4 h-4" />
                      )}
                    </Action>

                    <Action title="Apagar usuário" danger onClick={() => setToDelete(u)}>
                      <Trash2 className="w-4 h-4" />
                    </Action>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Apagar usuário"
        description={
          toDelete
            ? `Apagar a conta de ${toDelete.name} (@${toDelete.username})? Os posts, comentários e mensagens dessa pessoa também somem. Não dá para desfazer.`
            : ''
        }
        confirmText="Apagar"
        onConfirm={() => {
          if (toDelete) remove.mutate(toDelete.id)
          setToDelete(null)
        }}
        onClose={() => setToDelete(null)}
      />
    </div>
  )
}

export default AdminUsers
