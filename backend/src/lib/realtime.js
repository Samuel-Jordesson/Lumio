// Guarda o Socket.io quando ele existe (servidor comum). Na Vercel fica null e
// as rotas simplesmente não emitem nada em tempo real.
let io = null;

module.exports = {
  setIO: (value) => { io = value; },
  getIO: () => io
};
