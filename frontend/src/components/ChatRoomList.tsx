import { useState } from 'react'
import { useQuery, useQueryClient } from 'react-query'
import { Search, Plus, Hash, Trash2, X, Volume2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import Avatar from './Avatar'

export interface ChatRoom {
  id: string
  name: string
  description?: string | null
  type: 'text' | 'voice'
  messagesCount: number
  inCall: number
  /** Alguns dos que estão na chamada, para mostrar os rostos. */
  inCallUsers: { id: string; name: string; avatar?: string | null }[]
  canDelete: boolean
}

interface ChatRoomListProps {
  activeRoomId: string | null
  onSelect: (room: ChatRoom) => void
  className?: string
}

const ChatRoomList: React.FC<ChatRoomListProps> = ({ activeRoomId, onSelect, className = '' }) => {
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<'text' | 'voice'>('text')
  const [isSaving, setIsSaving] = useState(false)
  const { isAdmin } = useAuth()

  const queryClient = useQueryClient()
  const query = search.trim()

  const { data: rooms = [], isLoading } = useQuery<ChatRoom[]>(
    ['chat-rooms', query.length >= 2 ? query : ''],
    async () => {
      const response = await api.get('/global-chat/rooms', {
        params: query.length >= 2 ? { q: query } : undefined
      })
      return response.data
    }
  )

  const createRoom = async () => {
    const name = newName.trim()
    if (!name || isSaving) return

    setIsSaving(true)
    try {
      const { data } = await api.post('/global-chat/rooms', { name, type: newType })
      await queryClient.invalidateQueries('chat-rooms')
      setNewName('')
      setNewType('text')
      setCreating(false)
      onSelect(data)
      toast.success(`Chat "${data.name}" criado!`)
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível criar o chat.')
    } finally {
      setIsSaving(false)
    }
  }

  const removeRoom = async (room: ChatRoom) => {
    try {
      await api.delete(`/global-chat/rooms/${room.id}`)
      await queryClient.invalidateQueries('chat-rooms')
      toast.success('Chat apagado')
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível apagar o chat.')
    }
  }

  return (
    <div className={`flex flex-col ${className}`}>
      <div className="p-3 border-b border-gray-200 dark:border-gray-800">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar chat"
              className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-800 rounded-xl placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:bg-white dark:focus:bg-gray-900 focus:border-gray-400 dark:focus:border-gray-500"
            />
          </div>

          {/* Criar chat é ação de moderação. Esconder o botão é só conforto:
              quem protege de verdade é o `requireAdmin` no servidor. */}
          {isAdmin && (
            <button
              onClick={() => setCreating((open) => !open)}
              title="Criar chat"
              aria-label="Criar chat"
              className="p-2 rounded-xl text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0"
            >
              {creating ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
            </button>
          )}
        </div>

        {isAdmin && creating && (
          <div className="mt-2 space-y-2">
            {/* Tipo do chat: texto ou chamada, escolhido antes do nome. */}
            <div className="grid grid-cols-2 gap-2">
              {([
                { key: 'text', label: 'Mensagens', icon: Hash },
                { key: 'voice', label: 'Chamada', icon: Volume2 }
              ] as const).map((option) => (
                <button
                  key={option.key}
                  onClick={() => setNewType(option.key)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-body-sm ${
                    newType === option.key
                      ? 'border-primary-600 bg-primary-50 dark:bg-primary-600/10 text-gray-900 dark:text-gray-100'
                      : 'border-gray-200 dark:border-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
                  }`}
                >
                  <option.icon className="w-4 h-4 shrink-0" />
                  {option.label}
                </button>
              ))}
            </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') createRoom()
                if (e.key === 'Escape') setCreating(false)
              }}
              maxLength={40}
              autoFocus
              placeholder="Nome do chat"
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-800 rounded-xl placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:bg-white dark:focus:bg-gray-900 focus:border-gray-400 dark:focus:border-gray-500"
            />
            <button
              onClick={createRoom}
              disabled={!newName.trim() || isSaving}
              className="px-3 py-2 rounded-xl bg-primary-600 text-white text-body-sm font-medium hover:bg-primary-700 disabled:opacity-50 shrink-0"
            >
              {isSaving ? '...' : 'Criar'}
            </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <p className="p-4 text-body-sm text-gray-500 dark:text-gray-400">Carregando...</p>
        ) : rooms.length === 0 ? (
          <p className="p-4 text-body-sm text-gray-500 dark:text-gray-400">
            {query.length >= 2 ? `Nenhum chat com "${query}".` : 'Nenhum chat ainda.'}
          </p>
        ) : (
          rooms.map((room) => (
            <div
              key={room.id}
              className={`group flex items-center gap-2 px-3 py-3 cursor-pointer ${
                room.id === activeRoomId ? 'bg-gray-100 dark:bg-gray-800' : 'hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
              onClick={() => onSelect(room)}
            >
              {room.type === 'voice' ? (
                <Volume2 className="w-4 h-4 shrink-0 text-gray-400 dark:text-gray-500" />
              ) : (
                <Hash className="w-4 h-4 shrink-0 text-gray-400 dark:text-gray-500" />
              )}
              <div className="flex-1 min-w-0">
                <p
                  className={`text-body-sm truncate ${
                    room.id === activeRoomId ? 'font-semibold text-gray-900 dark:text-gray-100' : 'text-gray-900 dark:text-gray-100'
                  }`}
                >
                  {room.name}
                </p>
                {room.type === 'voice' && room.inCall > 0 ? (
                  // Com gente na chamada, os rostos dizem mais que o número:
                  // dá para reconhecer quem está antes de entrar.
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <div className="flex -space-x-1.5">
                      {room.inCallUsers.map((participant) => (
                        <span
                          key={participant.id}
                          title={participant.name}
                          className="rounded-full ring-2 ring-white dark:ring-gray-900"
                        >
                          <Avatar name={participant.name} src={participant.avatar} size={18} />
                        </span>
                      ))}
                    </div>
                    <span className="text-caption">
                      {room.inCall > room.inCallUsers.length
                        ? `+${room.inCall - room.inCallUsers.length} · ${room.inCall} na chamada`
                        : `${room.inCall} na chamada`}
                    </span>
                  </div>
                ) : (
                  <p className="text-caption">
                    {room.type === 'voice'
                      ? 'Chamada de voz/vídeo'
                      : `${room.messagesCount} ${room.messagesCount === 1 ? 'mensagem' : 'mensagens'}`}
                  </p>
                )}
              </div>

              {/* Só o criador vê a opção de apagar; a sala padrão não tem dono. */}
              {room.canDelete && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    removeRoom(room)
                  }}
                  title="Apagar chat"
                  aria-label="Apagar chat"
                  className="p-1 rounded-lg text-gray-400 dark:text-gray-500 hover:text-red-600 opacity-0 group-hover:opacity-100 shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default ChatRoomList
