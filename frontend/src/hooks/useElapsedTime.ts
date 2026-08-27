import { useEffect, useRef, useState } from 'react'

/**
 * Conta quanto tempo faz que algo está ativo, no formato mm:ss (ou h:mm:ss).
 *
 * Guarda o instante em que começou e recalcula a cada segundo, em vez de somar
 * 1 a um contador. Somar acumula erro: `setInterval` atrasa, e navegadores
 * seguram os timers de abas em segundo plano — depois de meia hora minimizado,
 * um contador somado estaria bem atrás do relógio.
 */
export default function useElapsedTime(active: boolean): string | null {
  const startedAt = useRef<number | null>(null)
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    if (!active) {
      startedAt.current = null
      setSeconds(0)
      return
    }

    startedAt.current = Date.now()
    setSeconds(0)

    const tick = () => {
      if (startedAt.current) {
        setSeconds(Math.floor((Date.now() - startedAt.current) / 1000))
      }
    }

    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [active])

  if (!active) return null

  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = seconds % 60

  const pad = (value: number) => String(value).padStart(2, '0')

  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(rest)}` : `${pad(minutes)}:${pad(rest)}`
}
