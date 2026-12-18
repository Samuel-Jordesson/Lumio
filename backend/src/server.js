// Servidor comum (computador ou Railway): a API mais o Socket.io para tempo real.
// Na Vercel o Socket.io não roda; lá a API é servida por api/index.js.
const { createServer } = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const app = require('./app');
const { socketCorsOptions } = require('./lib/cors');
const { registerCallHandlers } = require('./lib/callSignaling');
const { registerVoiceHandlers } = require('./lib/voiceRooms');
const realtime = require('./lib/realtime');

const server = createServer(app);
const io = new Server(server, { cors: socketCorsOptions });
realtime.setIO(io);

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

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = { app, io };
