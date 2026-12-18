const express = require('express');
const { body, validationResult } = require('express-validator');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const requireCanMessage = require('../middleware/canMessage');
const { messageXp, awardXp } = require('../lib/xp');
const { isBlockedBetween, blockedIdsFor } = require('../lib/blocks');
const { sharedPostInclude, serializeSharedPost } = require('../lib/sharedPost');
const { replyInclude, serializeReply } = require('../lib/replies');
const { sendPushNotification } = require('../lib/push');
const { mediaUpload } = require('../middleware/mediaUpload');
const storage = require('../lib/storage');

const router = express.Router();

// Confere a mensagem que está sendo respondida. Precisa ser da mesma conversa:
// sem isso, dava para citar mensagem de outra conversa e vazar o conteúdo.
const resolveReplyTo = async (id, conversationId) => {
  if (!id || typeof id !== 'string') return null;

  const original = await prisma.message.findFirst({
    where: { id, conversationId },
    select: { id: true }
  });

  return original ? original.id : null;
};

// Confere a publicação compartilhada informada pelo cliente. Um id inválido
// gravaria uma referência quebrada e o card apareceria sempre como "removida".
const resolveSharedPost = async (req) => {
  const id = req.body?.sharedPostId;
  if (!id || typeof id !== 'string') return null;

  const post = await prisma.post.findUnique({ where: { id }, select: { id: true } });
  return post ? post.id : null;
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



// @route   GET /api/conversations
// @desc    Get user conversations
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const conversations = await prisma.conversation.findMany({
      where: {
        participants: {
          some: {
            userId: req.user.id
          }
        }
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                username: true,
                avatar: true
              }
            }
          }
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1
        }
      }
    });

    const blocked = await blockedIdsFor(req.user.id);

    // Quantas mensagens chegaram depois da última vez que a pessoa abriu a
    // conversa. Em uma consulta agrupada, e não uma por conversa.
    const unreadRows = await prisma.message.groupBy({
      by: ['conversationId'],
      where: {
        conversationId: { in: conversations.map((c) => c.id) },
        senderId: { not: req.user.id },
        OR: conversations.map((conversation) => {
          const me = conversation.participants.find((p) => p.userId === req.user.id);
          return {
            conversationId: conversation.id,
            // Sem marcador ainda, tudo que o outro mandou conta como não lido.
            ...(me?.lastReadAt ? { createdAt: { gt: me.lastReadAt } } : {})
          };
        })
      },
      _count: { _all: true }
    });

    const unreadByConversation = new Map(
      unreadRows.map((row) => [row.conversationId, row._count._all])
    );

    const conversationsWithData = conversations
      .map((conversation) => {
        const otherParticipant = conversation.participants.find(
          (p) => p.user.id !== req.user.id
        );

        const lastMessage = conversation.messages[0];

        return {
          id: conversation.id,
          user: otherParticipant?.user,
          isBlocked: otherParticipant ? blocked.has(otherParticipant.user.id) : false,
          lastMessage: lastMessage ? {
            content: lastMessage.content,
            createdAt: lastMessage.createdAt,
            isFromMe: lastMessage.senderId === req.user.id
          } : null,
          // Usado para ordenar: a conversa sobe quando chega ou sai mensagem.
          // A ordenação é feita aqui, e não no banco, porque `Conversation`
          // não guarda a data da última mensagem.
          sortAt: lastMessage ? lastMessage.createdAt : conversation.createdAt,
          unreadCount: unreadByConversation.get(conversation.id) || 0
        };
      })
      .filter((conversation) => conversation.user)
      .sort((a, b) => new Date(b.sortAt) - new Date(a.sortAt));

    res.json(conversationsWithData);
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/conversations/unread-count
// @desc    Total de mensagens não lidas, para o selo do menu lateral
// @access  Private
//
// Precisa vir antes das rotas com :id, senão "unread-count" seria tratado como
// o id de uma conversa.
router.get('/unread-count', auth, async (req, res) => {
  try {
    const participations = await prisma.conversationParticipant.findMany({
      where: { userId: req.user.id },
      select: { conversationId: true, lastReadAt: true }
    });

    if (participations.length === 0) {
      return res.json({ count: 0, conversations: 0 });
    }

    const naoLidas = participations.map((p) => ({
      conversationId: p.conversationId,
      // Sem marcador ainda, tudo que o outro mandou conta como não lido.
      ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {})
    }));

    // Agrupado por conversa: o selo mostra o total de mensagens, e saber
    // quantas conversas têm novidade é útil para o texto acessível.
    const rows = await prisma.message.groupBy({
      by: ['conversationId'],
      where: { senderId: { not: req.user.id }, OR: naoLidas },
      _count: { _all: true }
    });

    res.json({
      count: rows.reduce((total, row) => total + row._count._all, 0),
      conversations: rows.length
    });
  } catch (error) {
    console.error('Unread count error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/conversations/:id/read
// @desc    Marca a conversa como lida até agora
// @access  Private
router.post('/:id/read', auth, async (req, res) => {
  try {
    // updateMany com o userId garante que ninguém marque a conversa de outro.
    const { count } = await prisma.conversationParticipant.updateMany({
      where: { conversationId: req.params.id, userId: req.user.id },
      data: { lastReadAt: new Date() }
    });

    if (count === 0) {
      return res.status(404).json({ message: 'Conversa não encontrada.' });
    }

    res.json({ message: 'Conversa marcada como lida.' });
  } catch (error) {
    console.error('Mark read error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/conversations/:id/messages
// @desc    Limpa a conversa, mantendo o contato na lista
// @access  Private
router.delete('/:id/messages', auth, async (req, res) => {
  try {
    const participant = await prisma.conversationParticipant.findFirst({
      where: { conversationId: req.params.id, userId: req.user.id },
      select: { id: true }
    });

    if (!participant) {
      return res.status(404).json({ message: 'Conversa não encontrada.' });
    }

    // Apaga para os dois lados: o Lumio não guarda uma cópia por pessoa, então
    // não há como limpar só de um lado sem duplicar todo o histórico.
    const { count } = await prisma.message.deleteMany({
      where: { conversationId: req.params.id }
    });

    res.json({ message: 'Conversa limpa.', removed: count });
  } catch (error) {
    console.error('Clear conversation error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/conversations/:id
// @desc    Apaga a conversa inteira, tirando o contato da lista
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const participant = await prisma.conversationParticipant.findFirst({
      where: { conversationId: req.params.id, userId: req.user.id },
      select: { id: true }
    });

    if (!participant) {
      return res.status(404).json({ message: 'Conversa não encontrada.' });
    }

    // As mensagens e os participantes somem junto, por cascata do banco.
    await prisma.conversation.delete({ where: { id: req.params.id } });

    res.json({ message: 'Conversa apagada.' });
  } catch (error) {
    console.error('Delete conversation error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/conversations/:id/messages
// @desc    Get conversation messages
// @access  Private
router.get('/:id/messages', auth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if user is part of this conversation
    const conversation = await prisma.conversation.findFirst({
      where: {
        id,
        participants: {
          some: {
            userId: req.user.id
          }
        }
      }
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    const messages = await prisma.message.findMany({
      where: { conversationId: id },
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            username: true,
            avatar: true
          }
        },
        sharedPost: sharedPostInclude,
        replyTo: replyInclude('sender')
      },
      orderBy: { createdAt: 'asc' }
    });

    res.json(messages.map(message => ({
      id: message.id,
      content: message.content,
      image: message.image || null,
      media: message.media ? JSON.parse(message.media) : null,
      isSticker: message.isSticker,
      sharedPost: serializeSharedPost(message),
      replyTo: serializeReply(message, 'sender'),
      createdAt: message.createdAt,
      isFromMe: message.senderId === req.user.id
    })));
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/conversations/:id/messages
// @desc    Send a message
// @access  Private
router.post('/:id/messages', auth, requireCanMessage, mediaUpload('media', 1), [
  body('content').optional().trim().isLength({ max: 500 })
    .withMessage('A mensagem pode ter no máximo 500 caracteres')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const content = (req.body.content || '').trim();

  // Uma mensagem precisa ter texto ou anexo.
  if (!content && !req.file && !req.body.stickerId && !req.body.sharedPostId) {
    return res.status(400).json({ message: 'Escreva algo ou anexe uma imagem.' });
  }

  try {
    const { id } = req.params;
    const { image, media, isSticker } = await resolveAttachment(req);

    // Check if user is part of this conversation
    const conversation = await prisma.conversation.findFirst({
      where: {
        id,
        participants: {
          some: {
            userId: req.user.id
          }
        }
      },
      include: {
        participants: {
          where: {
            userId: { not: req.user.id }
          },
          include: {
            user: {
              select: { id: true }
            }
          }
        }
      }
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    const receiverId = conversation.participants[0]?.user.id;

    // Bloqueio vale nos dois sentidos: quem bloqueou e quem foi bloqueado
    // param de se falar.
    if (await isBlockedBetween(req.user.id, receiverId)) {
      return res.status(403).json({
        message: 'Não é possível enviar mensagens para esta pessoa.'
      });
    }

    const sharedPostId = await resolveSharedPost(req);
    const replyToId = await resolveReplyTo(req.body?.replyToId, id);

    const message = await prisma.message.create({
      data: {
        content,
        image,
        media,
        isSticker,
        sharedPostId,
        replyToId,
        senderId: req.user.id,
        receiverId,
        conversationId: id
      },
      include: {
        sharedPost: sharedPostInclude,
        replyTo: replyInclude('sender'),
        sender: {
          select: {
            id: true,
            name: true,
            username: true,
            avatar: true
          }
        }
      }
    });

    // Mensagem rende XP conforme o que ela carrega: texto pouco, foto mais,
    // vídeo mais ainda.
    await awardXp(
      req.user.id,
      messageXp({ content, mediaKind: media ? JSON.parse(media).kind : null, isSticker }),
      require('../lib/realtime').getIO()
    );

    // Emit via socket para todos na conversa
    try {
      const io = require('../lib/realtime').getIO();
      if (io) {
        // Emite para todos na sala da conversa
        io.to(id).emit('new-message', {
          id: message.id,
          content: message.content,
          image: message.image || null,
          media: message.media ? JSON.parse(message.media) : null,
          isSticker: message.isSticker,
          sharedPost: serializeSharedPost(message),
          replyTo: serializeReply(message, 'sender'),
      replyTo: serializeReply(message, 'sender'),
          createdAt: message.createdAt,
          senderId: req.user.id,  // Adiciona senderId para identificar quem enviou
          isFromMe: false  // O frontend vai ajustar baseado no senderId
        });
        
        console.log(`Message emitted to conversation ${id} from user ${req.user.id}`);
      }
    } catch (error) {
      console.log('Socket error:', error);
    }

    // Enviar notificação push para o destinatário
    try {
      await sendPushNotification(receiverId, {
        title: `${req.user.name} enviou uma mensagem`,
        body: content ? (content.length > 50 ? content.substring(0, 50) + '...' : content) : '📷 Imagem',
        icon: '/Group 140.png',
        tag: `message-${id}`,
        data: {
          conversationId: id,
          senderId: req.user.id,
          senderName: req.user.name,
          type: 'message'
        }
      });
    } catch (error) {
      console.log('Push notification error:', error);
    }

    res.json({
      id: message.id,
      content: message.content,
      image: message.image || null,
      media: message.media ? JSON.parse(message.media) : null,
      isSticker: message.isSticker,
      sharedPost: serializeSharedPost(message),
      replyTo: serializeReply(message, 'sender'),
      createdAt: message.createdAt,
      isFromMe: true
    });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('Send message error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/conversations
// @desc    Create or get conversation with user
// @access  Private
router.post('/', auth, [
  body('userId', 'User ID is required').not().isEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  try {
    const { userId } = req.body;

    if (userId === req.user.id) {
      return res.status(400).json({ message: 'Cannot create conversation with yourself' });
    }

    // Check if user exists
    const otherUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true }
    });

    if (!otherUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if conversation already exists
    let conversation = await prisma.conversation.findFirst({
      where: {
        AND: [
          {
            participants: {
              some: { userId: req.user.id }
            }
          },
          {
            participants: {
              some: { userId: userId }
            }
          }
        ]
      },
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                username: true,
                avatar: true
              }
            }
          }
        }
      }
    });

    if (!conversation) {
      // Create new conversation
      conversation = await prisma.conversation.create({
        data: {
          participants: {
            create: [
              { userId: req.user.id },
              { userId }
            ]
          }
        },
        include: {
          participants: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  username: true,
                  avatar: true
                }
              }
            }
          }
        }
      });
    }

    const otherParticipant = conversation.participants.find(
      p => p.user.id !== req.user.id
    );

    res.json({
      id: conversation.id,
      user: otherParticipant?.user,
      lastMessage: null,
      unreadCount: 0
    });
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
