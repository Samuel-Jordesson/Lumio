import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from 'react-query'
import { Link } from 'react-router-dom'
import { Ticket, Copy, Check, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../services/api'
import Avatar from '../components/Avatar'

interface Invite {
  id: string
  code: string
  note?: string | null
  usedAt?: string | null
  createdAt: string
  createdBy: { id: string; name: string; username: string }
  usedBy?: { id: string; name: string; username: string; avatar?: string | null } | null
}

type Tab = 'available' | 'used'

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })

const AdminInvites = () => {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('available')
  const [copied, setCopied] = useState<string | null>(null)

  const { data: invites = [], isLoading } = useQuery<Invite[]>(
    'admin-invites',
    async () => (await api.get('/admin/invites')).data
  )

  const create = useMutation(() => api.post('/admin/invites', {}), {
    onSuccess: (response) => {
      queryClient.invalidateQueries('admin-invites')
      setTab('available')
      toast.success(`Convite gerado: ${response.data.code}`)
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Não foi possível gerar o convite.')
    }
  })

  const cancel = useMutation((id: string) => api.delete(`/admin/invites/${id}`), {
    onSuccess: () => {
      toast.success('Convite cancelado.')
      queryClient.invalidateQueries('admin-invites')
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Não foi possível cancelar.')
    }
  })

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(code)
      // Volta ao ícone normal depois de um instante, para o próximo clique
      // também dar retorno visível.
      setTimeout(() => setCopied((current) => (current === code ? null : current)), 2000)
    } catch {
      toast.error('Não foi possível copiar. Selecione o código e copie à mão.')
    }
  }

  const available = invites.filter((i) => !i.usedAt)
  const used = invites.filter((i) => i.usedAt)
  const shown = tab === 'available' ? available : used

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-heading-sm text-gray-900 dark:text-gray-100">Convites</h1>
          <p className="text-body-sm text-gray-500 dark:text-gray-400">
            Cada código serve para uma única conta.
          </p>
        </div>

        <button
          onClick={() => create.mutate()}
          disabled={create.isLoading}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-600 text-white text-body-sm font-medium hover:bg-primary-700 disabled:opacity-50"
        >
          <Ticket className="w-4 h-4" />
          {create.isLoading ? 'Gerando...' : 'Convidar'}
        </button>
      </div>

      <div className="flex border-b border-gray-200 dark:border-gray-800">
        {([
          ['available', `Disponíveis (${available.length})`],
          ['used', `Utilizados (${used.length})`]
        ] as [Tab, string][]).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={`px-4 py-3 text-body-sm border-b-2 -mb-px ${
              tab === value
                ? 'border-primary-600 font-medium text-gray-900 dark:text-gray-100'
                : 'border-transparent text-gray-500 dark:text-gray-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-body-sm text-gray-500 dark:text-gray-400">Carregando...</p>
      ) : shown.length === 0 ? (
        <p className="text-body-sm text-gray-500 dark:text-gray-400">
          {tab === 'available'
            ? 'Nenhum convite disponível. Clique em Convidar para gerar um.'
            : 'Nenhum convite foi utilizado ainda.'}
        </p>
      ) : (
        <ul className="divide-y divide-gray-200 dark:divide-gray-800">
          {shown.map((invite) => (
            <li key={invite.id} className="py-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-body-sm text-gray-900 dark:text-gray-100 tracking-wider">
                  {invite.code}
                </p>
                {invite.usedAt && invite.usedBy ? (
                  <div className="flex items-center gap-2 mt-1">
                    <Avatar name={invite.usedBy.name} src={invite.usedBy.avatar} size={20} />
                    <Link
                      to={`/profile/${invite.usedBy.username}`}
                      className="text-caption hover:underline truncate"
                    >
                      @{invite.usedBy.username}
                    </Link>
                    <span className="text-caption">em {formatDate(invite.usedAt)}</span>
                  </div>
                ) : invite.usedAt ? (
                  // O convite foi usado, mas a conta criada por ele já não
                  // existe. O código continua queimado.
                  <p className="text-caption">
                    usado em {formatDate(invite.usedAt)} — conta apagada
                  </p>
                ) : (
                  <p className="text-caption">criado em {formatDate(invite.createdAt)}</p>
                )}
              </div>

              {!invite.usedAt && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => copy(invite.code)}
                    title="Copiar código"
                    aria-label="Copiar código"
                    className="p-2 rounded-xl border border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    {copied === invite.code ? (
                      <Check className="w-4 h-4 text-green-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    onClick={() => cancel.mutate(invite.id)}
                    title="Cancelar convite"
                    aria-label="Cancelar convite"
                    className="p-2 rounded-xl border border-gray-200 dark:border-gray-800 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default AdminInvites
