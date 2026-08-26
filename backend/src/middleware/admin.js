// Exige que quem fez a requisição seja administrador.
//
// Sempre usado depois do `auth`, que é quem carrega `req.user` a partir do
// banco. O papel nunca é lido do token: assim, rebaixar um admin tem efeito
// imediato, sem esperar o token de sete dias expirar.
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ message: 'Acesso restrito a administradores.' });
  }
  next();
};

module.exports = requireAdmin;
