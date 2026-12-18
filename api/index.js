// Função da Vercel: roda o backend (Express) no mesmo projeto do frontend.
// Todas as chamadas a /api/* e /media/* chegam aqui (ver vercel.json).
module.exports = require('../backend/src/app');
