import { useState } from 'react'
import { useQuery } from 'react-query'
import { X, Search, Hash, Check, Send } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../services/api'
import Avatar from './Avatar'

interface Contact {
  id: string // id da conversa
  user: { id: string; name: string; username: string; avatar?: string | null }
}

interface Room {
  id: string
  name: string
  type: 'text' | 'voice'
}

export interface SharablePost {
  id: string
  content: string
  author: { name: string; username: string }
}

interface SharePostModalProps {
  post: SharablePost | null
  onClose: () => void
}

type Tab = 'contacts' | 'rooms'

/**
 * Monta o envio do compartilhamento.
 *
 * Manda a referência da publicação, não o texto dela: assim o chat consegue
 * montar um card com foto, nome, nível e conteúdo — e o card acompanha o post
 * se ele for editado depois.
 */
function shareForm(post: SharablePost): FormData {
  const form = new FormData()
  form.append('sharedPostId', post.id)
  return form
}

const SharePostModal: React.FC<SharePostModalProps> = ({ post, onClose }) => {
  const [tab, setTab] = useState<Tab>('contacts')
  const [search, setSearch] = useState('')
  const [sending, setSending] = useState<string | null>(null)
  const [sent, setSent] = useState<Set<string>>(new Set())

  const open = !!post

  const { data: contacts = [], isLoading: loadingContacts } = useQuery<Contact[]>(
    'share-contacts',
    async () => (await api.get('/conversations')).data,
    { enabled: open && tab === 'contacts' }
  )

  const { data: rooms = [], isLoading: loadingRooms } = useQuery<Room[]>(
    'share-rooms',
    async () => (await api.get('/global-chat/rooms')).data,
    { enabled: open && tab === 'rooms' }
  )

  if (!post) return null

  const term = search.trim().toLowerCase()

  const visibleContacts = contacts
    .filter((c) => c.user)
    .filter((c) =>
      !term ||
      c.user.name.toLowerCase().includes(term) ||
      c.user.username.toLowerCase().includes(term)
    )

  // Salas de chamada ficam de fora: não têm onde exibir uma mensagem.
  const visibleRooms = rooms
    .filter((room) => room.type === 'text')
    .filter((room) => !term || room.name.toLowerCase().includes(term))

  const share = async (key: string, request: () => Promise<unknown>) => {
    setSending(key)
    try {
      await request()
      // A marca de enviado fica: dá para compartilhar com várias pessoas sem
      // reabrir o modal e sem perder de vista para quem já foi.
      setSent((current) => new Set(current).add(key))
      toast.success('Publicação compartilhada!')
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível compartilhar.')
    } finally {
      setSending(null)
    }
  }

  const shareWithContact = (contact: Contact) =>
    share(`c:${contact.id}`, () => {
      return api.post(`/conversations/${contact.id}/messages`, shareForm(post))
    })

  const shareWithRoom = (room: Room) =>
    share(`r:${room.id}`, () => {
      return api.post(`/global-chat/rooms/${room.id}/messages`, shareForm(post))
    })

  const isLoading = tab === 'contacts' ? loadingContacts : loadingRooms

  const Row: React.FC<{
    itemKey: string
    onSend: () => void
    children: React.ReactNode
  }> = ({ itemKey, onSend, children }) => {
    const done = sent.has(itemKey)

    return (
      <li className="flex items-center gap-3 py-2">
        {children}
        <button
          onClick={onSend}
          disabled={sending === itemKey || done}
          className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-body-sm font-medium disabled:opacity-60 ${
            done
              ? 'text-green-700 dark:text-green-400'
              : 'bg-primary-600 text-white hover:bg-primary-700'
          }`}
        >
          {done ? (
            <>
              <Check className="w-4 h-4" /> Enviado
            </>
          ) : sending === itemKey ? (
            'Enviando...'
          ) : (
            <>
              <Send className="w-4 h-4" /> Enviar
            </>
          )}
        </button>
      </li>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[80vh] flex flex-col bg-white dark:bg-gray-900 rounded-2xl overflow-hidden"
        // Cliques dentro não devem fechar o modal.
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-800">
          <h2 className="text-heading-xs text-gray-900 dark:text-gray-100">Compartilhar</h2>
          <button
            onClick={onClose}
            title="Fechar"
            aria-label="Fechar"
            className="p-1 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-gray-200 dark:border-gray-800">
          {([
            ['contacts', 'Contatos'],
            ['rooms', 'Chat geral']
          ] as [Tab, string][]).map(([value, label]) => (
            <button
              key={value}
              onClick={() => setTab(value)}
              className={`flex-1 py-3 text-body-sm border-b-2 -mb-px ${
                tab === value
                  ? 'border-primary-600 font-medium text-gray-900 dark:text-gray-100'
                  : 'border-transparent text-gray-500 dark:text-gray-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="px-4 pt-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'contacts' ? 'Buscar contato' : 'Buscar chat'}
              className="pl-10 input-field"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {isLoading ? (
            <p className="py-8 text-center text-body-sm text-gray-500 dark:text-gray-400">
              Carregando...
            </p>
          ) : tab === 'contacts' ? (
            visibleContacts.length === 0 ? (
              <p className="py-8 text-center text-body-sm text-gray-500 dark:text-gray-400">
                {contacts.length === 0
                  ? 'Você ainda não tem conversas. Comece uma em Mensagens para poder compartilhar por aqui.'
                  : 'Nenhum contato com esse nome.'}
              </p>
            ) : (
              <ul className="divide-y divide-gray-200 dark:divide-gray-800">
                {visibleContacts.map((contact) => (
                  <Row
                    key={contact.id}
                    itemKey={`c:${contact.id}`}
                    onSend={() => shareWithContact(contact)}
                  >
                    <Avatar name={contact.user.name} src={contact.user.avatar} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="text-body-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                        {contact.user.name}
                      </p>
                      <p className="text-caption truncate">@{contact.user.username}</p>
                    </div>
                  </Row>
                ))}
              </ul>
            )
          ) : visibleRooms.length === 0 ? (
            <p className="py-8 text-center text-body-sm text-gray-500 dark:text-gray-400">
              Nenhum chat encontrado.
            </p>
          ) : (
            <ul className="divide-y divide-gray-200 dark:divide-gray-800">
              {visibleRooms.map((room) => (
                <Row key={room.id} itemKey={`r:${room.id}`} onSend={() => shareWithRoom(room)}>
                  <span className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800">
                    <Hash className="w-5 h-5 text-gray-500 dark:text-gray-400" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                      {room.name}
                    </p>
                  </div>
                </Row>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

export default SharePostModal
