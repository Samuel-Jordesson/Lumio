const multer = require('multer');
const express = require('express');
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');
const storage = require('../lib/storage');

const router = express.Router();

// Sem limite de quantidade de figurinhas por usuário.
//
// A figurinha vai para o disco, não mais como Base64 dentro do banco. Isso é o
// que torna GIF prático: um GIF animado de alguns MB viraria uma linha de vários
// MB no Postgres, carregada inteira em toda listagem de figurinhas. Em disco ele
// é só mais um arquivo, servido e cacheado pelo navegador como qualquer imagem.
//
// As figurinhas antigas continuam guardadas como data URL e seguem funcionando:
// o frontend só coloca o valor no `src` da imagem, seja URL ou Base64.
const MAX_STICKER_BYTES = 20 * 1024 * 1024;

// Lista fechada, e não `image/*`: um mimetype inventado passaria pelo prefixo e
// cairia no caminho genérico de extensão. GIF e WebP entram para permitir
// figurinha animada.
const STICKER_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      storage
        .destinationDir()
        .then(({ folder, dir }) => {
          file.folder = folder;
          cb(null, dir);
        })
        .catch(cb);
    },
    filename: (req, file, cb) => cb(null, storage.generateName(file))
  }),
  limits: { fileSize: MAX_STICKER_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    if (STICKER_TYPES.has(file.mimetype)) return cb(null, true);
    cb(new Error('A figurinha precisa ser PNG, JPG, GIF ou WebP.'), false);
  }
});

const handleUpload = (req, res, next) => {
  upload.single('image')(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'A figurinha precisa ter no máximo 20MB.' });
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
    const saved = await storage.save(req.file);

    const sticker = await prisma.sticker.create({
      data: { image: saved.url, userId: req.user.id },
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
