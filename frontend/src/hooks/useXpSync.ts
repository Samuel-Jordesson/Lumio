import { useEffect } from 'react'
import toast from 'react-hot-toast'
import { useSocket } from '../contexts/SocketContext'
import { useAuth } from '../contexts/AuthContext'

/**
 * Mantém o XP do usuário atualizado enquanto ele usa o app.
 *
 * Os pontos são creditados no servidor como efeito colateral de outras ações
 * (mandar mensagem, publicar, sair de uma chamada), então não há resposta HTTP
 * onde encaixar o valor novo em todos os casos. O servidor avisa por socket e
 * aqui o estado local acompanha, sem recarregar a página.
 */
export default function useXpSync() {
  const { socket } = useSocket()
  const { applyXp } = useAuth()

  useEffect(() => {
    if (!socket) return

    const onXp = ({ xp, level, leveledUp }: { xp: number; level: number; leveledUp: boolean }) => {
      applyXp(xp)

      // Ganhar pontos acontece o tempo todo e não merece aviso. Mudar de nível
      // acontece raramente e é a única parte que vale interromper a pessoa.
      if (leveledUp) {
        toast.success(`Você subiu para o nível ${level}!`, { duration: 5000 })
      }
    }

    socket.on('xp:update', onXp)
    return () => {
      socket.off('xp:update', onXp)
    }
  }, [socket, applyXp])
}
