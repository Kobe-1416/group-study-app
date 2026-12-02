import 'dotenv/config';
import http from 'node:http';
import { app } from './app.js';
import { pool } from './db.js';
import { initStorage } from './storage.js';
import { initSocket } from './socket.js';

const port = Number(process.env.PORT || 3000);
await initStorage();

const httpServer = http.createServer(app);
initSocket(httpServer);

const server = httpServer.listen(port, () => {
  console.log(`API listening at http://localhost:${port}`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}; shutting down.`);
  server.close(async () => { await pool.end(); process.exit(0); });
}
process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
process.on('SIGINT', () => { void shutdown('SIGINT'); });