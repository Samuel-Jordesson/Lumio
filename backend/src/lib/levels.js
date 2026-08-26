// Sistema de níveis do Lumio.
//
// Cada ação rende pontos (XP). O nível NÃO é guardado no banco: ele é sempre
// calculado a partir do XP. Guardar os dois abriria espaço para eles
// discordarem — bastaria uma atualização falhar no meio.
//
// A curva é quadrática: o custo de cada nível cresce de forma constante, então
// os primeiros vêm rápido (bom para quem está começando) e os últimos são
// realmente difíceis.
//
//   XP total para chegar ao nível N = 20 * (N - 1)^2
//
// Como a fórmula é invertível, descobrir o nível a partir do XP é uma raiz
// quadrada — sem laço. Isso importa porque o nível é calculado para cada autor
// de cada post do feed.

const MAX_LEVEL = 1000;
const FACTOR = 20;

/** XP acumulado necessário para alcançar determinado nível. */
function totalXpForLevel(level) {
  if (level <= 1) return 0;
  return FACTOR * (level - 1) ** 2;
}

/** Nível correspondente a uma quantidade de XP. */
function levelFromXp(xp) {
  const points = Math.max(0, Math.floor(xp || 0));
  const level = Math.floor(Math.sqrt(points / FACTOR)) + 1;
  return Math.min(level, MAX_LEVEL);
}

/**
 * Nível, progresso e quanto falta — tudo que a interface precisa mostrar.
 *
 * No nível máximo o progresso trava em 1: não existe "próximo nível", e mostrar
 * uma barra parada em zero pareceria um bug.
 */
function levelInfo(xp) {
  const points = Math.max(0, Math.floor(xp || 0));
  const level = levelFromXp(points);

  if (level >= MAX_LEVEL) {
    return { xp: points, level: MAX_LEVEL, progress: 1, xpIntoLevel: 0, xpForNextLevel: 0 };
  }

  const floor = totalXpForLevel(level);
  const ceiling = totalXpForLevel(level + 1);
  const span = ceiling - floor;

  return {
    xp: points,
    level,
    xpIntoLevel: points - floor,
    xpForNextLevel: span,
    progress: span > 0 ? (points - floor) / span : 0
  };
}

module.exports = { MAX_LEVEL, totalXpForLevel, levelFromXp, levelInfo };
