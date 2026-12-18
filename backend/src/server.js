const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { createServer } = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const path = require('path');
const prisma = require('./lib/prisma');
const { validateEnv } = require('./lib/env');
const { corsOptions, socketCorsOptions } = require('./lib/cors');
const { registerCallHandlers } = require('./lib/callSignaling');
const { registerVoiceHandlers } = require('./lib/voiceRooms');

// Falha cedo se faltar DATABASE_URL/JWT_SECRET, antes de aceitar qualquer request.
validateEnv();

const app = express();
const server = createServer(app);
const io = new Server(server, { cors: socketCorsOptions });

// Configure trust proxy for Railway
app.set('trust proxy', 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
  crossOriginEmbedderPolicy: false,
  // A API só devolve JSON; um CSP restritivo aqui não atrapalha o frontend
  // (que é servido pela Vercel) e protege as respostas de erro renderizadas.
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      // /uploads ainda serve imagens legadas.
      imgSrc: ["'self'", 'data:']
    }
  }
}));
app.use(cors(corsOptions));
app.use(morgan('combined'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting - Configuração mais permissiva para desenvolvimento
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // limit each IP to 1000 requests per windowMs (aumentado para desenvolvimento)
  trustProxy: true, // trust Railway proxy
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Pular rate limiting em desenvolvimento local
    return process.env.NODE_ENV === 'development' && req.ip === '::1';
  }
});
app.use('/api/', limiter);

// Login/registro são o alvo natural de força bruta, então levam um limite bem
// mais apertado que o resto da API.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { message: 'Muitas tentativas. Tente novamente em alguns minutos.' }
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Anexos gravados em disco (lib/storage). O express.static já responde a
// requisições Range, que é o que permite dar play e arrastar um vídeo sem
// baixá-lo inteiro.
const storage = require('./lib/storage');

app.use('/uploads', express.static(storage.UPLOAD_ROOT, {
  index: false,
  // Nome do arquivo é um UUID: o conteúdo nunca muda, então pode cachear forte.
  maxAge: '30d',
  immutable: true,
  setHeaders: (res, filePath) => {
    // Impede o navegador de "adivinhar" um tipo diferente do declarado.
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const type = res.getHeader('Content-Type');
    const baseType = typeof type === 'string' ? type.split(';')[0] : '';

    // Só imagem, vídeo e áudio abrem embutidos. PDF, zip e documentos vão como
    // download, para nunca serem interpretados como página nesta origem.
    if (!storage.INLINE_TYPES.has(baseType)) {
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
    }
  }
}));

// Arquivos guardados no banco (tabela `media`, ver lib/storage).
// Devolve os bytes com o tipo certo, para o navegador exibir a imagem ou tocar
// o vídeo como se fosse um arquivo comum. Aceita Range, para o vídeo poder
// começar a tocar e ser arrastado sem baixar tudo antes.
app.get('/media/:id', async (req, res) => {
  try {
    const media = await prisma.media.findUnique({ where: { id: req.params.id } });
    if (!media) return res.status(404).end();

    const data = Buffer.from(media.data);
    const baseType = media.mimeType.split(';')[0];

    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // O conteúdo de um id nunca muda, então pode cachear forte.
    res.setHeader('Cache-Control', 'public, max-age=2592000, immutable');
    res.setHeader('Accept-Ranges', 'bytes');

    // Só imagem, vídeo e áudio abrem embutidos. O resto vai como download.
    if (!storage.INLINE_TYPES.has(baseType)) {
      const safeName = media.name.replace(/["\\\r\n]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }

    const range = req.headers.range;
    const match = typeof range === 'string' && /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      let start = match[1] ? Number(match[1]) : data.length - Number(match[2]);
      let end = match[1] && match[2] ? Number(match[2]) : data.length - 1;
      start = Math.max(0, start);
      end = Math.min(end, data.length - 1);

      if (start > end || start >= data.length) {
        res.setHeader('Content-Range', `bytes */${data.length}`);
        return res.status(416).end();
      }

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${data.length}`);
      res.setHeader('Content-Length', end - start + 1);
      return res.end(data.subarray(start, end + 1));
    }

    res.setHeader('Content-Length', data.length);
    res.end(data);
  } catch (error) {
    console.error('Media error:', error);
    res.status(500).end();
  }
});

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    // Testar conexão com o banco
    await prisma.$queryRaw`SELECT 1`;
    
    res.status(200).json({ 
      status: 'OK', 
      message: 'Lumio API is running!',
      database: 'Connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({ 
      status: 'ERROR', 
      message: 'Database connection failed',
      database: 'Disconnected',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
})

// Socket.io authentication middleware
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) {
    return next(new Error('Authentication error'));
  }
  
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    socket.userId = decoded.userId;
    next();
  } catch (error) {
    return next(new Error('Authentication error'));
  }
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.userId);

  // Sala própria do usuário: permite excluí-lo de um broadcast (ele já tem a
  // mensagem localmente) mesmo com várias abas abertas.
  socket.join(`user:${socket.userId}`);

  // Sinalização de chamadas de voz/vídeo.
  registerCallHandlers(io, socket);
  registerVoiceHandlers(io, socket);

  socket.on('join-global-chat', (roomId) => {
    if (typeof roomId === 'string' && roomId) socket.join(`room:${roomId}`);
  });

  socket.on('leave-global-chat', (roomId) => {
    if (typeof roomId === 'string' && roomId) socket.leave(`room:${roomId}`);
  });
  
  socket.on('join-conversation', (conversationId) => {
    socket.join(conversationId);
    console.log(`User ${socket.userId} joined conversation ${conversationId}`);
    console.log(`Rooms for user ${socket.userId}:`, Array.from(socket.rooms));
  });
  
  socket.on('leave-conversation', (conversationId) => {
    socket.leave(conversationId);
    console.log(`User ${socket.userId} left conversation ${conversationId}`);
  });

  // Eventos de digitação
  socket.on('typing-start', (conversationId) => {
    socket.to(conversationId).emit('user-typing', {
      userId: socket.userId,
      conversationId,
      isTyping: true
    });
  });

  socket.on('typing-stop', (conversationId) => {
    socket.to(conversationId).emit('user-typing', {
      userId: socket.userId,
      conversationId,
      isTyping: false
    });
  });
  
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.userId);
  });
});

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/conversations', require('./routes/conversations'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/global-chat', require('./routes/globalChat'));
app.use('/api/stickers', require('./routes/stickers'));
app.use('/api/admin', require('./routes/admin'));

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Something went wrong!' });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = { app, io };
