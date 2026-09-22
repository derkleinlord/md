import { hash, verify } from '@node-rs/argon2';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { jwtVerify, SignJWT } from 'jose';
import type { Permission, SessionUser } from '@witch-town/shared';
import { db, withTransaction } from './db';
import { env } from './env';

const secret = new TextEncoder().encode(env.SESSION_SECRET);
const COOKIE_NAME = 'wtmd_session';

type TokenPayload = { sub: string; username: string; sid: string };

declare module 'fastify' {
  interface FastifyRequest { sessionUser: SessionUser | null }
}

export async function createPasswordHash(password: string): Promise<string> {
  return hash(password, { memoryCost: 19_456, timeCost: 3, parallelism: 1 });
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}

export async function createSession(reply: FastifyReply, userId: string, username: string): Promise<void> {
  const sessionId = crypto.randomUUID();
  await db.query(`INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, now() + interval '12 hours')`, [sessionId, userId]);
  const token = await new SignJWT({ username, sid: sessionId } satisfies Omit<TokenPayload, 'sub'>)
    .setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuedAt().setExpirationTime('12h').sign(secret);
  reply.setCookie(COOKIE_NAME, token, {
    httpOnly: true, sameSite: 'strict', secure: env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 12,
  });
}

export async function createCollaborationToken(sessionToken: string): Promise<string> {
  const verified = await jwtVerify(sessionToken, secret);
  const userId = verified.payload.sub;
  const sessionId = verified.payload.sid;
  if (!userId || typeof sessionId !== 'string') throw new Error('Invalid session');
  return new SignJWT({ sid: sessionId, scope: 'collaboration' })
    .setProtectedHeader({ alg: 'HS256' }).setSubject(userId).setIssuedAt().setExpirationTime('5m').sign(secret);
}

export async function clearSession(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  const token = request.cookies[COOKIE_NAME];
  if (token) {
    try {
      const verified = await jwtVerify(token, secret);
      const sessionId = verified.payload.sid;
      if (typeof sessionId === 'string') await db.query('DELETE FROM sessions WHERE id = $1', [sessionId]);
    } catch { /* Expired and malformed cookies are simply cleared. */ }
  }
  reply.clearCookie(COOKIE_NAME, { path: '/' });
}

export async function resolveSession(request: FastifyRequest): Promise<SessionUser | null> {
  const token = request.cookies[COOKIE_NAME];
  if (!token) return null;
  try {
    const verified = await jwtVerify(token, secret);
    const userId = verified.payload.sub;
    const sessionId = verified.payload.sid;
    if (!userId || typeof sessionId !== 'string') return null;
    const result = await db.query<{
      id: string; username: string; display_name: string; employee_id: string | null;
      must_change_password: boolean; permissions: Permission[];
    }>(`
      SELECT u.id, u.username, u.display_name, u.employee_id, u.must_change_password,
        COALESCE(array_agg(DISTINCT rp.permission) FILTER (WHERE rp.permission IS NOT NULL), '{}') AS permissions
      FROM users u
      JOIN sessions s ON s.user_id = u.id AND s.id = $2 AND s.expires_at > now()
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN role_permissions rp ON rp.role_id = ur.role_id
      WHERE u.id = $1 AND u.active = true
      GROUP BY u.id`, [userId, sessionId]);
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, username: row.username, displayName: row.display_name, employeeId: row.employee_id, mustChangePassword: row.must_change_password, permissions: row.permissions };
  } catch { return null; }
}

export function requirePermission(permission: Permission) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (!request.sessionUser) { await reply.code(401).send({ error: 'Bitte erneut anmelden.', code: 'UNAUTHENTICATED' }); return; }
    if (!request.sessionUser.permissions.includes(permission)) {
      await reply.code(403).send({ error: 'Dafür fehlt die Berechtigung.', code: 'FORBIDDEN' });
    }
  };
}

export async function ensureBootstrapAdmin(): Promise<void> {
  const count = await db.query<{ count: string }>('SELECT count(*)::text AS count FROM users');
  if (Number(count.rows[0]?.count ?? 0) > 0) return;
  const passwordHash = await createPasswordHash(env.BOOTSTRAP_ADMIN_PASSWORD);
  await withTransaction(async (client) => {
    const role = await client.query<{ id: string }>(`INSERT INTO roles (name, color, protected) VALUES ('Administration', '#a970ff', true) RETURNING id`);
    const user = await client.query<{ id: string }>(`INSERT INTO users (username, display_name, password_hash, must_change_password) VALUES ($1, 'Systemadministration', $2, true) RETURNING id`, [env.BOOTSTRAP_ADMIN_USERNAME, passwordHash]);
    const roleId = role.rows[0]?.id;
    const userId = user.rows[0]?.id;
    if (!roleId || !userId) throw new Error('Bootstrap admin could not be created');
    const permissions: Permission[] = ['dashboard.read','duty.self','duty.manage','employees.read','employees.write','records.sensitive','documents.read','documents.create','documents.edit','documents.comment','documents.manage','calendar.read','calendar.write','admin.users','admin.roles','admin.catalogs','audit.read'];
    for (const permission of permissions) await client.query('INSERT INTO role_permissions (role_id, permission) VALUES ($1, $2)', [roleId, permission]);
    await client.query('INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2)', [userId, roleId]);
  });
}
