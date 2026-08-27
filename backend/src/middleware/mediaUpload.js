const multer = require('multer');
const storage = require('../lib/storage');

// Upload de mídia (imagem, vídeo, áudio e arquivos).
//
// Grava em disco enquanto o arquivo chega, em vez de acumular na memória. Foi o
// que permitiu aceitar arquivos grandes: com `memoryStorage`, um vídeo de vários
// GB derrubaria o processo por falta de RAM antes de chegar ao fim.
//
// O multer escreve direto na pasta definitiva, então `lib/storage` não precisa
// copiar nada depois — só descrever o arquivo.
const GB = 1024 * 1024 * 1024;

// Teto alto, mas não ausente: sem nenhum limite, uma requisição maliciosa
// escreveria até encher o disco do servidor.
const MAX_BYTES = 10 * GB;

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

const humanSize = (bytes) => `${Math.round(bytes / GB)}GB`;

// Grava direto na pasta definitiva (uploads/AAAA-MM), com nome aleatório vindo
// do mimetype — nunca do nome enviado pelo cliente.
const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    storage
      .destinationDir()
      .then(({ folder, dir }) => {
        // Guardado no próprio arquivo para `lib/storage.save` montar a URL sem
        // recalcular a pasta — o mês poderia virar entre uma coisa e outra.
        file.folder = folder;
        cb(null, dir);
      })
      .catch(cb);
  },
  filename: (req, file, cb) => cb(null, storage.generateName(file))
});

const createUpload = (maxFiles) =>
  multer({
    storage: diskStorage,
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
        return res.status(400).json({ message: `O arquivo pode ter no máximo ${humanSize(MAX_BYTES)}.` });
      }
      if (error.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({ message: `Envie no máximo ${maxFiles} arquivos.` });
      }
      return res.status(400).json({ message: error.message || 'Falha ao enviar o arquivo.' });
    }

    next();
  });
};

module.exports = { mediaUpload, kindOf, MAX_BYTES };
