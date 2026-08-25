const test = require('node:test');
const assert = require('node:assert');

// cors.js lê CORS_ORIGINS no momento do require.
process.env.CORS_ORIGINS = 'https://lumio.com.br, https://www.lumio.com.br';
const { allowedOrigins, corsOptions, socketCorsOptions } = require('../src/lib/cors');

const allows = (origin) =>
  allowedOrigins.some((entry) =>
    entry instanceof RegExp ? entry.test(origin) : entry === origin
  );

test('aceita localhost em desenvolvimento', () => {
  assert.ok(allows('http://localhost:3000'));
});

test('aceita os domínios das plataformas de deploy', () => {
  assert.ok(allows('https://lumio-brown.vercel.app'));
  assert.ok(allows('https://backend-lumio-production.up.railway.app'));
  assert.ok(allows('https://lumio-frontend.onrender.com'));
});

test('aceita origens extras vindas de CORS_ORIGINS', () => {
  assert.ok(allows('https://lumio.com.br'));
  assert.ok(allows('https://www.lumio.com.br'), 'espaços em volta devem ser ignorados');
});

test('rejeita origens desconhecidas', () => {
  assert.ok(!allows('https://exemplo-malicioso.com'));
  assert.ok(!allows('http://lumio-brown.vercel.app'), 'http puro não deve passar');
  assert.ok(!allows('https://vercel.app.exemplo.com'), 'o padrão deve ancorar no fim');
});

test('Express e Socket.io compartilham a mesma lista', () => {
  assert.strictEqual(corsOptions.origin, socketCorsOptions.origin);
});
