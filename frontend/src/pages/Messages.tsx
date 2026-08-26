import { useState, useEffect, useRef } from 'react'
import { useQuery } from 'react-query'
import { useSocket } from '../contexts/SocketContext'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../services/api'
import { Search, MoreVertical, ArrowLeft, MessageCircle, Phone, Video } from 'lucide-react'
import useIsMobile from '../hooks/useIsMobile'
import Avatar from '../components/Avatar'
import ChatComposer from '../components/ChatComposer'
import { useCall } from '../contexts/CallContext'
import MediaViewer from '../components/MediaViewer'
import MediaAttachment, { MediaItem } from '../components/MediaAttachment'

interface Conversation {
  id: string
  user: {
    id: string
    name: string
    username: string
    avatar?: string
  }
  lastMessage: {
    content: string
    createdAt: string
    isFromMe: boolean
  }
  unreadCount: number
}

interface Message {
  id: string
  content: string
  image?: string | null
  media?: MediaItem | null
  isSticker?: boolean
  createdAt: string
  isFromMe: boolean
  senderId?: string
}

const Messages = () => {
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [typingUsers, setTypingUsers] = useState<Set<string>>(new Set())
  const [isTypingTimeout, setIsTypingTimeout] = useState<ReturnType<typeof setTimeout> | null>(null)
  const { socket } = useSocket()
  const { user } = useAuth()
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const isMobile = useIsMobile()
  const [viewing, setViewing] = useState<Message | null>(null)
  const [viewingUrl, setViewingUrl] = useState<string | null>(null)
  const { startCall, status: callStatus } = useCall()

  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      const messagesContainer = messagesEndRef.current.parentElement;
      if (messagesContainer) {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
      }
    }
  }

  const { data: conversations, isLoading } = useQuery<Conversation[]>(
    'conversations',
    async () => {
      const response = await api.get('/conversations')
      return response.data
    }
  )

  useQuery<Message[]>(
    ['messages', selectedConversation],
    async () => {
      if (!selectedConversation) return []
      const response = await api.get(`/conversations/${selectedConversation}/messages`)
      return response.data
    },
    {
      enabled: !!selectedConversation,
      onSuccess: (data) => {
        setMessages(data)
      }
    }
  )

  // Rola para baixo sempre que as mensagens mudarem
  useEffect(() => {
    scrollToBottom()
  }, [messages])

  useEffect(() => {
    if (socket && selectedConversation) {
      socket.emit('join-conversation', selectedConversation)
      
      socket.on('new-message', (message: Message) => {
        console.log('Socket message received:', message);
        // Só adiciona mensagens de OUTROS usuários via socket
        if (message.senderId && message.senderId !== user?.id) {
          const messageWithCorrectFlag = {
            ...message,
            isFromMe: false  // Sempre false para mensagens recebidas via socket
          };
          setMessages(prev => [...prev, messageWithCorrectFlag]);
        } else {
          console.log('Message ignored (from current user):', message.senderId, user?.id);
        }
      })

      // Eventos de digitação
      socket.on('user-typing', (data: { userId: string, conversationId: string, isTyping: boolean }) => {
        if (data.conversationId === selectedConversation && data.userId !== user?.id) {
          setTypingUsers(prev => {
            const newSet = new Set(prev)
            if (data.isTyping) {
              newSet.add(data.userId)
            } else {
              newSet.delete(data.userId)
            }
            return newSet
          })
        }
      })

      return () => {
        socket.emit('leave-conversation', selectedConversation)
        socket.off('new-message')
        socket.off('user-typing')
      }
    }
  }, [socket, selectedConversation, user?.id])

  // Cleanup timeout ao desmontar componente
  useEffect(() => {
    return () => {
      if (isTypingTimeout) {
        clearTimeout(isTypingTimeout)
      }
    }
  }, [isTypingTimeout])

  const sendMessage = async ({ content, image, stickerId }: { content: string; image: File | null; stickerId?: string }) => {
    if (!selectedConversation) return

    // Para o indicador de digitação ao enviar.
    if (socket) socket.emit('typing-stop', selectedConversation)
    if (isTypingTimeout) {
      clearTimeout(isTypingTimeout)
      setIsTypingTimeout(null)
    }

    const form = new FormData()
    form.append('content', content)
    if (image) form.append('image', image)
    if (stickerId) form.append('stickerId', stickerId)

    const response = await api.post(`/conversations/${selectedConversation}/messages`, form)

    // Só adiciona a mensagem localmente, não via socket (evita duplicação)
    setMessages(prev => [...prev, response.data])
  }

  // Sinaliza digitação enquanto o usuário escreve, com parada automática após
  // 2s de inatividade.
  const handleDraftChange = (value: string) => {
    if (!socket || !selectedConversation) return

    if (isTypingTimeout) clearTimeout(isTypingTimeout)

    if (!value.trim()) {
      socket.emit('typing-stop', selectedConversation)
      setIsTypingTimeout(null)
      return
    }

    socket.emit('typing-start', selectedConversation)
    setIsTypingTimeout(setTimeout(() => {
      socket.emit('typing-stop', selectedConversation)
    }, 2000))
  }

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffInDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24))
    
    if (diffInDays === 0) return 'Hoje'
    if (diffInDays === 1) return 'Ontem'
    if (diffInDays < 7) return `${diffInDays} dias atrás`
    
    return date.toLocaleDateString('pt-BR')
  }

  // Adicionar classe CSS para esconder barra de navegação no mobile quando em conversa
  useEffect(() => {
    if (isMobile && selectedConversation) {
      document.body.classList.add('hide-mobile-nav')
    } else {
      document.body.classList.remove('hide-mobile-nav')
    }
    
    // Cleanup ao desmontar componente
    return () => {
      document.body.classList.remove('hide-mobile-nav')
    }
  }, [isMobile, selectedConversation])

  // No desktop o chat ocupa toda a área de conteúdo, encostado no header:
  // -mx-6/-mt-4/-mb-6 cancelam o padding do <main> e a altura desconta os 80px
  // do header (h-20). Antes era max-w-6xl com h-[calc(100vh-200px)], o que
  // deixava faixas vazias dos lados e sobras em cima e embaixo.
  return (
    <div className={`${isMobile ? (selectedConversation ? 'h-screen' : 'h-[calc(100vh-128px)]') : '-mx-6 -mt-4 -mb-6 h-[calc(100vh-80px)]'}`}>
      <div className={`${isMobile ? 'h-full' : 'bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 h-full'} flex`}>
        {/* Lista de conversas */}
        <div         className={`${
          isMobile 
            ? selectedConversation 
              ? 'hidden' 
              : 'w-full bg-white dark:bg-gray-900' 
            : 'w-1/3 border-r border-gray-200 dark:border-gray-800'
        }`}>
          <div className="p-4 border-b border-gray-200 dark:border-gray-800">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4">Mensagens</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4 pointer-events-none" />
              <input
                type="text"
                placeholder="Pesquisar conversas..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-800 rounded-lg placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:bg-white dark:focus:bg-gray-900 focus:border-gray-400 dark:focus:border-gray-500"
              />
            </div>
          </div>
          
          <div className="overflow-y-auto h-[calc(100%-80px)]">
            {isLoading ? (
              <div className="p-4 space-y-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex items-center space-x-3 animate-pulse">
                    <div className="w-10 h-10 bg-gray-300 rounded-full"></div>
                    <div className="flex-1">
                      <div className="h-4 bg-gray-300 rounded w-24 mb-1"></div>
                      <div className="h-3 bg-gray-300 rounded w-32"></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-gray-200 dark:divide-gray-800">
                {conversations?.map((conversation) => (
                  <div
                    key={conversation.id}
                    onClick={() => setSelectedConversation(conversation.id)}
                    className={`p-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 ${
                      selectedConversation === conversation.id ? 'bg-gray-100 dark:bg-gray-800' : ''
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <div className="relative">
                        <Avatar name={conversation.user.name} src={conversation.user.avatar} size={40} />
                        {conversation.unreadCount > 0 && (
                          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                            {conversation.unreadCount}
                          </span>
                        )}
                      </div>
                      
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <p className="font-medium text-gray-900 dark:text-gray-100 truncate">
                            {conversation.user.name}
                          </p>
                          {conversation.lastMessage && (
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                              {formatDate(conversation.lastMessage.createdAt)}
                            </span>
                          )}
                        </div>
                        <p className={`text-sm truncate ${
                          conversation.lastMessage?.isFromMe ? 'text-gray-500 dark:text-gray-400' : 'text-gray-900 dark:text-gray-100'
                        }`}>
                          {conversation.lastMessage ? (
                            <>
                              {conversation.lastMessage.isFromMe ? 'Você: ' : ''}
                              {conversation.lastMessage.content}
                            </>
                          ) : (
                            <span className="text-gray-400 dark:text-gray-500 italic">Nenhuma mensagem ainda</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Área de mensagens */}
        <div className={`${
          isMobile 
            ? selectedConversation 
              ? 'w-full h-screen bg-white dark:bg-gray-900 flex flex-col' 
              : 'hidden' 
            : 'flex-1'
        } ${!isMobile ? 'flex flex-col' : ''}`}>
          {selectedConversation ? (
            <>
              {/* Header da conversa */}
              <div className={`${isMobile ? 'fixed top-0 left-0 right-0 z-50 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800' : ''} p-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between`}>
                {isMobile && (
                  <button
                    onClick={() => setSelectedConversation(null)}
                    className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full"
                  >
                    <ArrowLeft className="w-5 h-5 text-gray-600 dark:text-gray-400" />
                  </button>
                )}
                <div className="flex items-center space-x-3">
                  <Avatar
                    name={conversations?.find(c => c.id === selectedConversation)?.user.name}
                    src={conversations?.find(c => c.id === selectedConversation)?.user.avatar}
                    size={isMobile ? 40 : 32}
                  />
                  <div>
                    <p className={`${isMobile ? 'text-heading-xs' : 'font-medium'} text-gray-900 dark:text-gray-100`}>
                      {conversations?.find(c => c.id === selectedConversation)?.user.name}
                    </p>
                    <p className="text-caption">
                      @{conversations?.find(c => c.id === selectedConversation)?.user.username}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {/* Chamadas: desabilitadas enquanto já existe uma em curso. */}
                  <button
                    onClick={() => {
                      const other = conversations?.find(c => c.id === selectedConversation)?.user
                      if (other) startCall(other, 'audio')
                    }}
                    disabled={callStatus !== 'idle'}
                    title="Chamada de voz"
                    aria-label="Chamada de voz"
                    className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40"
                  >
                    <Phone className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => {
                      const other = conversations?.find(c => c.id === selectedConversation)?.user
                      if (other) startCall(other, 'video')
                    }}
                    disabled={callStatus !== 'idle'}
                    title="Chamada de vídeo"
                    aria-label="Chamada de vídeo"
                    className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40"
                  >
                    <Video className="w-5 h-5" />
                  </button>
                  <button className="p-2 rounded-full text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800">
                    <MoreVertical className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Mensagens */}
              <div className={`flex-1 overflow-y-auto space-y-4 messages-area ${isMobile ? 'pt-20 pb-24 px-4 h-screen' : 'p-4'}`}>
                {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${message.isFromMe ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-xs lg:max-w-md rounded-lg ${
                          // Sem texto (figurinha ou imagem sozinha) o balão fica
                          // transparente — o fundo colorido atrapalharia a imagem.
                          message.content ? 'px-4 py-2' : ''
                        } ${
                          !message.content
                            ? ''
                            : message.isFromMe
                              ? 'bg-primary-600 text-white'
                              : 'bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                        }`}
                      >
                        {message.media && (
                          <div className="mb-1 max-w-sm">
                            <MediaAttachment item={message.media} onOpenImage={setViewingUrl} />
                          </div>
                        )}

                        {message.image && (
                          <button
                            onClick={() => setViewing(message)}
                            title={message.isSticker ? 'Ver figurinha' : 'Ver imagem'}
                            className="block"
                          >
                            <img
                              src={message.image}
                              alt={message.isSticker ? 'Figurinha' : 'Imagem enviada'}
                              className={
                                message.isSticker
                                  ? 'mb-1 h-28 w-28 object-contain'
                                  : 'mb-1 max-h-64 rounded-lg object-cover'
                              }
                            />
                          </button>
                        )}
                        {message.content && <p className="text-sm">{message.content}</p>}
                        <p className={`text-xs mt-1 ${
                          !message.content
                            ? 'text-gray-500 dark:text-gray-400'
                            : message.isFromMe ? 'text-primary-200' : 'text-gray-500 dark:text-gray-400'
                        }`}>
                          {formatTime(message.createdAt)}
                        </p>
                      </div>
                    </div>
                ))}
                
                {/* Indicador de digitação */}
                {typingUsers.size > 0 && (
                  <div className="flex justify-start">
                    <div className="bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-gray-100 max-w-xs px-4 py-2 rounded-lg">
                      <div className="flex items-center space-x-1 typing-dots">
                        <span className="w-2 h-2 bg-gray-500 rounded-full"></span>
                        <span className="w-2 h-2 bg-gray-500 rounded-full"></span>
                        <span className="w-2 h-2 bg-gray-500 rounded-full"></span>
                      </div>
                    </div>
                  </div>
                )}
                
                <div ref={messagesEndRef} />
              </div>

              {/* Compositor com menu de anexos */}
              <div className={isMobile ? 'fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-gray-900' : ''}>
                <ChatComposer
                  onSend={sendMessage}
                  onDraftChange={handleDraftChange}
                  placeholder="Digite sua mensagem..."
                />
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <MessageCircle className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
                  Selecione um contato
                </h3>
                <p className="text-gray-500 dark:text-gray-400">
                  Escolha uma conversa na lista ao lado para começar a conversar
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      {viewingUrl && (
        <MediaViewer image={viewingUrl} onClose={() => setViewingUrl(null)} />
      )}

      {viewing?.image && (
        <MediaViewer
          image={viewing.image}
          isSticker={viewing.isSticker}
          messageId={viewing.id}
          scope="direct"
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  )
}

export default Messages
