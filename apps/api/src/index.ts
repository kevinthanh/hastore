import 'dotenv/config';
import { buildServer } from './server.js';

void start();

async function start(): Promise<void> {
  const server = await buildServer();
  const config = server.config;

  try {
    await server.listen({ host: config.host, port: config.port });
  } catch (error) {
    server.log.error(error);
    process.exit(1);
  }
}
