const prisma = require('./prisma');
const { levelFromXp } = require('./levels');

// Quanto vale cada ação.
//
// A escala segue o esforço: escrever é fácil e rende pouco, mandar foto rende
// mais, vídeo mais ainda, e publicar no feed vale mais do que mandar no chat
// porque fica para a comunidade toda ver.
const XP = {
  MESSAGE_TEXT: 1,
  MESSAGE_STICKER: 1,
  MESSAGE_IMAGE: 5,
  MESSAGE_VIDEO: 12,
  MESSAGE_AUDIO: 4,
  MESSAGE_FILE: 3,

  POST_TEXT: 10,
  POST_IMAGE: 20,
  POST_VIDEO: 35,
  POST_AUDIO: 15,
  POST_FILE: 12,

  CALL_PER_MINUTE: 2
};

// Teto por chamada: sem isso, deixar uma sala de voz aberta a noite toda
// renderia mais pontos do que qualquer participação real.
const CALL_MAX_MINUTES = 120;

// Mensagem muito curta ("a", "k", "ok") não conta. Evita que apertar Enter mil
// vezes vire a forma mais rápida de subir de nível.
const MIN_TEXT_LENGTH = 3;

/** Valor de uma mensagem, a partir do que ela carrega. */
function messageXp({ content, mediaKind, isSticker }) {
  if (isSticker) return XP.MESSAGE_STICKER;

  switch (mediaKind) {
    case 'image': return XP.MESSAGE_IMAGE;
    case 'video': return XP.MESSAGE_VIDEO;
    case 'audio': return XP.MESSAGE_AUDIO;
    case 'file': return XP.MESSAGE_FILE;
    default: break;
  }

  const text = (content || '').trim();
  return text.length >= MIN_TEXT_LENGTH ? XP.MESSAGE_TEXT : 0;
}

/**
 * Valor de uma publicação.
 *
 * Vale pela mídia mais "cara" que ela tem, não pela soma: um post com dez fotos
 * não deve valer dez vezes um post com uma.
 */
function postXp(media) {
  const kinds = new Set((media || []).map((item) => item.kind));

  if (kinds.has('video')) return XP.POST_VIDEO;
  if (kinds.has('image')) return XP.POST_IMAGE;
  if (kinds.has('audio')) return XP.POST_AUDIO;
  if (kinds.has('file')) return XP.POST_FILE;
  return XP.POST_TEXT;
}

/** Valor do tempo passado numa chamada. */
function callXp(seconds) {
  const minutes = Math.min(Math.floor((seconds || 0) / 60), CALL_MAX_MINUTES);
  return minutes * XP.CALL_PER_MINUTE;
}

/**
 * Credita pontos e avisa se a pessoa mudou de nível.
 *
 * Nunca lança: ganhar XP é um efeito colateral da ação principal, e uma falha
 * aqui não pode derrubar o envio de uma mensagem ou a criação de um post.
 * Retorna null quando nada foi creditado.
 */
async function awardXp(userId, amount, io) {
  if (!userId || !amount || amount <= 0) return null;

  try {
    // `increment` deixa a soma para o banco. Ler-somar-escrever perderia
    // pontos quando duas ações da mesma pessoa chegassem juntas.
    const before = await prisma.user.findUnique({
      where: { id: userId },
      select: { xp: true }
    });
    if (!before) return null;

    const after = await prisma.user.update({
      where: { id: userId },
      data: { xp: { increment: amount } },
      select: { xp: true }
    });

    const previousLevel = levelFromXp(before.xp);
    const currentLevel = levelFromXp(after.xp);
    const leveledUp = currentLevel > previousLevel;

    if (io) {
      io.to(`user:${userId}`).emit('xp:update', {
        xp: after.xp,
        level: currentLevel,
        gained: amount,
        leveledUp
      });
    }

    return { xp: after.xp, level: currentLevel, leveledUp };
  } catch (error) {
    console.error('Award XP error:', error);
    return null;
  }
}

module.exports = { XP, messageXp, postXp, callXp, awardXp, CALL_MAX_MINUTES, MIN_TEXT_LENGTH };
