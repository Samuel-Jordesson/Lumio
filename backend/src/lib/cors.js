// Origens permitidas, em um único lugar — o Express e o Socket.io consomem a
// mesma lista. Origens extras vêm de CORS_ORIGINS (separadas por vírgula), o que
// evita ter que fazer deploy para liberar um domínio novo.
const STATIC_ORIGINS = [
  'http://localhost:3000',
  'https://localhost:3000'
];

const ORIGIN_PATTERNS = [
  /^https:\/\/.*\.vercel\.app$/,
  /^https:\/\/.*\.onrender\.com$/,
  /^https:\/\/.*\.railway\.app$/,
  /^https:\/\/.*\.up\.railway\.app$/
];

const envOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const allowedOrigins = [...STATIC_ORIGINS, ...envOrigins, ...ORIGIN_PATTERNS];

const corsOptions = {
  origin: allowedOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'Accept-Language', 'Content-Language']
};

const socketCorsOptions = {
  origin: allowedOrigins,
  methods: ['GET', 'POST'],
  credentials: true
};

module.exports = { allowedOrigins, corsOptions, socketCorsOptions };
