const multer = require('multer');
const express = require('express');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');

const router = express.Router();

// Sem limite de quantidade de figurinhas por usuário.
//
// O teto de tamanho continua existindo porque o multer usa memoryStorage: o
// arquivo inteiro vai para a RAM antes de virar Base64. Sem nenhum teto, um
// upload grande derruba o processo por falta de memória — é travar o servidor,
// não só ocupar banco. 5MB alinha as figurinhas com o resto do app (posts,
// avatar e anexos de chat usam o mesmo valor).
const MAX_STICKER_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_STICKER_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) return cb(null, true);
    cb(new Error('A figurinha precisa ser uma imagem.'), false);
  }
});

const handleUpload = (req, res, next) => {
  upload.single('image')(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'A figurinha precisa ter no máximo 5MB.' });
    }
    return res.status(400).json({ message: error.message || 'Falha ao enviar a figurinha.' });
  });
};

// @route   GET /api/stickers
// @desc    Figurinhas do usuário
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const stickers = await prisma.sticker.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, image: true, createdAt: true }
    });

    res.json(stickers);
  } catch (error) {
    console.error('Get stickers error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/stickers
// @desc    Transforma uma imagem enviada em figurinha
// @access  Private
router.post('/', auth, handleUpload, async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Escolha uma imagem para virar figurinha.' });
  }

  try {
    const sticker = await prisma.sticker.create({
      data: {
        image: `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`,
        userId: req.user.id
      },
      select: { id: true, image: true, createdAt: true }
    });

    res.json(sticker);
  } catch (error) {
    console.error('Create sticker error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/stickers/from-message
// @desc    Copia para a sua coleção uma figurinha vista no chat
// @access  Private
router.post('/from-message', auth, async (req, res) => {
  const { messageId, scope } = req.body;

  if (!messageId || !['global', 'direct'].includes(scope)) {
    return res.status(400).json({ message: 'Mensagem inválida.' });
  }

  try {
    let message;

    if (scope === 'global') {
      // Chat geral é público: basta a mensagem existir.
      message = await prisma.globalMessage.findUnique({
        where: { id: messageId },
        select: { image: true, isSticker: true }
      });
    } else {
      // Em conversa privada, só quem participa dela pode copiar.
      message = await prisma.message.findFirst({
        where: {
          id: messageId,
          conversation: { participants: { some: { userId: req.user.id } } }
        },
        select: { image: true, isSticker: true }
      });
    }

    if (!message || !message.isSticker || !message.image) {
      return res.status(404).json({ message: 'Figurinha não encontrada.' });
    }

    // Evita duplicar a mesma figurinha na coleção.
    const existing = await prisma.sticker.findFirst({
      where: { userId: req.user.id, image: message.image },
      select: { id: true }
    });
    if (existing) {
      return res.status(409).json({ message: 'Essa figurinha já está nas suas.' });
    }

    const sticker = await prisma.sticker.create({
      data: { image: message.image, userId: req.user.id },
      select: { id: true, image: true, createdAt: true }
    });

    res.json(sticker);
  } catch (error) {
    console.error('Copy sticker error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/stickers/:id
// @desc    Apaga uma figurinha do usuário
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    // deleteMany com userId garante que ninguém apague figurinha de outra
    // pessoa — um delete só por id não checaria o dono.
    const { count } = await prisma.sticker.deleteMany({
      where: { id: req.params.id, userId: req.user.id }
    });

    if (count === 0) {
      return res.status(404).json({ message: 'Figurinha não encontrada' });
    }

    res.json({ message: 'Figurinha apagada' });
  } catch (error) {
    console.error('Delete sticker error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
