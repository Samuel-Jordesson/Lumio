require('dotenv').config();

// Variáveis sem as quais o servidor não tem como funcionar corretamente.
// Falhar no boot é melhor do que descobrir em runtime que JWT_SECRET é undefined
// (jwt.sign lança, e jwt.verify se comporta de forma imprevisível).
const REQUIRED = ['DATABASE_URL', 'JWT_SECRET'];

// Placeholders que vieram do env-example.txt e nunca deveriam chegar em produção.
const PLACEHOLDERS = [
  'sua_chave_jwt_super_secreta_aqui_123456789',
  'seu_google_client_id',
  'seu_google_client_secret',
  'change_me',
  'changeme'
];

function validateEnv() {
  const missing = REQUIRED.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    console.error(
      `[env] Variáveis obrigatórias ausentes: ${missing.join(', ')}.\n` +
        `[env] Configure-as antes de iniciar o servidor (veja env-example.txt).`
    );
    process.exit(1);
  }

  const secret = process.env.JWT_SECRET;

  if (PLACEHOLDERS.includes(secret)) {
    console.error(
      `[env] JWT_SECRET ainda é o valor de exemplo. Gere uma chave real:\n` +
        `      node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
    );
    process.exit(1);
  }

  if (process.env.NODE_ENV === 'production' && secret.length < 32) {
    console.error('[env] JWT_SECRET precisa de pelo menos 32 caracteres em produção.');
    process.exit(1);
  }
}

module.exports = { validateEnv };
