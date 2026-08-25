import { useState, useEffect, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { useSocket } from '../contexts/SocketContext'
import useIsMobile from '../hooks/useIsMobile'
import Avatar from '../components/Avatar'
import ChatComposer from '../components/ChatComposer'
import MediaViewer from '../components/MediaViewer'
import MediaAttachment, { MediaItem } from '../components/MediaAttachment'
import ChatRoomList, { ChatRoom } from '../components/ChatRoomList'

interface ChatUser {
  id: string
  name: string
  username: string
  avatar?: string
}

interface GlobalMessage {
  id: string
  roomId: string
  content: string
  image?: string | null
  media?: MediaItem | null
  isSticker?: boolean
  createdAt: string
  user: ChatUser
}

const GlobalChat = () => {
  const [room, setRoom] = useState<ChatRoom | null>(null)
  const [messages, setMessages] = useState<GlobalMessage[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [viewing, setViewing] = useState<GlobalMessage | null>(null)
  const [viewingUrl, setViewingUrl] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [cursor, setCursor] = useState<string | null>(null)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)

  const { user } = useAuth()
  const { socket } = useSocket()
  const isMobile = useIsMobile()
  const bottomRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [])

  // Recarrega ao trocar de sala.
  useEffect(() => {
    if (!room) return
    let active = true

    setIsLoading(true)
    setMessages([])

    const load = async () => {
      try {
        const { data } = await api.get(`/global-chat/rooms/${room.id}/messages`)
        if (!active) return
        setMessages(data.messages)
        setHasMore(data.hasMore)
        setCursor(data.nextCursor)
      } catch (error) {
        console.error('Erro ao carregar o chat:', error)
      } finally {
        if (active) setIsLoading(false)
      }
    }

    load()
    return () => { active = false }
  }, [room])

  // Entra na sala e escuta as mensagens dos outros.
  useEffect(() => {
    if (!socket || !room) return

    socket.emit('join-global-chat', room.id)

    const onMessage = (message: GlobalMessage) => {
      // Ignora mensagem de outra sala (pode chegar durante a troca) e protege
      // contra duplicata quando a mesma conta está aberta em duas abas.
      if (message.roomId !== room.id) return
      setMessages((prev) =>
        prev.some((item) => item.id === message.id) ? prev : [...prev, message]
      )
    }

    socket.on('global-message', onMessage)

    return () => {
      socket.emit('leave-global-chat', room.id)
      socket.off('global-message', onMessage)
    }
  }, [socket, room])

  useEffect(() => {
    if (!isLoadingOlder) scrollToBottom()
  }, [messages, isLoadingOlder, scrollToBottom])

  const loadOlder = async () => {
    if (!cursor || isLoadingOlder) return

    setIsLoadingOlder(true)
    const list = listRef.current
    const previousHeight = list?.scrollHeight ?? 0

    try {
      const { data } = await api.get(`/global-chat/rooms/${room?.id}/messages`, {
        params: { before: cursor }
      })
      setMessages((prev) => [...data.messages, ...prev])
      setHasMore(data.hasMore)
      setCursor(data.nextCursor)

      // Mantém a posição de leitura: o conteúdo cresceu para cima.
      requestAnimationFrame(() => {
        if (list) list.scrollTop = list.scrollHeight - previousHeight
        setIsLoadingOlder(false)
      })
    } catch (error) {
      console.error('Erro ao carregar mensagens anteriores:', error)
      setIsLoadingOlder(false)
    }
  }

  const send = async ({ content, image, stickerId }: { content: string; image: File | null; stickerId?: string }) => {
    if (!room) return

    const form = new FormData()
    form.append('content', content)
    if (image) form.append('image', image)
    if (stickerId) form.append('stickerId', stickerId)

    const { data } = await api.post(`/global-chat/rooms/${room.id}/messages`, form)
    setMessages((prev) => [...prev, data])
  }

  const formatTime = (value: string) =>
    new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="-mx-6 -mt-4 -mb-6 h-[calc(100vh-80px)] flex bg-white border-t border-gray-200">
      {/* Lista de salas. No mobile só aparece enquanto nenhuma está aberta. */}
      {(!isMobile || !room) && (
        <ChatRoomList
          activeRoomId={room?.id ?? null}
          onSelect={setRoom}
          className={isMobile ? 'w-full' : 'w-72 shrink-0 border-r border-gray-200'}
        />
      )}

      {/* Conversa */}
      {(!isMobile || room) && (
      <div className="flex-1 min-w-0 flex flex-col">
      {!room ? (
        <div className="flex-1 flex items-center justify-center px-6 text-center">
          <p className="text-body-sm text-gray-500">
            Escolha um chat na lista ao lado para começar a conversar.
          </p>
        </div>
      ) : (
        <>
      <div className="px-4 py-4 border-b border-gray-200 flex items-center gap-3">
        {isMobile && (
          <button onClick={() => setRoom(null)} className="text-body-sm text-primary-600">
            Voltar
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-heading-sm text-gray-900 truncate">{room.name}</h1>
          <p className="text-body-sm text-gray-500 truncate">
            {room.description || 'Qualquer pessoa do Lumio pode conversar aqui.'}
          </p>
        </div>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {isLoading ? (
          <p className="text-center text-body-sm text-gray-500 py-8">Carregando conversa...</p>
        ) : messages.length === 0 ? (
          <p className="text-center text-body-sm text-gray-500 py-8">
            Nenhuma mensagem ainda. Diga alguma coisa!
          </p>
        ) : (
          <>
            {hasMore && (
              <button
                onClick={loadOlder}
                disabled={isLoadingOlder}
                className="w-full py-2 text-body-sm text-gray-600 hover:text-gray-900 disabled:opacity-50"
              >
                {isLoadingOlder ? 'Carregando...' : 'Ver mensagens anteriores'}
              </button>
            )}

            {messages.map((message) => {
              const isMine = message.user.id === user?.id

              return (
                <div key={message.id} className={`flex gap-3 ${isMine ? 'flex-row-reverse' : ''}`}>
                  <Link to={`/profile/${message.user.username}`} className="shrink-0">
                    <Avatar name={message.user.name} src={message.user.avatar} size={36} />
                  </Link>

                  <div className={`max-w-[min(75%,30rem)] ${isMine ? 'items-end text-right' : ''} flex flex-col`}>
                    {/* No chat geral o autor precisa ficar claro, inclusive para
                        as próprias mensagens quando alguém tem nome parecido. */}
                    <span className="text-caption">
                      {isMine ? 'Você' : message.user.name} · {formatTime(message.createdAt)}
                    </span>
                    {message.media && (
                      <div className={`mt-1 max-w-sm ${isMine ? 'self-end' : 'self-start'}`}>
                        <MediaAttachment item={message.media} onOpenImage={setViewingUrl} />
                      </div>
                    )}

                    {message.image && (
                      <button
                        onClick={() => setViewing(message)}
                        className={isMine ? 'mt-1 self-end' : 'mt-1 self-start'}
                        title={message.isSticker ? 'Ver figurinha' : 'Ver imagem'}
                      >
                        <img
                          src={message.image}
                          alt={message.isSticker ? 'Figurinha' : 'Imagem enviada no chat'}
                          className={
                            message.isSticker
                              // Figurinha é bem menor que foto e sem moldura,
                              // como no WhatsApp.
                              ? 'h-28 w-28 object-contain'
                              : 'max-h-64 rounded-xl border border-gray-200 object-cover'
                          }
                        />
                      </button>
                    )}

                    {message.content && (
                      <div
                        className={`mt-1 px-3 py-2 rounded-xl text-body-sm whitespace-pre-wrap break-words ${
                          isMine ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-900'
                        }`}
                      >
                        {message.content}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </>
        )}

        <div ref={bottomRef} />
      </div>

      <ChatComposer onSend={send} placeholder={`Escreva em ${room.name}...`} />
        </>
      )}
      </div>
      )}

      {viewingUrl && (
        <MediaViewer image={viewingUrl} onClose={() => setViewingUrl(null)} />
      )}

      {viewing?.image && (
        <MediaViewer
          image={viewing.image}
          isSticker={viewing.isSticker}
          messageId={viewing.id}
          scope="global"
          onClose={() => setViewing(null)}
        />
      )}

    </div>
  )
}

export default GlobalChat
