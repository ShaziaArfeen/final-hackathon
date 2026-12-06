import http from 'node:http';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { seedIfEmpty } from './seed/seedDatabase.js';
import { initSocketServer } from './sockets/socketServer.js';

dotenv.config();

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDB();
  await seedIfEmpty();

  const app = createApp();
  const httpServer = http.createServer(app);
  const corsOrigin = process.env.CLIENT_URL || '*';
  initSocketServer(httpServer, corsOrigin);

  httpServer.listen(PORT, () => {
    console.log(`[Server] Sahulat API + Socket.IO listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
