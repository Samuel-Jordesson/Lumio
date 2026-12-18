const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

// Storage de anexos no banco de dados (tabela `media`).
//
// Os arquivos chegam primeiro num arquivo temporário (multer) e depois são
// guardados em bytes no banco. /uploads só continua para arquivos antigos.
//
// O servidor devolve cada arquivo em /media/<id> e aceita pedidos parciais
// (Range), para vídeos tocarem e avançarem sem baixar tudo antes.

// Na Vercel só /tmp aceita gravação; lá o arquivo fica só o tempo de ir pro banco.
const UPLOAD_ROOT = process.env.VERCEL
  ? path.join(require('os').tmpdir(), 'lumio-uploads')
  : path.join(__dirname, '../../uploads');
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

const prisma = require('./prisma');

// Endereço público dos arquivos guardados no banco: /media/<id>.
const MEDIA_PREFIX = '/media';

/**
 * Guarda o arquivo enviado dentro do banco de dados (tabela `media`).
 *
 * O multer grava o arquivo num lugar temporário enquanto ele chega. Aqui os
 * bytes são lidos, salvos no banco e o arquivo temporário é apagado. Quem
 * chama recebe só a URL (/media/<id>), que o servidor sabe devolver.
 */
async function save(file) {
  const data = file.path ? await fs.readFile(file.path) : file.buffer;

  try {
    const media = await prisma.media.create({
      data: {
        mimeType: file.mimetype,
        size: data.length,
        name: (file.originalname || 'arquivo').slice(0, 255),
        data
      },
      select: { id: true }
    });

    return {
      url: `${MEDIA_PREFIX}/${media.id}`,
      kind: kindFor(file.mimetype),
      mimeType: file.mimetype,
      size: data.length,
      name: file.originalname || media.id
    };
  } finally {
    if (file.path) {
      await fs.unlink(file.path).catch(() => {});
    }
  }
}

async function remove(url) {
  if (typeof url !== 'string') return;

  // Arquivo guardado no banco.
  if (url.startsWith(`${MEDIA_PREFIX}/`)) {
    const id = url.slice(MEDIA_PREFIX.length + 1);
    await prisma.media.deleteMany({ where: { id } }).catch((error) => {
      console.error('[storage] Falha ao apagar', url, error.message);
    });
    return;
  }

  // Arquivo antigo, ainda em disco.
  if (!url.startsWith(`${PUBLIC_PREFIX}/`)) return;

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
  PUBLIC_PREFIX,
  MEDIA_PREFIX
};
