const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const { isRootAdmin } = require('../lib/rootAdmin');


const auth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      return res.status(401).json({ message: 'No token, authorization denied' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        username: true,
        name: true,
        avatar: true,
        theme: true,
        bio: true,
        xp: true,
        role: true,
        isBanned: true,
        canMessage: true,
        createdAt: true
      }
    });

    if (!user) {
      return res.status(401).json({ message: 'Token is not valid' });
    }

    // O admin principal é administrador por definição. Se o banco disser outra
    // coisa — por um erro, ou por alguém mexendo direto na tabela — o que vale
    // é isto, e é o que garante que ninguém consegue tirar esse acesso.
    if (isRootAdmin(user)) {
      user.role = 'admin';
      user.isBanned = false;
      user.canMessage = true;
    }

    // Conferido a cada requisição, não só no login: um banimento precisa valer
    // na hora, e o token de sete dias continuaria válido até expirar.
    if (user.isBanned) {
      return res.status(403).json({ message: 'Esta conta foi bloqueada.' });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({ message: 'Token is not valid' });
  }
};

module.exports = auth;
