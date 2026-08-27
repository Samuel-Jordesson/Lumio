import { useEffect } from 'react'
import { useQuery, useQueryClient } from 'react-query'
import { api } from '../services/api'
import { useSocket } from '../contexts/SocketContext'
import { useAuth } from '../contexts/AuthContext'

interface UnreadSummary {
  count: number
  conversations: number
}

/**
 * Total de mensagens não lidas, para o selo do menu lateral.
 *
 * A contagem é recarregada quando uma mensagem chega pelo socket, e não por
 * consulta repetida em intervalo fixo: o servidor já avisa, e ficar perguntando
 * de segundo em segundo gastaria requisição à toa.
 *
 * O `refetchInterval` longo é só uma rede de segurança para o caso de o socket
 * cair sem que a reconexão avise.
 */
export default function useUnreadMessages(): number {
  const { socket } = useSocket()
  const { isAuthenticated } = useAuth()
  const queryClient = useQueryClient()

  const { data } = useQuery<UnreadSummary>(
    'unread-messages',
    async () => (await api.get('/conversations/unread-count')).data,
    {
      enabled: isAuthenticated,
      refetchInterval: 60000,
      // Voltar para a aba costuma vir junto de "será que chegou algo?".
      refetchOnWindowFocus: true
    }
  )

  useEffect(() => {
    if (!socket) return

    const refresh = () => {
      queryClient.invalidateQueries('unread-messages')
      queryClient.invalidateQueries('conversations')
    }

    socket.on('new-message', refresh)
    return () => {
      socket.off('new-message', refresh)
    }
  }, [socket, queryClient])

  return data?.count ?? 0
}
