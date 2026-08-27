const prisma = require('./prisma');

// Bloqueio entre duas pessoas.
//
// O registro é direcional (quem bloqueou / quem foi bloqueado), mas o efeito no
// envio de mensagens é mútuo: basta existir bloqueio em qualquer sentido para
// os dois pararem de se falar. Se valesse só num sentido, bloquear alguém não
// impediria essa pessoa de continuar mandando mensagem — que é justamente o que
// se quer evitar.

/** Diz se existe bloqueio entre os dois, em qualquer direção. */
async function isBlockedBetween(userA, userB) {
  if (!userA || !userB || userA === userB) return false;

  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA }
      ]
    },
    select: { id: true }
  });

  return !!block;
}

/**
 * Ids que o usuário bloqueou ou que o bloquearam.
 *
 * Numa consulta só, para filtrar listas sem um `findFirst` por linha.
 */
async function blockedIdsFor(userId) {
  const blocks = await prisma.block.findMany({
    where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
    select: { blockerId: true, blockedId: true }
  });

  const ids = new Set();
  for (const block of blocks) {
    ids.add(block.blockerId === userId ? block.blockedId : block.blockerId);
  }
  ids.delete(userId);

  return ids;
}

module.exports = { isBlockedBetween, blockedIdsFor };
