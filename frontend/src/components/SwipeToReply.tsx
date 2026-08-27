import { useRef, useState } from 'react'
import { Reply } from 'lucide-react'

interface SwipeToReplyProps {
  onReply: () => void
  children: React.ReactNode
  className?: string
}

// Distância que o dedo precisa percorrer para valer como "responder". Curta
// demais dispara sem querer ao rolar a conversa; longa demais cansa.
const THRESHOLD = 56

// Além deste ponto a mensagem não anda mais, para o gesto não virar arrastar.
const MAX_DRAG = 80

/**
 * Responder a uma mensagem: botão no desktop, arrastar para o lado no celular.
 *
 * No celular não existe passar o mouse por cima, e um menu de contexto exigiria
 * segurar o dedo — o arrastar é o gesto que as pessoas já conhecem do WhatsApp.
 *
 * O gesto só começa quando o movimento é claramente horizontal. Sem essa
 * checagem, qualquer rolagem vertical da conversa arrastaria as mensagens de
 * lado no caminho.
 */
const SwipeToReply: React.FC<SwipeToReplyProps> = ({ onReply, children, className = '' }) => {
  const [offset, setOffset] = useState(0)
  const start = useRef<{ x: number; y: number } | null>(null)
  const horizontal = useRef<boolean | null>(null)

  const onTouchStart = (event: React.TouchEvent) => {
    const touch = event.touches[0]
    start.current = { x: touch.clientX, y: touch.clientY }
    horizontal.current = null
  }

  const onTouchMove = (event: React.TouchEvent) => {
    if (!start.current) return

    const touch = event.touches[0]
    const dx = touch.clientX - start.current.x
    const dy = touch.clientY - start.current.y

    // Decide a direção uma vez, nos primeiros pixels, e mantém a decisão até o
    // fim do gesto — senão o movimento oscila entre rolar e arrastar.
    if (horizontal.current === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      horizontal.current = Math.abs(dx) > Math.abs(dy)
    }

    if (!horizontal.current) return

    // Só para a direita, como no WhatsApp.
    setOffset(Math.max(0, Math.min(dx, MAX_DRAG)))
  }

  const onTouchEnd = () => {
    if (horizontal.current && offset >= THRESHOLD) onReply()

    setOffset(0)
    start.current = null
    horizontal.current = null
  }

  const armado = offset >= THRESHOLD

  return (
    <div className={`relative group ${className}`}>
      {/* Ícone que aparece por trás conforme a mensagem desliza. */}
      {offset > 0 && (
        <span
          className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center justify-center"
          style={{ opacity: Math.min(offset / THRESHOLD, 1) }}
        >
          <Reply
            className={`w-5 h-5 ${armado ? 'text-primary-600' : 'text-gray-400 dark:text-gray-500'}`}
          />
        </span>
      )}

      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        // Sem transição durante o arrasto, senão a mensagem fica atrás do dedo;
        // com transição na volta, para não saltar de repente.
        className={offset ? '' : 'transition-transform duration-200 motion-reduce:transition-none'}
      >
        {children}
      </div>

      {/* No desktop o botão aparece ao passar o mouse pela mensagem. */}
      <button
        onClick={onReply}
        title="Responder"
        aria-label="Responder"
        className="hidden md:flex absolute -top-1 right-1 items-center justify-center w-7 h-7 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 opacity-0 group-hover:opacity-100 focus:opacity-100"
      >
        <Reply className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}

export default SwipeToReply
