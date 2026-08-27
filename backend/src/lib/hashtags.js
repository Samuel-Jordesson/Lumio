const prisma = require('./prisma');

// Hashtags das publicações.
//
// A tag é extraída do texto do post e guardada normalizada: minúscula e sem o
// "#". Isso faz "#Carro", "#CARRO" e "#carro" caírem na mesma tag, que é o que
// a pessoa espera ao buscar.

// Aceita letras (com acento), números, _ e -. Precisa começar com letra ou
// número: "#_" ou "#123" sozinho não são assunto, e exigir ao menos um caractere
// de letra evita transformar "#1" em tag.
//
// O `(?<![\w#])` impede casar o "#" do meio de uma palavra ou de "##".
const HASHTAG_PATTERN = /(?<![\w#])#([\p{L}\p{N}][\p{L}\p{N}_-]{0,49})/gu;

const MAX_PER_POST = 10;

/** Normaliza uma tag para o formato guardado no banco. */
function normalizeTag(raw) {
  return String(raw || '')
    .replace(/^#/, '')
    .trim()
    .toLowerCase();
}

/**
 * Tags encontradas num texto, sem repetição.
 *
 * O teto por publicação existe para que ninguém empurre um post para dezenas de
 * assuntos de uma vez só — seria a forma mais barata de aparecer em tudo.
 */
function extractTags(content) {
  const found = new Set();

  for (const match of String(content || '').matchAll(HASHTAG_PATTERN)) {
    const tag = normalizeTag(match[1]);
    // Só letras/números, sem tag composta apenas de números.
    if (tag && /\p{L}/u.test(tag)) found.add(tag);
    if (found.size >= MAX_PER_POST) break;
  }

  return [...found];
}

/**
 * Sincroniza as tags de uma publicação com o texto dela.
 *
 * Chamado ao criar e ao editar. Apaga os vínculos que sumiram do texto e cria
 * os novos, para que editar um post não deixe tags fantasmas.
 *
 * Nunca lança: marcar hashtag é efeito colateral da publicação, e uma falha
 * aqui não pode impedir alguém de postar.
 */
async function syncPostHashtags(postId, content) {
  try {
    const tags = extractTags(content);

    await prisma.postHashtag.deleteMany({
      where: { postId, hashtag: { tag: { notIn: tags.length > 0 ? tags : [''] } } }
    });

    if (tags.length === 0) return [];

    // `upsert` porque a tag pode já existir de outro post.
    for (const tag of tags) {
      const hashtag = await prisma.hashtag.upsert({
        where: { tag },
        create: { tag },
        update: {},
        select: { id: true }
      });

      await prisma.postHashtag.upsert({
        where: { postId_hashtagId: { postId, hashtagId: hashtag.id } },
        create: { postId, hashtagId: hashtag.id },
        update: {}
      });
    }

    return tags;
  } catch (error) {
    console.error('Sync hashtags error:', error);
    return [];
  }
}

/** Registra que uma tag foi buscada, para o ranking de alta. */
async function registerSearch(term) {
  const tag = normalizeTag(term);
  if (!tag) return;

  try {
    await prisma.hashtag.updateMany({
      where: { tag },
      data: { searches: { increment: 1 } }
    });
  } catch (error) {
    console.error('Register hashtag search error:', error);
  }
}

const TRENDING_DAYS = 7;

/**
 * Tags em alta.
 *
 * O ranking é pelas publicações dos últimos dias, não pelo total desde sempre:
 * um assunto que bombou há um ano não está em alta hoje. As buscas entram como
 * sinal secundário — pesa menos que publicar porque buscar não cria conteúdo e
 * é barato de repetir.
 */
async function trendingHashtags(limit = 8) {
  const since = new Date(Date.now() - TRENDING_DAYS * 24 * 60 * 60 * 1000);

  const rows = await prisma.postHashtag.groupBy({
    by: ['hashtagId'],
    where: { createdAt: { gte: since } },
    _count: { _all: true },
    orderBy: { _count: { hashtagId: 'desc' } },
    // Busca mais do que vai mostrar: o reordenamento com as buscas pode mudar
    // quem entra no topo.
    take: limit * 3
  });

  if (rows.length === 0) return [];

  const hashtags = await prisma.hashtag.findMany({
    where: { id: { in: rows.map((row) => row.hashtagId) } },
    select: { id: true, tag: true, searches: true }
  });

  const byId = new Map(hashtags.map((h) => [h.id, h]));

  return rows
    .map((row) => {
      const hashtag = byId.get(row.hashtagId);
      if (!hashtag) return null;

      const posts = row._count._all;
      return {
        tag: hashtag.tag,
        posts,
        searches: hashtag.searches,
        score: posts * 3 + hashtag.searches
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score, ...rest }) => rest);
}

module.exports = {
  extractTags,
  normalizeTag,
  syncPostHashtags,
  registerSearch,
  trendingHashtags,
  TRENDING_DAYS,
  MAX_PER_POST
};
