const { PrismaClient } = require('@prisma/client');

// Um único PrismaClient para todo o processo. Cada `new PrismaClient()` abre seu
// próprio pool de conexões, o que estoura o limite do Postgres gerenciado.
// Em desenvolvimento o nodemon recarrega os módulos, então guardamos a instância
// no globalThis para não vazar pools a cada reload.
const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.__lumioPrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'production' ? ['error'] : ['warn', 'error']
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__lumioPrisma = prisma;
}

module.exports = prisma;
