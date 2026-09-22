import type { FastifyInstance } from 'fastify';
import { LoginInputSchema } from '@witch-town/shared';
import { clearSession, createCollaborationToken, createPasswordHash, createSession, verifyPassword } from '../auth';
import { db } from '../db';
import { writeAudit } from '../audit';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/login', { config: { rateLimit: { max: 5, timeWindow: '10 minutes' } } }, async (request, reply) => {
    const parsed = LoginInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Ungültige Zugangsdaten.', code: 'INVALID_INPUT' });
    const result = await db.query<{ id: string; username: string; password_hash: string; active: boolean }>('SELECT id, username, password_hash, active FROM users WHERE lower(username) = lower($1)', [parsed.data.username]);
    const user = result.rows[0];
    if (!user || !user.active || !(await verifyPassword(user.password_hash, parsed.data.password))) {
      await writeAudit(request, 'auth.login_failed', 'user', user?.id ?? null, { username: parsed.data.username });
      return reply.code(401).send({ error: 'Benutzername oder Passwort ist falsch.', code: 'INVALID_CREDENTIALS' });
    }
    await createSession(reply, user.id, user.username);
    await writeAudit(request, 'auth.login', 'user', user.id);
    return reply.send({ ok: true });
  });

  app.post('/logout', async (request, reply) => {
    if (request.sessionUser) await writeAudit(request, 'auth.logout', 'user', request.sessionUser.id);
    await clearSession(request, reply);
    return reply.send({ ok: true });
  });

  app.get('/me', async (request, reply) => {
    if (!request.sessionUser) return reply.code(401).send({ error: 'Nicht angemeldet.', code: 'UNAUTHENTICATED' });
    return reply.send(request.sessionUser);
  });

  app.get('/collaboration-token', async (request, reply) => {
    if (!request.sessionUser || !request.sessionUser.permissions.some((permission) => permission === 'documents.read' || permission === 'documents.edit')) {
      return reply.code(403).send({ error: 'Keine Dokumentberechtigung.', code: 'FORBIDDEN' });
    }
    const token = request.cookies.wtmd_session;
    if (!token) return reply.code(401).send({ error: 'Nicht angemeldet.', code: 'UNAUTHENTICATED' });
    return reply.send({ token: await createCollaborationToken(token) });
  });

  app.post('/change-password', async (request, reply) => {
    if (!request.sessionUser) return reply.code(401).send({ error: 'Nicht angemeldet.', code: 'UNAUTHENTICATED' });
    const body = request.body as { currentPassword?: string; newPassword?: string };
    if (!body.currentPassword || !body.newPassword || body.newPassword.length < 10) return reply.code(400).send({ error: 'Das neue Passwort muss mindestens 10 Zeichen lang sein.', code: 'INVALID_PASSWORD' });
    const result = await db.query<{ password_hash: string }>('SELECT password_hash FROM users WHERE id = $1', [request.sessionUser.id]);
    const row = result.rows[0];
    if (!row || !(await verifyPassword(row.password_hash, body.currentPassword))) return reply.code(403).send({ error: 'Das aktuelle Passwort ist falsch.', code: 'WRONG_PASSWORD' });
    await db.query('UPDATE users SET password_hash = $1, must_change_password = false, updated_at = now() WHERE id = $2', [await createPasswordHash(body.newPassword), request.sessionUser.id]);
    await writeAudit(request, 'auth.password_changed', 'user', request.sessionUser.id);
    return reply.send({ ok: true });
  });
}
