const express = require('express');
const { body, validationResult } = require('express-validator');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const { sendPushNotification, isConfigured, publicKey } = require('../lib/push');

const router = express.Router();

// IMPORTANTE: rotas estáticas antes de qualquer rota com :id.

// @route   GET /api/notifications/unread-count
// @desc    Quantidade de notificações não lidas
// @access  Private
router.get('/unread-count', auth, async (req, res) => {
  try {
    const count = await prisma.notification.count({
      where: { userId: req.user.id, isRead: false }
    });

    res.json({ count });
  } catch (error) {
    console.error('Unread count error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/notifications/read-all
// @desc    Marca todas as notificações como lidas
// @access  Private
router.put('/read-all', auth, async (req, res) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user.id, isRead: false },
      data: { isRead: true }
    });

    res.json({ message: 'Todas as notificações foram marcadas como lidas' });
  } catch (error) {
    console.error('Mark all read error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/notifications
// @desc    Lista as notificações do usuário
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.id },
      include: {
        sender: {
          select: { id: true, name: true, username: true, avatar: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 30
    });

    res.json(notifications.map((notification) => ({
      id: notification.id,
      type: notification.type,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
      sender: notification.sender,
      postId: notification.postId
    })));
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/notifications/:id/read
// @desc    Marca uma notificação como lida
// @access  Private
router.put('/:id/read', auth, async (req, res) => {
  try {
    // updateMany com userId no where garante que ninguém marque a notificação
    // de outra pessoa — um update por id sozinho não checaria o dono.
    const { count } = await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { isRead: true }
    });

    if (count === 0) {
      return res.status(404).json({ message: 'Notificação não encontrada' });
    }

    res.json({ message: 'Notificação marcada como lida' });
  } catch (error) {
    console.error('Mark read error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/notifications/vapid-public-key
// @desc    Chave pública VAPID para o frontend montar a subscription
// @access  Public
router.get('/vapid-public-key', (req, res) => {
  if (!isConfigured) {
    return res.status(503).json({ message: 'Push não configurado no servidor' });
  }

  res.json({ publicKey });
});

// @route   POST /api/notifications/subscribe
// @desc    Subscribe user to push notifications
// @access  Private
router.post('/subscribe', auth, [
  body('subscription', 'Subscription is required').not().isEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  try {
    const { subscription } = req.body;

    // Atualizar subscription do usuário
    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        pushSubscription: JSON.stringify(subscription)
      }
    });

    console.log(`Push subscription updated for user ${req.user.id}`);
    res.json({ message: 'Subscription updated successfully' });
  } catch (error) {
    console.error('Subscribe error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/notifications/subscribe
// @desc    Unsubscribe user from push notifications
// @access  Private
router.delete('/subscribe', auth, async (req, res) => {
  try {
    // Remover subscription do usuário
    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        pushSubscription: null
      }
    });

    console.log(`Push subscription removed for user ${req.user.id}`);
    res.json({ message: 'Subscription removed successfully' });
  } catch (error) {
    console.error('Unsubscribe error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/notifications/subscribe
// @desc    Get user subscription status
// @access  Private
router.get('/subscribe', auth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { pushSubscription: true }
    });

    res.json({
      subscribed: !!user?.pushSubscription,
      subscription: user?.pushSubscription ? JSON.parse(user.pushSubscription) : null
    });
  } catch (error) {
    console.error('Get subscription error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/notifications/test
// @desc    Send test notification to user
// @access  Private
router.post('/test', auth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { 
        id: true, 
        name: true, 
        pushSubscription: true 
      }
    });

    if (!user?.pushSubscription) {
      return res.status(400).json({ message: 'User not subscribed to notifications' });
    }

    // Enviar notificação de teste
    const notificationData = {
      title: 'Lumio - Teste',
      body: 'Esta é uma notificação de teste!',
      icon: '/Group 140.png',
      tag: 'test-notification',
      data: {
        type: 'test',
        timestamp: Date.now()
      }
    };

    const sent = await sendPushNotification(req.user.id, notificationData);

    if (!sent) {
      return res.status(503).json({
        message: isConfigured
          ? 'Não foi possível entregar a notificação. A inscrição pode ter expirado — ative as notificações novamente.'
          : 'Push não está configurado no servidor (VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY).'
      });
    }

    res.json({ message: 'Test notification sent' });
  } catch (error) {
    console.error('Test notification error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;