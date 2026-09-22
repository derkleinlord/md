import type { FastifyRequest } from 'fastify';
import type pg from 'pg';
import { db } from './db';

export async function writeAudit(
  request: FastifyRequest,
  action: string,
  entityType: string,
  entityId: string | null,
  payload: Record<string, unknown> = {},
  client: pg.PoolClient | typeof db = db,
): Promise<void> {
  await client.query(
    `INSERT INTO audit_events (actor_user_id, action, entity_type, entity_id, ip_address, payload)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [request.sessionUser?.id ?? null, action, entityType, entityId, request.ip, JSON.stringify(payload)],
  );
}
