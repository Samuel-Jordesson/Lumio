const { parseMedia } = require('./posts');

// Publicação compartilhada dentro de uma mensagem.
//
// O chat guarda só o id do post; o conteúdo é lido na hora de montar a resposta.
// A vantagem sobre copiar o texto para dentro da mensagem é que o card acompanha
// a publicação: se o autor editar, o card mostra a versão atual.

/** O que precisa ser carregado junto da mensagem para montar o card. */
const sharedPostInclude = {
  select: {
    id: true,
    content: true,
    media: true,
    images: true,
    createdAt: true,
    author: {
      select: { id: true, name: true, username: true, avatar: true, xp: true }
    }
  }
};

/**
 * Formata a publicação para o card.
 *
 * Se a publicação for apagada, o banco zera `sharedPostId` (SetNull) e o card
 * deixa de existir. É o comportamento certo para moderação: um post removido
 * não deve sobreviver dentro das conversas onde foi compartilhado.
 */
function serializeSharedPost(message) {
  if (!message.sharedPostId || !message.sharedPost) return null;

  const post = message.sharedPost;

  return {
    id: post.id,
    content: post.content,
    media: parseMedia(post),
    createdAt: post.createdAt,
    author: post.author
  };
}

module.exports = { sharedPostInclude, serializeSharedPost };
