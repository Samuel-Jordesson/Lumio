const multer = require('multer');

// Upload de anexo do chat: um arquivo por mensagem.
//
// Hoje só imagem. Vídeo, áudio e arquivos genéricos NÃO estão liberados de
// propósito: o anexo é gravado como Base64 dentro do Postgres (mesma abordagem
// dos posts), o que já é ruim para fotos e seria inviável para mídia pesada —
// um vídeo de 20MB vira ~27MB de texto carregado em memória a cada leitura.
// Liberar os outros tipos depende de migrar os anexos para um storage externo.
const fileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Por enquanto só é possível enviar imagens no chat.'), false);
  }
};

const chatUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1
  }
});

// Converte o erro do multer numa resposta JSON legível, em vez de cair no
// handler genérico de 500.
const handleChatUpload = (req, res, next) => {
  chatUpload.single('image')(req, res, (error) => {
    if (!error) return next();

    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ message: 'A imagem precisa ter no máximo 5MB.' });
    }

    return res.status(400).json({ message: error.message || 'Falha ao enviar o arquivo.' });
  });
};

module.exports = handleChatUpload;
