const prisma = require('./prisma');

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

// Interpreta ?limit=&cursor= de forma segura. O cursor é o id do último post da
// página anterior (paginação por cursor — estável mesmo com posts novos chegando).
function parsePagination(query) {
  const parsed = parseInt(query.limit, 10);
  const limit = Number.isNaN(parsed) ? DEFAULT_LIMIT : Math.min(Math.max(parsed, 1), MAX_LIMIT);
  const cursor = typeof query.cursor === 'string' && query.cursor ? query.cursor : null;

  return { limit, cursor };
}

// Argumentos de cursor para o findMany. Buscamos limit + 1 para saber se existe
// próxima página sem precisar de um count separado.
function cursorArgs({ limit, cursor }) {
  return {
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
  };
}

// Descarta o item extra e devolve o cursor da próxima página.
function splitPage(rows, limit) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;

  return {
    items,
    hasMore,
    nextCursor: hasMore ? items[items.length - 1].id : null
  };
}

// Descobre quais posts da página o usuário curtiu em UMA query, em vez de um
// findUnique por post (o N+1 que fazia o feed abrir dezenas de conexões).
async function likedPostIds(userId, postIds) {
  if (postIds.length === 0) return new Set();

  const likes = await prisma.like.findMany({
    where: { userId, postId: { in: postIds } },
    select: { postId: true }
  });

  return new Set(likes.map((like) => like.postId));
}

// Formato de post que o frontend espera.
// Posts antigos guardam Base64 em `images`; os novos guardam URLs em `media`.
// Ambos são devolvidos para o frontend renderizar sem se importar com a origem.
function parseMedia(post) {
  return post.media ? JSON.parse(post.media) : [];
}

function serializePost(post, likedIds) {
  return {
    id: post.id,
    content: post.content,
    images: post.images ? JSON.parse(post.images) : [],
    media: parseMedia(post),
    author: post.author,
    likesCount: post._count.likes,
    commentsCount: post._count.comments,
    isLiked: likedIds.has(post.id),
    createdAt: post.createdAt
  };
}

async function serializePosts(posts, userId) {
  const likedIds = await likedPostIds(userId, posts.map((post) => post.id));
  return posts.map((post) => serializePost(post, likedIds));
}

// include compartilhado pelas listagens de post.
const postInclude = {
  author: {
    select: { id: true, name: true, username: true, avatar: true, xp: true }
  },
  _count: {
    select: { likes: true, comments: true }
  }
};

module.exports = {
  parseMedia,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  parsePagination,
  cursorArgs,
  splitPage,
  serializePosts,
  postInclude
};
