const express = require('express');
const { body, validationResult } = require('express-validator');
const prisma = require('../lib/prisma');
const storage = require('../lib/storage');
const auth = require('../middleware/auth');
const { isBlockedBetween } = require('../lib/blocks');
const upload = require('../middleware/upload');
const { parsePagination, cursorArgs, splitPage, serializePosts, postInclude } = require('../lib/posts');
const { userStatsSelect, serializeUsers } = require('../lib/users');

const router = express.Router();

// Normaliza o link do perfil.
//
// O valor vira o href de um <a>, então precisa ser barrado com cuidado: um
// "javascript:alert(1)" salvo aqui viraria execução de script em quem clicasse.
// Só http e https passam; sem esquema, assume https.
const normalizeWebsite = (value) => {
  const raw = (value || '').trim();
  if (!raw) return null;

  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;

  let url;
  try {
    url = new URL(candidate);
  } catch {
    const error = new Error('Link inválido.');
    error.status = 400;
    throw error;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    const error = new Error('O link precisa começar com http:// ou https://');
    error.status = 400;
    throw error;
  }

  return url.toString();
};

// IMPORTANTE: Rotas estáticas antes das rotas com :username
// @route   GET /api/users/search
// @desc    Search users
// @access  Private
router.get('/search', auth, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 2) {
      return res.json([]);
    }

    const users = await prisma.user.findMany({
      where: {
        OR: [
          // No MySQL a comparação já ignora maiúsculas: "ana" encontra "Ana".
          { name: { contains: q } },
          { username: { contains: q } }
        ],
        NOT: { id: req.user.id }
      },
      select: userStatsSelect,
      take: 10
    });

    res.json(await serializeUsers(users, req.user.id));
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/suggested
// @desc    Get suggested users
// @access  Private
router.get('/suggested', auth, async (req, res) => {
  try {
    const users = await prisma.user.findMany({
      where: {
        NOT: { id: req.user.id }
      },
      select: userStatsSelect,
      take: 20,
      orderBy: { createdAt: 'desc' }
    });

    res.json(await serializeUsers(users, req.user.id));
  } catch (error) {
    console.error('Get suggested users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/:username
// @desc    Get user profile
// @access  Private
// @route   GET /api/users/blocked
// @desc    Pessoas que este usuário bloqueou
// @access  Private
//
// Precisa vir ANTES de /:username, senão o Express trataria "blocked" como um
// nome de usuário e a rota nunca seria alcançada.
router.get('/blocked', auth, async (req, res) => {
  try {
    const blocks = await prisma.block.findMany({
      where: { blockerId: req.user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        createdAt: true,
        blocked: { select: { id: true, name: true, username: true, avatar: true } }
      }
    });

    res.json(blocks.map((block) => ({ ...block.blocked, blockedAt: block.createdAt })));
  } catch (error) {
    console.error('List blocked error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/users/:username/block
// @desc    Bloqueia uma pessoa
// @access  Private
router.post('/:username/block', auth, async (req, res) => {
  try {
    const target = await prisma.user.findUnique({
      where: { username: req.params.username },
      select: { id: true, name: true, username: true, avatar: true }
    });

    if (!target) {
      return res.status(404).json({ message: 'Usuário não encontrado.' });
    }
    if (target.id === req.user.id) {
      return res.status(400).json({ message: 'Você não pode bloquear a si mesmo.' });
    }

    // Bloquear desfaz o vínculo de seguir nos dois sentidos: continuar vendo os
    // posts de quem se bloqueou seria o oposto do que se pediu.
    await prisma.$transaction([
      prisma.block.upsert({
        where: { blockerId_blockedId: { blockerId: req.user.id, blockedId: target.id } },
        create: { blockerId: req.user.id, blockedId: target.id },
        update: {}
      }),
      prisma.follow.deleteMany({
        where: {
          OR: [
            { followerId: req.user.id, followingId: target.id },
            { followerId: target.id, followingId: req.user.id }
          ]
        }
      })
    ]);

    res.json({ message: 'Usuário bloqueado.', user: target });
  } catch (error) {
    console.error('Block user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/users/:username/block
// @desc    Desbloqueia uma pessoa
// @access  Private
router.delete('/:username/block', auth, async (req, res) => {
  try {
    const target = await prisma.user.findUnique({
      where: { username: req.params.username },
      select: { id: true }
    });

    if (!target) {
      return res.status(404).json({ message: 'Usuário não encontrado.' });
    }

    const { count } = await prisma.block.deleteMany({
      where: { blockerId: req.user.id, blockedId: target.id }
    });

    if (count === 0) {
      return res.status(404).json({ message: 'Esta pessoa não está bloqueada.' });
    }

    res.json({ message: 'Usuário desbloqueado.' });
  } catch (error) {
    console.error('Unblock user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/:username', auth, async (req, res) => {
  try {
    const { username } = req.params;

    const user = await prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        avatar: true,
        coverImage: true,
        bio: true,
        website: true,
        xp: true,
        createdAt: true
      }
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const [followersCount, followingCount, postsCount, isFollowing, isBlocked] = await Promise.all([
      prisma.follow.count({ where: { followingId: user.id } }),
      prisma.follow.count({ where: { followerId: user.id } }),
      prisma.post.count({ where: { authorId: user.id } }),
      prisma.follow.findUnique({
        where: {
          followerId_followingId: { followerId: req.user.id, followingId: user.id }
        }
      })
    ,
      isBlockedBetween(req.user.id, user.id)
    ]);

    console.log('Profile query result:', { 
      username: user.username, 
      currentUser: req.user.username,
      isFollowing: !!isFollowing,
      followRecord: isFollowing 
    });
    
    res.json({
      ...user,
      followersCount,
      followingCount,
      postsCount,
      isFollowing: !!isFollowing,
      isBlocked
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/:username/posts
// @desc    Get user posts
// @access  Private
router.get('/:username/posts', auth, async (req, res) => {
  try {
    const { username } = req.params;

    const user = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const pagination = parsePagination(req.query);

    const rows = await prisma.post.findMany({
      where: { authorId: user.id },
      include: postInclude,
      orderBy: { createdAt: 'desc' },
      ...cursorArgs(pagination)
    });

    const { items, hasMore, nextCursor } = splitPage(rows, pagination.limit);

    res.json({
      posts: await serializePosts(items, req.user.id),
      hasMore,
      nextCursor
    });
  } catch (error) {
    console.error('Get user posts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/users/theme
// @desc    Salva a preferência de tema no perfil, para acompanhar o usuário
//          em qualquer dispositivo.
// @access  Private
router.put('/theme', auth, async (req, res) => {
  const { theme } = req.body;

  if (!['light', 'dark', 'mono', 'hacker'].includes(theme)) {
    return res.status(400).json({ message: 'Tema inválido.' });
  }

  try {
    await prisma.user.update({ where: { id: req.user.id }, data: { theme } });
    res.json({ theme });
  } catch (error) {
    console.error('Update theme error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/users/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', auth, upload.fields([
  { name: 'avatar', maxCount: 1 },
  { name: 'coverImage', maxCount: 1 }
]), [
  body('name', 'Name is required').not().isEmpty(),
  body('bio').optional().isLength({ max: 500 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  try {
    const { name, bio } = req.body;
    const updateData = { name, bio };

    // `website` só entra no update quando o campo foi enviado, para não apagar
    // o link de quem salvar o perfil por outra tela.
    if (req.body.website !== undefined) {
      updateData.website = normalizeWebsite(req.body.website);
    }

    // upload.fields agrupa por campo, então req.files.avatar é um array.
    // A foto e a capa são guardadas no banco (tabela `media`); o usuário fica
    // só com o endereço /media/<id>.
    const previous = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { avatar: true, coverImage: true }
    });
    const replaced = [];

    if (req.files?.avatar?.[0]) {
      updateData.avatar = (await storage.save(req.files.avatar[0])).url;
      replaced.push(previous?.avatar);
    }
    if (req.files?.coverImage?.[0]) {
      updateData.coverImage = (await storage.save(req.files.coverImage[0])).url;
      replaced.push(previous?.coverImage);
    }
    // Permite remover a capa mandando removeCover=true.
    if (req.body.removeCover === 'true') {
      updateData.coverImage = null;
      replaced.push(previous?.coverImage);
    }

    const user = await prisma.user.update({
      where: { id: req.user.id },
      data: updateData,
      select: { id: true, name: true, username: true, email: true, avatar: true, coverImage: true, bio: true, website: true, theme: true, createdAt: true }
    });

    // Apaga do banco a foto ou capa que foi trocada.
    await Promise.all(replaced.map((url) => storage.remove(url)));

    const [followersCount, followingCount, postsCount] = await Promise.all([
      prisma.follow.count({ where: { followingId: user.id } }),
      prisma.follow.count({ where: { followerId: user.id } }),
      prisma.post.count({ where: { authorId: user.id } })
    ]);

    res.json({ ...user, followersCount, followingCount, postsCount });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/users/:username/follow
// @desc    Follow user
// @access  Private
router.post('/:username/follow', auth, async (req, res) => {
  try {
    const { username } = req.params;
    console.log('Follow attempt:', { currentUser: req.user.username, targetUser: username });
    
    if (req.user.username === username) {
      console.log('Error: User trying to follow themselves');
      return res.status(400).json({ message: 'You cannot follow yourself' });
    }

    const userToFollow = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!userToFollow) {
      return res.status(404).json({ message: 'User not found' });
    }

    const existingFollow = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: req.user.id, followingId: userToFollow.id } }
    });
    if (existingFollow) {
      console.log('Error: Already following this user');
      return res.status(400).json({ message: 'Already following this user' });
    }

    await prisma.follow.create({ data: { followerId: req.user.id, followingId: userToFollow.id } });

    // Create notification
    await prisma.notification.create({
      data: {
        type: 'follow',
        userId: userToFollow.id,
        senderId: req.user.id
      }
    });

    res.json({ message: 'User followed successfully' });
  } catch (error) {
    console.error('Follow user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/users/:username/follow
// @desc    Unfollow user
// @access  Private
router.delete('/:username/follow', auth, async (req, res) => {
  try {
    const { username } = req.params;
    const userToUnfollow = await prisma.user.findUnique({ where: { username }, select: { id: true } });
    if (!userToUnfollow) {
      return res.status(404).json({ message: 'User not found' });
    }

    await prisma.follow.delete({
      where: { followerId_followingId: { followerId: req.user.id, followingId: userToUnfollow.id } }
    });
    res.json({ message: 'User unfollowed successfully' });
  } catch (error) {
    console.error('Unfollow user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/users/change-password
// @desc    Change user password
// @access  Private
router.put('/change-password', auth, [
  body('currentPassword', 'Current password is required').not().isEmpty(),
  body('newPassword', 'New password must be at least 6 characters').isLength({ min: 6 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  try {
    const { currentPassword, newPassword } = req.body;

    // Get user with password
    const user = await prisma.user.findUnique({
      where: { id: req.user.id }
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify current password
    const bcrypt = require('bcryptjs');
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);

    // Update password
    await prisma.user.update({
      where: { id: req.user.id },
      data: { password: hashedPassword }
    });

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/users/change-email
// @desc    Change user email
// @access  Private
router.put('/change-email', auth, [
  body('newEmail', 'Valid email is required').isEmail(),
  body('password', 'Password is required').not().isEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  try {
    const { newEmail, password } = req.body;

    // Get user with password
    const user = await prisma.user.findUnique({
      where: { id: req.user.id }
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify password
    const bcrypt = require('bcryptjs');
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Password is incorrect' });
    }

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: newEmail }
    });

    if (existingUser) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    // Update email
    await prisma.user.update({
      where: { id: req.user.id },
      data: { email: newEmail }
    });

    res.json({ message: 'Email updated successfully' });
  } catch (error) {
    console.error('Change email error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/users/change-username
// @desc    Change user username
// @access  Private
router.put('/change-username', auth, [
  body('newUsername', 'Username must be 3-20 characters').isLength({ min: 3, max: 20 }),
  body('password', 'Password is required').not().isEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  try {
    const { newUsername, password } = req.body;

    // Validate username format
    if (!/^[a-zA-Z0-9_]+$/.test(newUsername)) {
      return res.status(400).json({ message: 'Username can only contain letters, numbers and underscore' });
    }

    // Get user with password
    const user = await prisma.user.findUnique({
      where: { id: req.user.id }
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify password
    const bcrypt = require('bcryptjs');
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Password is incorrect' });
    }

    // Check if username already exists
    const existingUser = await prisma.user.findUnique({
      where: { username: newUsername }
    });

    if (existingUser) {
      return res.status(400).json({ message: 'Username already exists' });
    }

    // Update username
    await prisma.user.update({
      where: { id: req.user.id },
      data: { username: newUsername }
    });

    res.json({ message: 'Username updated successfully' });
  } catch (error) {
    console.error('Change username error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
