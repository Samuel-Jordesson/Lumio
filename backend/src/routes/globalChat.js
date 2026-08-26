const express = require('express');
const { body, validationResult } = require('express-validator');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const requireCanMessage = require('../middleware/canMessage');
const { messageXp, awardXp } = require('../lib/xp');
const { mediaUpload } = require('../middleware/mediaUpload');
const storage = require('../lib/storage');
const { voiceCounts } = require('../lib/voiceRooms');

const router = express.Router();

// Cada sala tem seu próprio canal no Socket.io.
const socketRoom = (roomId) => `room:${roomId}`;

const MAX_ROOM_NAME = 40;

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 50;

const userSelect = {
  select: { id: true, name: true, username: true, avatar: true }
};


// Resolve o anexo da mensagem: arquivo enviado agora (gravado em disco), ou uma
// figurinha já existente do usuário (referenciada por id).
const resolveAttachment = async (req) => {
  if (req.file) {
    const saved = await storage.save(req.file);
    return { image: null, media: JSON.stringify(saved), isSticker: false };
  }

  if (req.body.stickerId) {
    const sticker = await prisma.sticker.findFirst({
      where: { id: req.body.stickerId, userId: req.user.id },
      select: { image: true }
    });
    if (!sticker) {
      const error = new Error('Figurinha não encontrada');
      error.status = 404;
      throw error;
    }
    return { image: sticker.image, media: null, isSticker: true };
  }

  return { image: null, media: null, isSticker: false };
};


const serialize = (message) => ({
  id: message.id,
  roomId: message.roomId,
  content: message.content,
  image: message.image || null,
  media: message.media ? JSON.parse(message.media) : null,
  isSticker: message.isSticker,
  createdAt: message.createdAt,
  user: message.user
});

// @route   GET /api/global-chat/rooms
// @desc    Lista as salas. ?q= filtra pelo nome.
// @access  Private
router.get('/rooms', auth, async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const rooms = await prisma.chatRoom.findMany({
      where: q.length >= 2
        ? { name: { contains: q, mode: 'insensitive' } }
        : {},
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        description: true,
        type: true,
        createdById: true,
        _count: { select: { messages: true } }
      }
    });

    const inCall = voiceCounts();

    res.json(rooms.map((room) => ({
      id: room.id,
      name: room.name,
      description: room.description,
      type: room.type,
      messagesCount: room._count.messages,
      inCall: inCall[room.id] || 0,
      isOwner: room.createdById === req.user.id
    })));
  } catch (error) {
    console.error('List rooms error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/global-chat/rooms
// @desc    Cria uma sala pública
// @access  Private
router.post('/rooms', auth, [
  body('name', 'Dê um nome para o chat').trim().notEmpty().isLength({ max: MAX_ROOM_NAME })
    .withMessage(`O nome pode ter no máximo ${MAX_ROOM_NAME} caracteres`),
  body('description').optional().trim().isLength({ max: 140 }),
  body('type').optional().isIn(['text', 'voice']).withMessage('Tipo de chat inválido')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const name = req.body.name.trim();

  try {
    // `name` é único no banco; a checagem aqui é só para dar uma mensagem
    // melhor que o erro cru do Prisma.
    const existing = await prisma.chatRoom.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true }
    });
    if (existing) {
      return res.status(409).json({ message: 'Já existe um chat com esse nome.' });
    }

    const room = await prisma.chatRoom.create({
      data: {
        name,
        description: (req.body.description || '').trim() || null,
        type: req.body.type === 'voice' ? 'voice' : 'text',
        createdById: req.user.id
      },
      select: { id: true, name: true, description: true, type: true }
    });

    res.json({ ...room, messagesCount: 0, isOwner: true });
  } catch (error) {
    console.error('Create room error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/global-chat/rooms/:id
// @desc    Apaga uma sala criada pelo próprio usuário
// @access  Private
router.delete('/rooms/:id', auth, async (req, res) => {
  try {
    // A sala padrão não tem dono e por isso não pode ser apagada por ninguém.
    const { count } = await prisma.chatRoom.deleteMany({
      where: { id: req.params.id, createdById: req.user.id }
    });

    if (count === 0) {
      return res.status(404).json({ message: 'Chat não encontrado ou não é seu.' });
    }

    res.json({ message: 'Chat apagado' });
  } catch (error) {
    console.error('Delete room error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/global-chat/messages
// @desc    Últimas mensagens do chat geral. ?before=<id> carrega as anteriores.
// @access  Private
router.get('/rooms/:roomId/messages', auth, async (req, res) => {
  try {
    const { roomId } = req.params;

    const room = await prisma.chatRoom.findUnique({ where: { id: roomId }, select: { id: true } });
    if (!room) {
      return res.status(404).json({ message: 'Chat não encontrado' });
    }

    const parsed = parseInt(req.query.limit, 10);
    const limit = Number.isNaN(parsed) ? DEFAULT_LIMIT : Math.min(Math.max(parsed, 1), MAX_LIMIT);
    const before = typeof req.query.before === 'string' && req.query.before ? req.query.before : null;

    // Busca do mais novo para o mais antigo (é isso que a paginação precisa),
    // e inverte no fim para o cliente renderizar na ordem cronológica.
    const rows = await prisma.globalMessage.findMany({
      where: { roomId },
      include: { user: userSelect },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
      ...(before ? { cursor: { id: before }, skip: 1 } : {})
    });

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    res.json({
      messages: items.map(serialize).reverse(),
      hasMore,
      // Cursor para carregar mensagens mais antigas que estas.
      nextCursor: hasMore ? items[items.length - 1].id : null
    });
  } catch (error) {
    console.error('Get global messages error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/global-chat/messages
// @desc    Envia uma mensagem no chat geral
// @access  Private
router.post('/rooms/:roomId/messages', auth, requireCanMessage, mediaUpload('media', 1), [
  body('content').optional().trim().isLength({ max: 500 })
    .withMessage('A mensagem pode ter no máximo 500 caracteres')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const content = (req.body.content || '').trim();

  // Uma mensagem precisa ter texto ou anexo — vazia não faz sentido.
  if (!content && !req.file && !req.body.stickerId) {
    return res.status(400).json({ message: 'Escreva algo ou anexe uma imagem.' });
  }

  try {
    const { roomId } = req.params;

    const room = await prisma.chatRoom.findUnique({ where: { id: roomId }, select: { id: true } });
    if (!room) {
      return res.status(404).json({ message: 'Chat não encontrado' });
    }

    const { image, media, isSticker } = await resolveAttachment(req);

    const message = await prisma.globalMessage.create({
      data: { content, image, media, isSticker, roomId, userId: req.user.id },
      include: { user: userSelect }
    });

    const payload = serialize(message);

    // Mensagem rende XP conforme o que ela carrega.
    await awardXp(
      req.user.id,
      messageXp({ content, mediaKind: media ? JSON.parse(media).kind : null, isSticker }),
      require('../server').io
    );

    // Entrega em tempo real para todos na sala, menos quem enviou — o remetente
    // já insere a mensagem localmente ao receber esta resposta.
    try {
      const { io } = require('../server');
      if (io) {
        io.to(socketRoom(roomId)).except(`user:${req.user.id}`).emit('global-message', payload);
      }
    } catch (error) {
      console.error('Global chat socket error:', error.message);
    }

    res.json(payload);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('Send global message error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
