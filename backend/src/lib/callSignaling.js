const prisma = require('./prisma');
const { callXp, awardXp } = require('./xp');

// Sinalização das chamadas de voz/vídeo.
//
// O servidor só encaminha mensagens entre os dois participantes — áudio e vídeo
// trafegam direto entre os navegadores (WebRTC), sem passar por aqui. Por isso
// não há custo de banda no servidor por chamada.
//
// Cada socket já entra na sala `user:<id>` ao conectar, o que permite entregar
// a um usuário mesmo com várias abas abertas.

const userRoom = (userId) => `user:${userId}`;

// Guarda quem está em qual chamada, para poder encerrar quando alguém cai.
// Em memória mesmo: uma chamada não sobrevive a um restart do servidor.
const activeCalls = new Map(); // callId -> { callerId, calleeId, startedAt }

const callerProfile = (userId) =>
  prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, username: true, avatar: true }
  });

/**
 * Encerra a chamada e credita o tempo aos dois lados.
 *
 * `startedAt` só existe depois que a chamada foi aceita: tocar sem ninguém
 * atender não é tempo de conversa e não deve render pontos. Remover a chamada
 * do mapa antes de creditar garante que dois eventos de encerramento (o
 * `call:end` de cada lado, por exemplo) não paguem em dobro.
 */
function settleCall(io, callId) {
  const call = activeCalls.get(callId);
  if (!call) return null;

  activeCalls.delete(callId);

  if (call.startedAt) {
    const points = callXp((Date.now() - call.startedAt) / 1000);
    awardXp(call.callerId, points, io);
    awardXp(call.calleeId, points, io);
  }

  return call;
}

function registerCallHandlers(io, socket) {
  const me = socket.userId;

  // Quem liga manda a oferta; o servidor identifica o autor pelo socket
  // autenticado, nunca pelo que o cliente diz ser.
  socket.on('call:invite', async ({ callId, toUserId, kind, offer }) => {
    if (!callId || !toUserId || !offer) return;
    if (toUserId === me) return; // ligar para si mesmo não faz sentido

    const from = await callerProfile(me);
    if (!from) return;

    activeCalls.set(callId, { callerId: me, calleeId: toUserId });

    io.to(userRoom(toUserId)).emit('call:incoming', {
      callId,
      kind: kind === 'video' ? 'video' : 'audio',
      offer,
      from
    });
  });

  socket.on('call:accept', ({ callId, toUserId, answer }) => {
    if (!callId || !toUserId || !answer) return;

    // A partir daqui a conversa começou de fato; é este instante que conta.
    const call = activeCalls.get(callId);
    if (call && !call.startedAt) call.startedAt = Date.now();

    io.to(userRoom(toUserId)).emit('call:accepted', { callId, answer });
  });

  socket.on('call:decline', ({ callId, toUserId, reason }) => {
    if (!callId || !toUserId) return;
    activeCalls.delete(callId); // recusada: não houve conversa, não há XP
    io.to(userRoom(toUserId)).emit('call:declined', { callId, reason: reason || 'declined' });
  });

  // Candidatos ICE: as rotas de rede que os dois lados descobrem. Chegam aos
  // poucos e precisam ser repassados enquanto a conexão se estabelece.
  socket.on('call:ice', ({ callId, toUserId, candidate }) => {
    if (!callId || !toUserId || !candidate) return;
    io.to(userRoom(toUserId)).emit('call:ice', { callId, candidate });
  });

  socket.on('call:end', ({ callId, toUserId }) => {
    if (!callId) return;
    settleCall(io, callId);
    if (toUserId) io.to(userRoom(toUserId)).emit('call:ended', { callId });
  });

  // Se a pessoa fecha a aba no meio da chamada, o outro lado ficaria esperando
  // para sempre; avisamos por ela.
  socket.on('disconnect', () => {
    for (const [callId, participants] of activeCalls) {
      if (participants.callerId !== me && participants.calleeId !== me) continue;

      const other = participants.callerId === me ? participants.calleeId : participants.callerId;
      settleCall(io, callId);
      io.to(userRoom(other)).emit('call:ended', { callId, reason: 'disconnected' });
    }
  });
}

module.exports = { registerCallHandlers };
