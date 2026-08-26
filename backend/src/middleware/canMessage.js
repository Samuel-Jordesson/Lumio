// Barra quem foi silenciado por um administrador.
//
// Vale para mensagens privadas e para as salas do chat geral. Usado sempre
// depois do `auth`, que carrega a permissão atual do banco — assim silenciar
// alguém tem efeito na próxima mensagem, sem depender do token expirar.
const requireCanMessage = (req, res, next) => {
  if (req.user && req.user.canMessage === false) {
    return res.status(403).json({
      message: 'Você está impedido de enviar mensagens.'
    });
  }
  next();
};

module.exports = requireCanMessage;
