const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

// Storage de anexos em disco.
//
// Substitui o Base64-no-Postgres usado até aqui. A diferença importante não é
// só o tamanho do banco: servido por arquivo, o navegador consegue fazer
// requisições parciais (Range), que é o que permite dar play num vídeo sem
// baixá-lo inteiro e arrastar a barra de progresso. Com Base64 embutido no JSON
// isso é impossível — o vídeo inteiro teria que chegar antes do primeiro frame.
//
// Trocar por S3/R2/Cloudinary depois é reescrever só `save` e `remove`: o
// resto do código lida apenas com a URL devolvida.

const UPLOAD_ROOT = path.join(__dirname, '../../uploads');
const PUBLIC_PREFIX = '/uploads';

// Extensão a partir do mimetype, para o arquivo salvo não ficar sem sufixo
// (alguns players e o próprio navegador se apoiam nele).
// SVG ficou de fora de propósito: é XML e pode conter <script>, virando XSS
// quando aberto direto pela URL do arquivo.
const EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/mpeg': '.mp3',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/webm': '.weba',
  'application/pdf': '.pdf',
  'application/zip': '.zip'
};

// A extensão vem SÓ da tabela acima, nunca do nome enviado pelo cliente.
// Usar o nome original permitiria salvar "payload.html" e, como os arquivos são
// servidos estaticamente, o navegador o executaria como HTML — XSS persistente
// na origem da API.
const extensionFor = (file) => EXTENSIONS[file.mimetype] || '.bin';

// Categoria usada pelo frontend para escolher como renderizar.
const kindFor = (mimetype) => {
  if (mimetype.startsWith('image/')) return 'image';
  if (mimetype.startsWith('video/')) return 'video';
  if (mimetype.startsWith('audio/')) return 'audio';
  return 'file';
};

// Tipos que o navegador pode exibir embutidos com segurança. O resto é servido
// como download.
const INLINE_TYPES = new Set(Object.keys(EXTENSIONS).filter(
  (type) => type.startsWith('image/') || type.startsWith('video/') || type.startsWith('audio/')
));

// Subpasta por ano/mês evita um diretório único com dezenas de milhares de
// arquivos, que fica lento de listar no sistema de arquivos.
const currentFolder = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

// Pasta de destino do upload, criada sob demanda. O multer grava direto aqui.
async function destinationDir() {
  const folder = currentFolder();
  const dir = path.join(UPLOAD_ROOT, folder);
  await fs.mkdir(dir, { recursive: true });
  return { folder, dir };
}

// Nome aleatório: não confia no nome enviado pelo cliente (evita path traversal
// e colisões).
const generateName = (file) => `${crypto.randomUUID()}${extensionFor(file)}`;

/**
 * Monta os metadados do arquivo já gravado.
 *
 * O multer escreve o arquivo em disco enquanto ele chega (`diskStorage`), então
 * aqui não há nada para gravar — só descrever. É isso que torna possível aceitar
 * arquivos grandes: em nenhum momento o conteúdo inteiro fica na memória.
 *
 * O caminho com `file.buffer` continua para quem ainda envia em memória.
 */
async function save(file) {
  if (file.path) {
    // `file.folder` é posto pelo diskStorage do middleware de upload.
    return {
      url: `${PUBLIC_PREFIX}/${file.folder}/${file.filename}`,
      kind: kindFor(file.mimetype),
      mimeType: file.mimetype,
      size: file.size,
      name: file.originalname || file.filename
    };
  }

  const { folder, dir } = await destinationDir();
  const name = generateName(file);
  await fs.writeFile(path.join(dir, name), file.buffer);

  return {
    url: `${PUBLIC_PREFIX}/${folder}/${name}`,
    kind: kindFor(file.mimetype),
    mimeType: file.mimetype,
    size: file.size,
    name: file.originalname || name
  };
}

async function remove(url) {
  if (typeof url !== 'string' || !url.startsWith(`${PUBLIC_PREFIX}/`)) return;

  const relative = url.slice(PUBLIC_PREFIX.length + 1);
  const target = path.join(UPLOAD_ROOT, relative);

  // Garante que o caminho resolvido continua dentro de uploads/.
  if (!target.startsWith(UPLOAD_ROOT + path.sep)) return;

  try {
    await fs.unlink(target);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error('[storage] Falha ao apagar', url, error.message);
    }
  }
}

module.exports = {
  save,
  remove,
  kindFor,
  destinationDir,
  generateName,
  INLINE_TYPES,
  UPLOAD_ROOT,
  PUBLIC_PREFIX
};
