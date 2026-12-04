import 'dotenv/config';
import http from 'node:http';
import { app } from './app.js';
import { pool } from './db.js';
import { initSocket } from './socket.js';

const port = Number(process.env.PORT || 3000);

const httpServer = http.createServer(app);
initSocket(httpServer);

const server = httpServer.listen(port, '0.0.0.0', () => {
  console.log(`API listening on 0.0.0.0:${port}`);
});

async function shutdown(signal) {
  console.log(`Received ${signal}; shutting down.`);
  server.close(async () => { await pool.end(); process.exit(0); });
}
process.on('SIGTERM', () => { void shutdown('SIGTERM'); });
process.on('SIGINT', () => { void shutdown('SIGINT'); });