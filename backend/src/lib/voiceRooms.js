const prisma = require('./prisma');
const { callXp, awardXp } = require('./xp');

// Chamadas em grupo das salas de voz (estilo Discord).
//
// Topologia em malha: cada participante abre uma conexão direta com cada um dos
// outros. O servidor só apresenta as pessoas e encaminha a sinalização.
//
// Malha é simples e sem custo de servidor, mas cada pessoa envia o próprio vídeo
// para todas as outras — o consumo cresce com o quadrado do grupo. Funciona bem
// até ~6 pessoas; acima disso o caminho é um SFU (servidor que recebe uma cópia
// e redistribui).
const MAX_PARTICIPANTS = 8;

// roomId -> Map<userId, { socketId, user }>
const rooms = new Map();

const userRoom = (userId) => `user:${userId}`;

const participantsOf = (roomId) =>
  [...(rooms.get(roomId)?.values() || [])].map((entry) => entry.user);

function registerVoiceHandlers(io, socket) {
  const me = socket.userId;

  const leaveRoom = (roomId) => {
    const room = rooms.get(roomId);
    if (!room || !room.has(me)) return;

    // Tempo de chamada rende XP. Contado na saída, porque só aí sabemos quanto
    // durou — inclusive quando a saída é uma queda de conexão.
    const { joinedAt } = room.get(me);
    if (joinedAt) {
      awardXp(me, callXp((Date.now() - joinedAt) / 1000), io);
    }

    room.delete(me);
    if (room.size === 0) rooms.delete(roomId);

    io.to(`voice:${roomId}`).emit('voice:peer-left', { roomId, userId: me });
    socket.leave(`voice:${roomId}`);
  };

  socket.on('voice:join', async ({ roomId }) => {
    if (!roomId) return;

    const chatRoom = await prisma.chatRoom.findUnique({
      where: { id: roomId },
      select: { id: true, type: true }
    });
    if (!chatRoom || chatRoom.type !== 'voice') return;

    const user = await prisma.user.findUnique({
      where: { id: me },
      select: { id: true, name: true, username: true, avatar: true }
    });
    if (!user) return;

    if (!rooms.has(roomId)) rooms.set(roomId, new Map());
    const room = rooms.get(roomId);

    if (!room.has(me) && room.size >= MAX_PARTICIPANTS) {
      socket.emit('voice:full', { roomId, max: MAX_PARTICIPANTS });
      return;
    }

    // Quem já estava na sala, antes de incluir o novo participante: é para
    // essas pessoas que quem entra vai mandar oferta.
    const existing = participantsOf(roomId).filter((p) => p.id !== me);

    room.set(me, { socketId: socket.id, user, joinedAt: Date.now() });
    socket.join(`voice:${roomId}`);

    socket.emit('voice:peers', { roomId, peers: existing });
    socket.to(`voice:${roomId}`).emit('voice:peer-joined', { roomId, user });
  });

  socket.on('voice:leave', ({ roomId }) => {
    if (roomId) leaveRoom(roomId);
  });

  // Sinalização ponto a ponto: sempre endereçada a um participante específico,
  // com o remetente vindo do socket autenticado.
  const relay = (event) => ({ roomId, toUserId, ...rest }) => {
    if (!roomId || !toUserId) return;
    io.to(userRoom(toUserId)).emit(event, { roomId, fromUserId: me, ...rest });
  };

  socket.on('voice:offer', relay('voice:offer'));
  socket.on('voice:answer', relay('voice:answer'));
  socket.on('voice:ice', relay('voice:ice'));

  // Quem está falando / com câmera ligada, para a interface refletir.
  socket.on('voice:state', ({ roomId, micMuted, cameraOff, sharingScreen }) => {
    if (!roomId) return;
    socket.to(`voice:${roomId}`).emit('voice:state', {
      roomId, userId: me,
      micMuted: !!micMuted, cameraOff: !!cameraOff, sharingScreen: !!sharingScreen
    });
  });

  socket.on('disconnect', () => {
    for (const roomId of [...rooms.keys()]) leaveRoom(roomId);
  });
}

// Quantidade de gente em cada sala de voz, para a lista de salas mostrar.
const voiceCounts = () => {
  const counts = {};
  for (const [roomId, participants] of rooms) counts[roomId] = participants.size;
  return counts;
};

// Quem está em cada sala, para a lista mostrar os rostos e não só um número.
// Limitado a alguns por sala: a lista lateral é estreita e só cabem poucos
// avatares; o resto vira "+N".
const PREVIEW_LIMIT = 3;

const voiceParticipants = () => {
  const byRoom = {};

  for (const [roomId, participants] of rooms) {
    byRoom[roomId] = [...participants.values()]
      .slice(0, PREVIEW_LIMIT)
      .map(({ user }) => ({ id: user.id, name: user.name, avatar: user.avatar }));
  }

  return byRoom;
};

module.exports = { registerVoiceHandlers, voiceCounts, voiceParticipants, MAX_PARTICIPANTS };
