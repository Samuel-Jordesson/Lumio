const express = require('express');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const requireAdmin = require('../middleware/admin');
const { generateCode } = require('../lib/invites');
const { isRootAdminEmail, rootEmail } = require('../lib/rootAdmin');

const router = express.Router();

// Todas as rotas daqui exigem sessão válida E papel de administrador.
router.use(auth, requireAdmin);

const userFields = {
  id: true,
  name: true,
  username: true,
  email: true,
  avatar: true,
  role: true,
  isBanned: true,
  canMessage: true,
  createdAt: true,
  _count: { select: { posts: true } }
};

// @route   GET /api/admin/users
// @desc    Lista usuários, com busca opcional
router.get('/users', async (req, res) => {
  try {
    const search = (req.query.search || '').trim();

    const filters = [];

    if (search) {
      filters.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { username: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } }
        ]
      });
    }

    // O admin principal não aparece para ninguém — nem para ele mesmo. Filtrar
    // na consulta, e não depois, evita que ele vaze pela paginação.
    // A negação vai no `NOT` de fora: o Prisma não aceita `mode` dentro de
    // `not: { equals }`, e a consulta inteira falha se for montada assim.
    const root = rootEmail();
    if (root) {
      filters.push({ NOT: { email: { equals: root, mode: 'insensitive' } } });
    }

    const where = filters.length > 0 ? { AND: filters } : {};

    const users = await prisma.user.findMany({
      where,
      select: userFields,
      orderBy: { createdAt: 'desc' },
      take: 100
    });

    res.json(users.map(({ _count, ...u }) => ({ ...u, postsCount: _count.posts })));
  } catch (error) {
    console.error('Admin list users error:', error);
    res.status(500).json({ message: 'Erro ao carregar usuários.' });
  }
});

// @route   PATCH /api/admin/users/:id
// @desc    Muda papel, bloqueio de acesso ou permissão de mensagem
router.patch('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { role, isBanned, canMessage } = req.body;

    // Sem isto um admin poderia se rebaixar ou se bloquear por engano e perder
    // o acesso ao painel — possivelmente deixando o sistema sem nenhum admin.
    if (id === req.user.id) {
      return res.status(400).json({ message: 'Você não pode alterar a própria conta por aqui.' });
    }

    // O admin principal não pode ser alterado por ninguém. A checagem é pelo
    // alvo no banco, não pelo que veio na requisição.
    const target = await prisma.user.findUnique({ where: { id }, select: { email: true } });
    if (!target) {
      return res.status(404).json({ message: 'Usuário não encontrado.' });
    }
    if (isRootAdminEmail(target.email)) {
      return res.status(403).json({ message: 'Esta conta não pode ser alterada.' });
    }

    const data = {};
    if (role === 'admin' || role === 'user') data.role = role;
    if (typeof isBanned === 'boolean') data.isBanned = isBanned;
    if (typeof canMessage === 'boolean') data.canMessage = canMessage;

    if (Object.keys(data).length === 0) {
      return res.status(400).json({ message: 'Nada para alterar.' });
    }

    const user = await prisma.user.update({
      where: { id },
      data,
      select: userFields
    });

    const { _count, ...rest } = user;
    res.json({ ...rest, postsCount: _count.posts });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ message: 'Usuário não encontrado.' });
    }
    console.error('Admin update user error:', error);
    res.status(500).json({ message: 'Erro ao atualizar usuário.' });
  }
});

// @route   DELETE /api/admin/users/:id
// @desc    Apaga um usuário e tudo que é dele (cascata do banco)
router.delete('/users/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (id === req.user.id) {
      return res.status(400).json({ message: 'Você não pode apagar a própria conta por aqui.' });
    }

    const target = await prisma.user.findUnique({
      where: { id },
      select: { role: true, email: true }
    });
    if (!target) {
      return res.status(404).json({ message: 'Usuário não encontrado.' });
    }

    if (isRootAdminEmail(target.email)) {
      return res.status(403).json({ message: 'Esta conta não pode ser apagada.' });
    }

    // Apagar um admin direto é fácil demais de fazer sem querer. Exige rebaixar
    // antes, o que obriga a passar por duas ações conscientes.
    if (target.role === 'admin') {
      return res.status(400).json({
        message: 'Remova o cargo de administrador antes de apagar esta conta.'
      });
    }

    await prisma.user.delete({ where: { id } });
    res.json({ message: 'Usuário apagado.' });
  } catch (error) {
    console.error('Admin delete user error:', error);
    res.status(500).json({ message: 'Erro ao apagar usuário.' });
  }
});

// @route   GET /api/admin/invites
// @desc    Lista os convites, usados e não usados
router.get('/invites', async (req, res) => {
  try {
    const invites = await prisma.inviteCode.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        code: true,
        note: true,
        usedAt: true,
        createdAt: true,
        createdBy: { select: { id: true, name: true, username: true } },
        usedBy: { select: { id: true, name: true, username: true, avatar: true } }
      }
    });

    res.json(invites);
  } catch (error) {
    console.error('Admin list invites error:', error);
    res.status(500).json({ message: 'Erro ao carregar convites.' });
  }
});

// @route   POST /api/admin/invites
// @desc    Gera um novo código de convite
router.post('/invites', async (req, res) => {
  try {
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 120) : null;

    // O código é aleatório e único no banco. A colisão é praticamente
    // impossível, mas se acontecer é melhor tentar de novo do que falhar.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const invite = await prisma.inviteCode.create({
          data: { code: generateCode(), note: note || null, createdById: req.user.id },
          select: {
            id: true,
            code: true,
            note: true,
            usedAt: true,
            createdAt: true,
            createdBy: { select: { id: true, name: true, username: true } },
            usedBy: { select: { id: true, name: true, username: true, avatar: true } }
          }
        });
        return res.status(201).json(invite);
      } catch (error) {
        if (error.code !== 'P2002') throw error;
      }
    }

    res.status(500).json({ message: 'Não foi possível gerar um código. Tente de novo.' });
  } catch (error) {
    console.error('Admin create invite error:', error);
    res.status(500).json({ message: 'Erro ao gerar convite.' });
  }
});

// @route   DELETE /api/admin/invites/:id
// @desc    Cancela um convite ainda não usado
router.delete('/invites/:id', async (req, res) => {
  try {
    // `usedAt: null` na condição: apagar um convite já usado apagaria o
    // registro de quem entrou por ele, que é justamente o histórico útil.
    const result = await prisma.inviteCode.deleteMany({
      where: { id: req.params.id, usedAt: null }
    });

    if (result.count === 0) {
      return res.status(400).json({ message: 'Convite não encontrado ou já utilizado.' });
    }

    res.json({ message: 'Convite cancelado.' });
  } catch (error) {
    console.error('Admin delete invite error:', error);
    res.status(500).json({ message: 'Erro ao cancelar convite.' });
  }
});

// @route   DELETE /api/admin/posts/:id
// @desc    Apaga a publicação de qualquer pessoa
router.delete('/posts/:id', async (req, res) => {
  try {
    await prisma.post.delete({ where: { id: req.params.id } });
    res.json({ message: 'Publicação apagada.' });
  } catch (error) {
    if (error.code === 'P2025') {
      return res.status(404).json({ message: 'Publicação não encontrada.' });
    }
    console.error('Admin delete post error:', error);
    res.status(500).json({ message: 'Erro ao apagar publicação.' });
  }
});

module.exports = router;
