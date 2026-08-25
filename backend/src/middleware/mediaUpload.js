const multer = require('multer');

// Upload de mídia (imagem, vídeo, áudio e arquivos).
//
// Continua usando memoryStorage porque o arquivo é gravado em disco logo em
// seguida por lib/storage. Por isso o teto de tamanho é obrigatório: o buffer
// inteiro passa pela RAM, e sem limite um upload grande derruba o processo.
const MB = 1024 * 1024;

const MAX_BYTES = 100 * MB;

// Tetos por categoria, aplicados depois que o multer identifica o tipo.
const LIMIT_BY_KIND = {
  image: 10 * MB,
  video: 100 * MB,
  audio: 25 * MB,
  file: 25 * MB
};

const ALLOWED_FILE_TYPES = new Set([
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);

// Lista fechada em vez de prefixo (`image/*`): com prefixo, um mimetype
// inventado como "image/anything" passaria pelo filtro e cairia no caminho
// genérico de extensão. Aqui só entra o que sabemos servir com segurança.
const ALLOWED_MEDIA_TYPES = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/gif': 'image',
  'image/webp': 'image',
  'video/mp4': 'video',
  'video/webm': 'video',
  'video/quicktime': 'video',
  'audio/mpeg': 'audio',
  'audio/ogg': 'audio',
  'audio/wav': 'audio',
  'audio/x-wav': 'audio',
  'audio/webm': 'audio'
};

const kindOf = (mimetype) => {
  if (ALLOWED_MEDIA_TYPES[mimetype]) return ALLOWED_MEDIA_TYPES[mimetype];
  return ALLOWED_FILE_TYPES.has(mimetype) ? 'file' : null;
};

const fileFilter = (req, file, cb) => {
  if (kindOf(file.mimetype)) return cb(null, true);
  cb(new Error(`Tipo de arquivo não suportado: ${file.mimetype}`), false);
};

const humanMb = (bytes) => `${Math.round(bytes / MB)}MB`;

// Aplica o limite específico da categoria. O multer só conhece um teto global,
// então a checagem fina acontece aqui, depois do parse.
const enforceKindLimits = (files) => {
  for (const file of files) {
    const kind = kindOf(file.mimetype);
    const limit = LIMIT_BY_KIND[kind];

    if (file.size > limit) {
      const label = { image: 'Imagens', video: 'Vídeos', audio: 'Áudios', file: 'Arquivos' }[kind];
      const error = new Error(`${label} podem ter no máximo ${humanMb(limit)}.`);
      error.status = 400;
      throw error;
    }
  }
};

const createUpload = (maxFiles) =>
  multer({
    storage: multer.memoryStorage(),
    fileFilter,
    limits: { fileSize: MAX_BYTES, files: maxFiles }
  });

// Middleware pronto para um campo `media` com N arquivos.
const mediaUpload = (field, maxFiles) => (req, res, next) => {
  const handler = maxFiles === 1
    ? createUpload(1).single(field)
    : createUpload(maxFiles).array(field, maxFiles);

  handler(req, res, (error) => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ message: `O arquivo pode ter no máximo ${humanMb(MAX_BYTES)}.` });
      }
      if (error.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({ message: `Envie no máximo ${maxFiles} arquivos.` });
      }
      return res.status(400).json({ message: error.message || 'Falha ao enviar o arquivo.' });
    }

    try {
      const files = req.files ? (Array.isArray(req.files) ? req.files : [req.files]) : [];
      enforceKindLimits(req.file ? [req.file] : files);
      next();
    } catch (limitError) {
      res.status(limitError.status || 400).json({ message: limitError.message });
    }
  });
};

module.exports = { mediaUpload, kindOf, LIMIT_BY_KIND };
