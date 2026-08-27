#!/usr/bin/env node
/**
 * Cria (ou promove) o administrador do Lumio.
 *
 * Como o cadastro passou a exigir convite, precisa existir uma primeira conta
 * de admin criada por fora — é ela que gera o primeiro convite. Sem isso
 * ninguém conseguiria entrar num sistema recém-instalado.
 *
 * Uso:
 *   node scripts/create-admin.js <email> <senha> [usuario] [nome]
 *
 * Se o email já existir, a conta é promovida a admin e a senha é atualizada.
 *
 * Para tornar uma conta o ADMINISTRADOR PRINCIPAL — invisível na lista de
 * usuários e impossível de rebaixar, bloquear ou apagar — defina o email dela em
 * ROOT_ADMIN_EMAIL no .env. Isso fica fora do banco de propósito: nenhuma rota
 * da API consegue conceder nem retirar esse status.
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const prisma = require('../src/lib/prisma');

async function main() {
  const [email, password, username, name] = process.argv.slice(2);

  if (!email || !password) {
    console.error('Uso: node scripts/create-admin.js <email> <senha> [usuario] [nome]');
    process.exit(1);
  }

  if (password.length < 6) {
    console.error('A senha precisa de pelo menos 6 caracteres.');
    process.exit(1);
  }

  const hashed = await bcrypt.hash(password, 10);
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    await prisma.user.update({
      where: { email },
      data: { password: hashed, role: 'admin', isBanned: false, canMessage: true }
    });
    console.log(`Conta ${email} promovida a administrador e senha atualizada.`);
    return;
  }

  const user = await prisma.user.create({
    data: {
      email,
      password: hashed,
      username: username || email.split('@')[0],
      name: name || 'Administrador',
      role: 'admin'
    },
    select: { email: true, username: true }
  });

  console.log(`Administrador criado: ${user.email} (usuário @${user.username})`);
}

main()
  .catch((error) => {
    if (error.code === 'P2002') {
      console.error(`Já existe uma conta com esse ${error.meta?.target?.join(', ') || 'valor'}.`);
    } else {
      console.error('Erro ao criar administrador:', error.message);
    }
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
