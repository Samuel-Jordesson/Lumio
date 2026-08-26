const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const { normalizeCode } = require('../lib/invites');

const router = express.Router();

// @route   POST /api/auth/verify-invite
// @desc    Confere se um código de convite existe e ainda não foi usado
// @access  Public
router.post('/verify-invite', async (req, res) => {
  const code = normalizeCode(req.body?.code);

  if (!code) {
    return res.status(400).json({ valid: false, message: 'Código inválido.' });
  }

  try {
    const invite = await prisma.inviteCode.findUnique({
      where: { code },
      select: { usedAt: true }
    });

    if (!invite) {
      return res.status(400).json({ valid: false, message: 'Código de convite não encontrado.' });
    }

    // A disponibilidade é decidida por `usedAt`, não por `usedById`. Se a conta
    // criada pelo convite for apagada depois, o vínculo com o usuário some, mas
    // a data fica — e o código continua queimado, como deve ser.
    if (invite.usedAt) {
      return res.status(400).json({ valid: false, message: 'Este convite já foi utilizado.' });
    }

    // Só confirma. O código é realmente consumido no cadastro — entre uma coisa
    // e outra alguém pode usá-lo, e é lá que isso é tratado.
    // Devolve a forma canônica para a tela exibir o código formatado, em vez
    // do que a pessoa digitou.
    res.json({ valid: true, code, message: 'Código válido! Faça seu cadastro.' });
  } catch (error) {
    console.error('Verify invite error:', error);
    res.status(500).json({ valid: false, message: 'Erro ao verificar o convite.' });
  }
});

// @route   POST /api/auth/register
// @desc    Register user
// @access  Public
router.post('/register', [
  body('name', 'Name is required').not().isEmpty(),
  body('username', 'Username is required').not().isEmpty(),
  body('email', 'Please include a valid email').isEmail(),
  body('password', 'Please enter a password with 6 or more characters').isLength({ min: 6 }),
  body('inviteCode', 'O código de convite é obrigatório').not().isEmpty()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const { name, username, email, password } = req.body;
  const inviteCode = normalizeCode(req.body.inviteCode);

  if (!inviteCode) {
    return res.status(400).json({ message: 'Código de convite inválido.' });
  }

  try {
    // Check if user already exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email },
          { username }
        ]
      }
    });

    if (existingUser) {
      return res.status(400).json({ 
        message: existingUser.email === email ? 'Email already registered' : 'Username already taken' 
      });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Criar a conta e consumir o convite na MESMA transação.
    //
    // Se fossem dois passos soltos, dois cadastros simultâneos com o mesmo
    // código poderiam checar "não usado" ao mesmo tempo e ambos passar. Aqui o
    // `updateMany` com `usedAt: null` só afeta uma linha: quem perder a
    // corrida recebe count 0, lança, e a criação da conta é desfeita junto.
    let user;
    try {
      user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            name,
            username,
            email,
            password: hashedPassword
          },
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            avatar: true,
            theme: true,
            bio: true,
            xp: true,
            role: true,
            createdAt: true
          }
        });

        const claimed = await tx.inviteCode.updateMany({
          where: { code: inviteCode, usedAt: null },
          data: { usedById: created.id, usedAt: new Date() }
        });

        if (claimed.count === 0) {
          throw new Error('INVITE_UNAVAILABLE');
        }

        return created;
      });
    } catch (error) {
      if (error.message === 'INVITE_UNAVAILABLE') {
        return res.status(400).json({
          message: 'Este convite não existe ou já foi utilizado.'
        });
      }
      throw error;
    }

    // Create JWT token
    const payload = {
      userId: user.id
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });

    res.json({
      token,
      user: {
        ...user,
        followersCount: 0,
        followingCount: 0,
        postsCount: 0
      }
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/auth/login
// @desc    Authenticate user & get token
// @access  Public
router.post('/login', [
  body('email', 'Please include a valid email').isEmail(),
  body('password', 'Password is required').exists()
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const { email, password } = req.body;

  try {
    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        username: true,
        email: true,
        password: true,
        avatar: true,
        theme: true,
        bio: true,
        xp: true,
        role: true,
        createdAt: true
      }
    });

    if (!user) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }


    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    // Get user stats
    const [followersCount, followingCount, postsCount] = await Promise.all([
      prisma.follow.count({ where: { followingId: user.id } }),
      prisma.follow.count({ where: { followerId: user.id } }),
      prisma.post.count({ where: { authorId: user.id } })
    ]);

    // Create JWT token
    const payload = {
      userId: user.id
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '7d' });

    const { password: _, ...userWithoutPassword } = user;

    res.json({
      token,
      user: {
        ...userWithoutPassword,
        followersCount,
        followingCount,
        postsCount
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    console.error('Login error details:', {
      message: error.message,
      stack: error.stack,
      email: email
    });
    res.status(500).json({ 
      message: 'Server error during login', 
      error: process.env.NODE_ENV === 'development' ? error.message : undefined 
    });
  }
});

// @route   GET /api/auth/me
// @desc    Get current user
// @access  Private
router.get('/me', auth, async (req, res) => {
  try {
    const [followersCount, followingCount, postsCount] = await Promise.all([
      prisma.follow.count({ where: { followingId: req.user.id } }),
      prisma.follow.count({ where: { followerId: req.user.id } }),
      prisma.post.count({ where: { authorId: req.user.id } })
    ]);

    res.json({
      ...req.user,
      followersCount,
      followingCount,
      postsCount
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
