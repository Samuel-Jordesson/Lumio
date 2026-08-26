// Espelho de backend/src/lib/levels.js.
//
// A conta é repetida aqui de propósito: assim a interface desenha o nível a
// partir do `xp` que já vem em qualquer resposta da API, sem precisar de um
// campo extra em cada payload nem de uma requisição só para isso. As duas
// versões precisam andar juntas — mudar a curva exige mudar os dois arquivos.

export const MAX_LEVEL = 1000
const FACTOR = 20

export interface LevelInfo {
  xp: number
  level: number
  xpIntoLevel: number
  xpForNextLevel: number
  progress: number
}

/** XP acumulado necessário para alcançar determinado nível. */
export function totalXpForLevel(level: number): number {
  if (level <= 1) return 0
  return FACTOR * (level - 1) ** 2
}

/** Nível correspondente a uma quantidade de XP. */
export function levelFromXp(xp?: number | null): number {
  const points = Math.max(0, Math.floor(xp || 0))
  return Math.min(Math.floor(Math.sqrt(points / FACTOR)) + 1, MAX_LEVEL)
}

/** Nível, progresso e quanto falta — tudo que o distintivo precisa desenhar. */
export function levelInfo(xp?: number | null): LevelInfo {
  const points = Math.max(0, Math.floor(xp || 0))
  const level = levelFromXp(points)

  if (level >= MAX_LEVEL) {
    return { xp: points, level: MAX_LEVEL, progress: 1, xpIntoLevel: 0, xpForNextLevel: 0 }
  }

  const floor = totalXpForLevel(level)
  const ceiling = totalXpForLevel(level + 1)
  const span = ceiling - floor

  return {
    xp: points,
    level,
    xpIntoLevel: points - floor,
    xpForNextLevel: span,
    progress: span > 0 ? (points - floor) / span : 0
  }
}

/**
 * Faixas de cor por nível.
 *
 * A cor muda em degraus, não continuamente: assim dá para reconhecer de longe
 * "essa pessoa é roxa" como se reconhece uma patente, e subir de faixa vira uma
 * conquista visível.
 */
export function levelColor(level: number): string {
  if (level >= 750) return '#f59e0b' // dourado
  if (level >= 500) return '#ef4444' // vermelho
  if (level >= 250) return '#a855f7' // roxo
  if (level >= 100) return '#3b82f6' // azul
  if (level >= 50) return '#06b6d4'  // ciano
  if (level >= 10) return '#22c55e'  // verde
  return '#94a3b8'                   // cinza: começando
}
