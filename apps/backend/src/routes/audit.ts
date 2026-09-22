import type { FastifyInstance } from 'fastify';
import { requirePermission } from '../auth';
import { db } from '../db';

export async function auditRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: requirePermission('audit.read') }, async (request) => {
    const query = request.query as { limit?: string; cursor?: string };
    const limit = Math.min(Math.max(Number(query.limit ?? 50), 1), 200);
    const result = await db.query(`SELECT a.*,u.display_name AS actor_name FROM audit_events a
      LEFT JOIN users u ON u.id=a.actor_user_id WHERE ($1::timestamptz IS NULL OR a.created_at<$1)
      ORDER BY a.created_at DESC LIMIT $2`, [query.cursor ?? null, limit]);
    return result.rows;
  });
}
