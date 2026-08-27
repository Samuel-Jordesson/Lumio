// O administrador principal do Lumio.
//
// Definido por variável de ambiente, e não por uma coluna no banco, de
// propósito: nenhuma rota da API tem como conceder ou retirar esse status, nem
// por engano nem por falha de validação. Para mudar quem é o admin principal é
// preciso ter acesso ao servidor.
//
// O que esse status garante:
//   - a conta não aparece na lista de usuários do painel;
//   - ninguém pode rebaixá-la, bloqueá-la, silenciá-la ou apagá-la;
//   - ela é sempre administradora, independente do que estiver gravado no banco.
//
// ATENÇÃO: o vínculo é pelo email. Trocar o email da conta em Configurações faz
// perder o status até a variável ser atualizada no servidor.

const rootEmail = () => (process.env.ROOT_ADMIN_EMAIL || '').trim().toLowerCase();

/** Diz se um email é o do administrador principal. */
function isRootAdminEmail(email) {
  const root = rootEmail();
  // Sem a variável configurada, ninguém é admin principal — é melhor não ter a
  // proteção do que aplicá-la à conta errada.
  if (!root) return false;
  return typeof email === 'string' && email.trim().toLowerCase() === root;
}

/** Mesma checagem, a partir de um registro de usuário. */
const isRootAdmin = (user) => !!user && isRootAdminEmail(user.email);

module.exports = { isRootAdmin, isRootAdminEmail, rootEmail };
