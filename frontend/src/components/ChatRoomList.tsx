import { useState } from 'react'
import { useQuery, useQueryClient } from 'react-query'
import { Search, Plus, Hash, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '../services/api'

export interface ChatRoom {
  id: string
  name: string
  description?: string | null
  messagesCount: number
  isOwner: boolean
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
  const [isSaving, setIsSaving] = useState(false)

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
      const { data } = await api.post('/global-chat/rooms', { name })
      await queryClient.invalidateQueries('chat-rooms')
      setNewName('')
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
      <div className="p-3 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar chat"
              className="w-full pl-9 pr-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-gray-400"
            />
          </div>

          <button
            onClick={() => setCreating((open) => !open)}
            title="Criar chat"
            aria-label="Criar chat"
            className="p-2 rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 shrink-0"
          >
            {creating ? <X className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
          </button>
        </div>

        {creating && (
          <div className="mt-2 flex items-center gap-2">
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
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl placeholder:text-gray-400 focus:outline-none focus:bg-white focus:border-gray-400"
            />
            <button
              onClick={createRoom}
              disabled={!newName.trim() || isSaving}
              className="px-3 py-2 rounded-xl bg-primary-600 text-white text-body-sm font-medium hover:bg-primary-700 disabled:opacity-50 shrink-0"
            >
              {isSaving ? '...' : 'Criar'}
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <p className="p-4 text-body-sm text-gray-500">Carregando...</p>
        ) : rooms.length === 0 ? (
          <p className="p-4 text-body-sm text-gray-500">
            {query.length >= 2 ? `Nenhum chat com "${query}".` : 'Nenhum chat ainda.'}
          </p>
        ) : (
          rooms.map((room) => (
            <div
              key={room.id}
              className={`group flex items-center gap-2 px-3 py-3 cursor-pointer ${
                room.id === activeRoomId ? 'bg-gray-100' : 'hover:bg-gray-50'
              }`}
              onClick={() => onSelect(room)}
            >
              <Hash className="w-4 h-4 shrink-0 text-gray-400" />
              <div className="flex-1 min-w-0">
                <p
                  className={`text-body-sm truncate ${
                    room.id === activeRoomId ? 'font-semibold text-gray-900' : 'text-gray-900'
                  }`}
                >
                  {room.name}
                </p>
                <p className="text-caption">
                  {room.messagesCount} {room.messagesCount === 1 ? 'mensagem' : 'mensagens'}
                </p>
              </div>

              {/* Só o criador vê a opção de apagar; a sala padrão não tem dono. */}
              {room.isOwner && (
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    removeRoom(room)
                  }}
                  title="Apagar chat"
                  aria-label="Apagar chat"
                  className="p-1 rounded-lg text-gray-400 hover:text-red-600 opacity-0 group-hover:opacity-100 shrink-0"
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
