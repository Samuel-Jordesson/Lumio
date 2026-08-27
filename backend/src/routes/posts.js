const express = require('express');
const { body, validationResult } = require('express-validator');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const { mediaUpload } = require('../middleware/mediaUpload');
const storage = require('../lib/storage');
const { postXp, awardXp } = require('../lib/xp');
const { syncPostHashtags, registerSearch, trendingHashtags } = require('../lib/hashtags');
const {
  parseMedia,
  parsePagination,
  cursorArgs,
  splitPage,
  serializePosts,
  postInclude
} = require('../lib/posts');

const router = express.Router();

// @route   GET /api/posts
// @desc    Feed. ?scope=all traz posts de todo mundo; ?scope=following (padrão)
//          traz só de quem o usuário segue, mais os próprios posts.
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    const scope = req.query.scope === 'all' ? 'all' : 'following';

    let where = {};

    if (scope === 'following') {
      const following = await prisma.follow.findMany({
        where: { followerId: req.user.id },
        select: { followingId: true }
      });

      const followingIds = following.map(f => f.followingId);
      followingIds.push(req.user.id); // Include current user's posts

      where = { authorId: { in: followingIds } };
    }

    const rows = await prisma.post.findMany({
      where,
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
    console.error('Get posts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/posts
// @desc    Create a post
// @access  Private
router.post('/', auth, mediaUpload('media', 10), [
  body('content').optional().trim().isLength({ max: 500 })
    .withMessage('O post pode ter no máximo 500 caracteres')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  const content = (req.body.content || '').trim();
  const files = req.files || [];

  if (!content && files.length === 0) {
    return res.status(400).json({ message: 'Escreva algo ou anexe um arquivo.' });
  }

  try {
    // Grava em disco e guarda só a URL — nada de Base64 no banco.
    const saved = await Promise.all(files.map((file) => storage.save(file)));
    const media = saved.length > 0 ? JSON.stringify(saved) : null;

    const post = await prisma.post.create({
      data: {
        content,
        media,
        authorId: req.user.id
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            avatar: true
          }
        }
      }
    });

    // Assuntos marcados com # no texto viram tags pesquisáveis.
    await syncPostHashtags(post.id, content);

    // Publicar rende XP. Vale pela mídia mais "cara" do post, e nunca derruba
    // a resposta se falhar.
    const { io } = require('../server');
    const progress = await awardXp(req.user.id, postXp(saved), io);

    res.json({
      id: post.id,
      content: post.content,
      images: [],
      media: parseMedia(post),
      author: post.author,
      likesCount: 0,
      commentsCount: 0,
      isLiked: false,
      createdAt: post.createdAt,
      xpGain: progress
    });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/posts/:id/like
// @desc    Like/unlike a post
// @access  Private
router.post('/:id/like', auth, async (req, res) => {
  try {
    const { id } = req.params;

    const post = await prisma.post.findUnique({
      where: { id },
      select: { id: true, authorId: true }
    });

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if already liked
    const existingLike = await prisma.like.findUnique({
      where: {
        userId_postId: {
          userId: req.user.id,
          postId: id
        }
      }
    });

    if (existingLike) {
      // Unlike
      await prisma.like.delete({
        where: {
          userId_postId: {
            userId: req.user.id,
            postId: id
          }
        }
      });
      res.json({ message: 'Post unliked' });
    } else {
      // Like
      await prisma.like.create({
        data: {
          userId: req.user.id,
          postId: id
        }
      });

      // Create notification if user is liking someone else's post
      if (post.authorId !== req.user.id) {
        await prisma.notification.create({
          data: {
            type: 'like',
            userId: post.authorId,
            senderId: req.user.id,
            postId: id
          }
        });
      }

      res.json({ message: 'Post liked' });
    }
  } catch (error) {
    console.error('Like post error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/posts/:id
// @desc    Update a post
// @access  Private
router.put('/:id', auth, mediaUpload('media', 10), [
  body('content', 'Content is required').not().isEmpty().isLength({ max: 500 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  try {
    const { id } = req.params;
    const { content } = req.body;

    // Check if post exists and user owns it
    const existingPost = await prisma.post.findUnique({
      where: { id },
      select: { authorId: true, media: true }
    });

    if (!existingPost) {
      return res.status(404).json({ message: 'Post não encontrado' });
    }

    if (existingPost.authorId !== req.user.id) {
      return res.status(403).json({ message: 'Não autorizado a editar este post' });
    }

    const data = { content };

    // Anexos novos substituem os antigos; os arquivos antigos saem do disco
    // para não virar lixo órfão.
    if (req.files && req.files.length > 0) {
      const saved = await Promise.all(req.files.map((file) => storage.save(file)));
      data.media = JSON.stringify(saved);
      data.images = null;

      for (const item of parseMedia(existingPost)) {
        await storage.remove(item.url);
      }
    }

    const updatedPost = await prisma.post.update({
      where: { id },
      data,
      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            avatar: true
          }
        },
        _count: {
          select: {
            likes: true,
            comments: true
          }
        }
      }
    });

    // Editar o texto pode ter tirado ou acrescentado assuntos.
    await syncPostHashtags(updatedPost.id, content);

    // Check if current user liked the post
    const isLiked = await prisma.like.findUnique({
      where: {
        userId_postId: {
          userId: req.user.id,
          postId: id
        }
      }
    });

    res.json({
      id: updatedPost.id,
      content: updatedPost.content,
      images: updatedPost.images ? JSON.parse(updatedPost.images) : [],
      media: parseMedia(updatedPost),
      author: updatedPost.author,
      likesCount: updatedPost._count.likes,
      commentsCount: updatedPost._count.comments,
      isLiked: !!isLiked,
      createdAt: updatedPost.createdAt
    });
  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// @route   DELETE /api/posts/:id
// @desc    Delete a post
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;

    // Check if post exists and user owns it
    const existingPost = await prisma.post.findUnique({
      where: { id },
      select: { authorId: true, media: true }
    });

    if (!existingPost) {
      return res.status(404).json({ message: 'Post não encontrado' });
    }

    if (existingPost.authorId !== req.user.id) {
      return res.status(403).json({ message: 'Não autorizado a excluir este post' });
    }

    await prisma.post.delete({ where: { id } });

    // Apaga os arquivos depois do post: se falhar, sobra arquivo órfão em vez
    // de um post apontando para arquivo inexistente.
    for (const item of parseMedia(existingPost)) {
      await storage.remove(item.url);
    }

    res.json({ message: 'Post excluído com sucesso' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ message: 'Erro no servidor' });
  }
});

// @route   GET /api/posts/trending
// @desc    Get trending posts
// @access  Public
router.get('/trending', async (req, res) => {
  try {
    const posts = await prisma.post.findMany({
      include: {
        author: {
          select: {
            name: true,
            username: true,
            avatar: true
          }
        },
        _count: {
          select: {
            likes: true,
            comments: true
          }
        }
      },
      orderBy: [
        { likes: { _count: 'desc' } },
        { comments: { _count: 'desc' } },
        { createdAt: 'desc' }
      ],
      take: 10
    });

    res.json(posts.map(post => ({
      id: post.id,
      content: post.content,
      images: post.images ? JSON.parse(post.images) : [],
      author: post.author,
      likesCount: post._count.likes,
      commentsCount: post._count.comments,
      createdAt: post.createdAt
    })));
  } catch (error) {
    console.error('Get trending posts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/posts/recent
// @desc    Posts recentes de todo mundo. ?media=photos traz só os que têm
//          imagem; ?media=videos existe para a aba do Explorar, mas hoje sempre
//          volta vazio — o upload só aceita `image/*` (ver middleware/upload.js).
// @access  Public
router.get('/recent', async (req, res) => {
  try {
    const pagination = parsePagination(req.query);
    const { media, q } = req.query;

    const filters = [];

    if (media === 'photos') {
      // `images` guarda um array JSON em texto; sem imagem é null ou "[]".
      filters.push({
        OR: [
          { AND: [{ images: { not: null } }, { NOT: { images: '[]' } }] },
          { media: { contains: '"kind":"image"' } }
        ]
      });
    } else if (media === 'videos') {
      filters.push({ media: { contains: '"kind":"video"' } });
    }

    // `mode: 'insensitive'` é necessário no Postgres — sem ele, procurar "ana"
    // não encontraria "Ana".
    if (typeof q === 'string' && q.trim().length >= 2) {
      const term = q.trim();
      // Buscar "carro" precisa achar quem marcou "#carro", mesmo que a palavra
      // não apareça solta no texto. E buscar "#carro" precisa funcionar igual.
      const tag = term.replace(/^#/, '').toLowerCase();

      filters.push({
        OR: [
          { content: { contains: term, mode: 'insensitive' } },
          { hashtags: { some: { hashtag: { tag } } } }
        ]
      });

      // Conta a busca para o ranking de "em alta". Não espera a resposta: é um
      // efeito colateral e não deve atrasar a busca de quem está esperando.
      registerSearch(tag);
    }

    const where = filters.length > 0 ? { AND: filters } : {};

    const rows = await prisma.post.findMany({
      where,
      include: postInclude,
      orderBy: { createdAt: 'desc' },
      ...cursorArgs(pagination)
    });

    const { items, hasMore, nextCursor } = splitPage(rows, pagination.limit);

    // Rota pública: sem usuário logado não há isLiked para calcular.
    res.json({
      posts: items.map(post => ({
        id: post.id,
        content: post.content,
        images: post.images ? JSON.parse(post.images) : [],
        media: parseMedia(post),
        author: post.author,
        likesCount: post._count.likes,
        commentsCount: post._count.comments,
        createdAt: post.createdAt
      })),
      hasMore,
      nextCursor
    });
  } catch (error) {
    console.error('Get recent posts error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/posts/hashtags/trending
// @desc    Assuntos em alta
// @access  Public
//
// Antes de /:id para "hashtags" não ser lido como id de publicação.
router.get('/hashtags/trending', async (req, res) => {
  try {
    const parsed = parseInt(req.query.limit, 10);
    const limit = Number.isNaN(parsed) ? 8 : Math.min(Math.max(parsed, 1), 20);

    res.json(await trendingHashtags(limit));
  } catch (error) {
    console.error('Trending hashtags error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/posts/:id/comments
// @desc    Get comments for a post
// @access  Private
router.get('/:id/comments', auth, async (req, res) => {
  try {
    const { id } = req.params;

    const comments = await prisma.comment.findMany({
      where: {
        postId: id
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            avatar: true
          }
        }
      },
      orderBy: {
        createdAt: 'asc'
      }
    });

    res.json(comments);
  } catch (error) {
    console.error('Get comments error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/posts/:id/comments
// @desc    Add comment to a post
// @access  Private
router.post('/:id/comments', auth, [
  body('content', 'Comment content is required').not().isEmpty().isLength({ max: 500 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ message: errors.array()[0].msg });
  }

  try {
    const { id } = req.params;
    const { content } = req.body;

    // Check if post exists
    const post = await prisma.post.findUnique({
      where: { id },
      select: { id: true, authorId: true }
    });

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const comment = await prisma.comment.create({
      data: {
        content,
        userId: req.user.id,
        postId: id
      },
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
    });

    // Create notification if user is commenting on someone else's post
    if (post.authorId !== req.user.id) {
      await prisma.notification.create({
        data: {
          type: 'comment',
          userId: post.authorId,
          senderId: req.user.id,
          postId: id
        }
      });
    }

    res.json(comment);
  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
