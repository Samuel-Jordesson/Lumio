// Função da Vercel: roda o backend (Express) no mesmo projeto do site.
// Fica aqui porque a Root Directory do projeto na Vercel é "frontend".
// Todas as chamadas a /api/* e /media/* chegam aqui (ver vercel.json).
module.exports = require('../../backend/src/app');
