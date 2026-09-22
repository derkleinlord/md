import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { ensureBootstrapAdmin, resolveSession } from './auth';
import { db } from './db';
import { env } from './env';
import { registerRoutes } from './routes';

const app = Fastify({ logger: true, trustProxy: true });
await app.register(cookie);
await app.register(cors, { origin: env.CORS_ORIGIN.split(',').map((value) => value.trim()), credentials: true });
await app.register(rateLimit, { global: false });

app.decorateRequest('sessionUser', null);
app.addHook('onRequest', async (request, reply) => {
  request.sessionUser = await resolveSession(request);
  if (['POST','PUT','PATCH','DELETE'].includes(request.method)) {
    const origin = request.headers.origin;
    if (origin && !env.CORS_ORIGIN.split(',').includes(origin)) return reply.code(403).send({ error: 'Ungültiger Ursprung.', code: 'INVALID_ORIGIN' });
  }
});

app.get('/api/health', async () => {
  await db.query('SELECT 1');
  return { status: 'ok', service: 'api', time: new Date().toISOString() };
});

await registerRoutes(app);

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  return reply.code(500).send({ error: 'Ein interner Fehler ist aufgetreten.', code: 'INTERNAL_ERROR' });
});

await ensureBootstrapAdmin();
await app.listen({ port: env.PORT, host: env.HOST });

const stop = async () => { await app.close(); await db.end(); process.exit(0); };
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
