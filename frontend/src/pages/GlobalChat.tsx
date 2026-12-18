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
import { useVoiceRoom } from '../contexts/VoiceRoomContext'
import { REALTIME_ENABLED, POLL_MS } from '../config'
import { Volume2, Video as VideoIcon } from 'lucide-react'
import RichText from '../components/RichText'
import SharedPostCard, { SharedPost } from '../components/SharedPostCard'
import ReplyQuote, { ReplyTarget } from '../components/ReplyQuote'
import SwipeToReply from '../components/SwipeToReply'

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
  sharedPost?: SharedPost | null
  replyTo?: ReplyTarget | null
  createdAt: string
  user: ChatUser
}

const GlobalChat = () => {
  const [room, setRoom] = useState<ChatRoom | null>(null)
  const [messages, setMessages] = useState<GlobalMessage[]>([])
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [viewing, setViewing] = useState<GlobalMessage | null>(null)
  const [viewingUrl, setViewingUrl] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [cursor, setCursor] = useState<string | null>(null)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)

  const { user } = useAuth()
  const { join: joinVoice, connected: inVoiceCall, roomId: activeVoiceRoom } = useVoiceRoom()
  const { socket } = useSocket()
  const isMobile = useIsMobile()
  const bottomRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [])

  // Recarrega ao trocar de sala.
  useEffect(() => {
    if (!room || room.type === 'voice') return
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

  // Sem tempo real (Vercel): busca as mensagens mais recentes de tempos em
  // tempos e acrescenta só as que ainda não estão na tela.
  useEffect(() => {
    if (REALTIME_ENABLED || !room || room.type === 'voice') return

    const timer = setInterval(async () => {
      try {
        const { data } = await api.get(`/global-chat/rooms/${room.id}/messages`)
        setMessages((prev) => {
          const known = new Set(prev.map((item) => item.id))
          const fresh = (data.messages as GlobalMessage[]).filter((item) => !known.has(item.id))
          return fresh.length ? [...prev, ...fresh] : prev
        })
      } catch {
        // Tenta de novo na próxima volta.
      }
    }, POLL_MS)

    return () => clearInterval(timer)
  }, [room])

  // Entra na sala e escuta as mensagens dos outros.
  useEffect(() => {
    if (!socket || !room || room.type === 'voice') return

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

  const send = async ({
    content,
    image,
    stickerId,
    replyToId
  }: { content: string; image: File | null; stickerId?: string; replyToId?: string }) => {
    if (!room) return

    const form = new FormData()
    form.append('content', content)
    if (image) form.append('image', image)
    if (stickerId) form.append('stickerId', stickerId)
    if (replyToId) form.append('replyToId', replyToId)

    const { data } = await api.post(`/global-chat/rooms/${room.id}/messages`, form)
    setMessages((prev) => [...prev, data])
    setReplyTo(null)
  }

  const formatTime = (value: string) =>
    new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

  return (
    <div
      className={`${
        isMobile ? '-mx-4 -mt-4 -mb-20 h-[calc(100vh-128px)]' : '-mx-6 -mt-4 -mb-6 h-[calc(100vh-80px)]'
      } flex bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800`}
    >
      {/* Lista de salas. No mobile só aparece enquanto nenhuma está aberta. */}
      {(!isMobile || !room) && (
        <ChatRoomList
          activeRoomId={room?.id ?? null}
          onSelect={setRoom}
          className={isMobile ? 'w-full' : 'w-72 shrink-0 border-r border-gray-200 dark:border-gray-800'}
        />
      )}

      {/* Conversa */}
      {(!isMobile || room) && (
      <div className="flex-1 min-w-0 flex flex-col">
      {!room ? (
        <div className="flex-1 flex items-center justify-center px-6 text-center">
          <p className="text-body-sm text-gray-500 dark:text-gray-400">
            Escolha um chat na lista ao lado para começar a conversar.
          </p>
        </div>
      ) : room.type === 'voice' ? (
        /* Sala de chamada: sem mensagens, só a entrada na conversa. */
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4">
          <div className="p-4 rounded-full bg-gray-100 dark:bg-gray-800">
            <Volume2 className="w-8 h-8 text-gray-500 dark:text-gray-400" />
          </div>

          <div>
            <h1 className="text-heading-sm text-gray-900 dark:text-gray-100">{room.name}</h1>
            <p className="text-body-sm text-gray-500 dark:text-gray-400">
              {room.inCall > 0
                ? `${room.inCall} ${room.inCall === 1 ? 'pessoa' : 'pessoas'} na chamada`
                : 'Ninguém na chamada ainda'}
            </p>
          </div>

          {!REALTIME_ENABLED ? (
            <p className="text-body-sm text-gray-500 dark:text-gray-400">
              Chamadas não estão disponíveis nesta versão do Lumio.
            </p>
          ) : inVoiceCall && activeVoiceRoom === room.id ? (
            <p className="text-body-sm text-gray-500 dark:text-gray-400">
              Você já está nesta chamada.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => joinVoice(room.id, room.name, false)}
                disabled={inVoiceCall}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 text-white text-body-sm font-medium hover:bg-primary-700 disabled:opacity-50"
              >
                <Volume2 className="w-4 h-4" />
                Entrar só com voz
              </button>
              <button
                onClick={() => joinVoice(room.id, room.name, true)}
                disabled={inVoiceCall}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-gray-100 text-body-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
              >
                <VideoIcon className="w-4 h-4" />
                Entrar com vídeo
              </button>
            </div>
          )}

          {inVoiceCall && activeVoiceRoom !== room.id && (
            <p className="text-caption">Saia da chamada atual para entrar nesta.</p>
          )}
        </div>
      ) : (
        <>
      <div className="px-4 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center gap-3">
        {isMobile && (
          <button onClick={() => setRoom(null)} className="text-body-sm text-primary-600">
            Voltar
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-heading-sm text-gray-900 dark:text-gray-100 truncate">{room.name}</h1>
          <p className="text-body-sm text-gray-500 dark:text-gray-400 truncate">
            {room.description || 'Qualquer pessoa do Lumio pode conversar aqui.'}
          </p>
        </div>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {isLoading ? (
          <p className="text-center text-body-sm text-gray-500 dark:text-gray-400 py-8">Carregando conversa...</p>
        ) : messages.length === 0 ? (
          <p className="text-center text-body-sm text-gray-500 dark:text-gray-400 py-8">
            Nenhuma mensagem ainda. Diga alguma coisa!
          </p>
        ) : (
          <>
            {hasMore && (
              <button
                onClick={loadOlder}
                disabled={isLoadingOlder}
                className="w-full py-2 text-body-sm text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 disabled:opacity-50"
              >
                {isLoadingOlder ? 'Carregando...' : 'Ver mensagens anteriores'}
              </button>
            )}

            {messages.map((message) => {
              const isMine = message.user.id === user?.id

              return (
                <SwipeToReply
                  key={message.id}
                  onReply={() =>
                    setReplyTo({
                      id: message.id,
                      content: message.content,
                      isSticker: message.isSticker,
                      mediaKind: message.isSticker ? 'sticker' : message.media?.kind ?? null,
                      author: message.user
                    })
                  }
                >
                <div className={`flex gap-3 ${isMine ? 'flex-row-reverse' : ''}`}>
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
                              : 'max-h-64 rounded-xl border border-gray-200 dark:border-gray-800 object-cover'
                          }
                        />
                      </button>
                    )}

                    {/* O balão aparece com texto OU com publicação compartilhada.
                        Um compartilhamento chega sem texto nenhum, e a condição
                        anterior o deixava invisível. */}
                    {(message.content || message.sharedPost || message.replyTo) && (
                      <div
                        className={`mt-1 px-3 py-2 rounded-xl text-body-sm whitespace-pre-wrap break-words ${
                          isMine ? 'bg-primary-600 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                        }`}
                      >
                        {message.replyTo && (
                          <ReplyQuote
                            reply={message.replyTo}
                            meId={user?.id}
                            onOwnBubble={isMine}
                            className="mb-1.5"
                          />
                        )}
                        {message.sharedPost && (
                          <div className={message.content ? 'mb-2' : ''}>
                            <SharedPostCard
                              post={message.sharedPost}
                              sharedBy={message.user}
                              sharedByMe={isMine}
                            />
                          </div>
                        )}
                        {message.content && (
                          <RichText linkClassName={isMine ? 'underline decoration-white/60' : undefined}>
                            {message.content}
                          </RichText>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                </SwipeToReply>
              )
            })}
          </>
        )}

        <div ref={bottomRef} />
      </div>

      <ChatComposer
        onSend={send}
        placeholder={`Escreva em ${room.name}...`}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        meId={user?.id}
      />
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
