// Citação da mensagem respondida.
//
// A resposta guarda só o id da original; o conteúdo da citação é montado na
// leitura. Copiar o texto para dentro da resposta faria a citação continuar
// mostrando algo que já foi apagado.
//
// Se a original for apagada, o banco zera `replyToId` (SetNull) e a resposta
// simplesmente deixa de citar. É o comportamento desejado: uma mensagem
// removida não deve sobreviver como citação em outra.

/** Campos da mensagem original necessários para desenhar a citação. */
const replyInclude = (senderField) => ({
  select: {
    id: true,
    content: true,
    media: true,
    image: true,
    isSticker: true,
    [senderField]: { select: { id: true, name: true, username: true } }
  }
});

/** Resumo curto do que está sendo respondido. */
function serializeReply(message, senderField) {
  if (!message.replyToId || !message.replyTo) return null;

  const original = message.replyTo;
  const media = original.media ? JSON.parse(original.media) : null;

  return {
    id: original.id,
    content: original.content || '',
    author: original[senderField] || null,
    // O tipo do anexo permite escrever "Foto" ou "Vídeo" na citação, em vez de
    // deixá-la vazia quando a mensagem original não tinha texto.
    isSticker: original.isSticker,
    mediaKind: original.isSticker ? 'sticker' : media?.kind || (original.image ? 'image' : null)
  };
}

module.exports = { replyInclude, serializeReply };
