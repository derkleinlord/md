import type { FastifyInstance } from 'fastify';
import { AssignInputSchema } from '@witch-town/shared';
import { requirePermission } from '../auth';
import { db, withTransaction } from '../db';
import { writeAudit } from '../audit';

export async function unitRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: requirePermission('dashboard.read') }, async () => {
    const result = await db.query(`SELECT u.*, COALESCE(json_agg(json_build_object(
      'assignmentId',a.id,'employeeId',e.id,'name',e.name,'rank',r.name,'species',s.name,'position',a.position
    ) ORDER BY a.position) FILTER (WHERE a.id IS NOT NULL),'[]') AS crew
    FROM units u LEFT JOIN assignments a ON a.unit_id=u.id AND a.ended_at IS NULL
    LEFT JOIN employees e ON e.id=a.employee_id LEFT JOIN ranks r ON r.id=e.rank_id LEFT JOIN species s ON s.id=e.species_id
    WHERE u.active=true GROUP BY u.id ORDER BY u.sort_order,u.name`);
    return result.rows;
  });

  app.post('/assign', { preHandler: requirePermission('duty.manage') }, async (request, reply) => {
    const parsed = AssignInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Ungültige Zuteilung.', code: 'INVALID_INPUT' });
    try {
      const assignmentId = await withTransaction(async (client) => {
        const employee = await client.query<{ in_duty: boolean }>('SELECT in_duty FROM employees WHERE id=$1 FOR UPDATE', [parsed.data.employeeId]);
        if (!employee.rows[0]?.in_duty) throw new Error('NOT_IN_DUTY');
        const unit = await client.query<{ capacity: number }>('SELECT capacity FROM units WHERE id=$1 AND active=true FOR UPDATE', [parsed.data.unitId]);
        if (!unit.rows[0]) throw new Error('UNIT_NOT_FOUND');
        if (parsed.data.position > unit.rows[0].capacity) throw new Error('INVALID_POSITION');
        await client.query('UPDATE assignments SET ended_at=now(),ended_by=$1 WHERE employee_id=$2 AND ended_at IS NULL', [request.sessionUser?.id, parsed.data.employeeId]);
        await client.query('UPDATE assignments SET ended_at=now(),ended_by=$1 WHERE unit_id=$2 AND position=$3 AND ended_at IS NULL', [request.sessionUser?.id, parsed.data.unitId, parsed.data.position]);
        const inserted = await client.query<{ id: string }>('INSERT INTO assignments (employee_id,unit_id,position,started_by) VALUES ($1,$2,$3,$4) RETURNING id', [parsed.data.employeeId, parsed.data.unitId, parsed.data.position, request.sessionUser?.id]);
        const id = inserted.rows[0]?.id;
        if (!id) throw new Error('ASSIGNMENT_FAILED');
        await writeAudit(request, 'assignment.created', 'assignment', id, parsed.data, client);
        return id;
      });
      return reply.code(201).send({ id: assignmentId });
    } catch (error) {
      const code = error instanceof Error ? error.message : 'ASSIGNMENT_FAILED';
      return reply.code(409).send({ error: code === 'NOT_IN_DUTY' ? 'Die Person ist nicht im Dienst.' : 'Die Zuteilung konnte nicht gespeichert werden.', code });
    }
  });

  app.delete('/assignments/:id', { preHandler: requirePermission('duty.manage') }, async (request, reply) => {
    const id = (request.params as { id: string }).id;
    await db.query('UPDATE assignments SET ended_at=now(),ended_by=$1 WHERE id=$2 AND ended_at IS NULL', [request.sessionUser?.id, id]);
    await writeAudit(request, 'assignment.ended', 'assignment', id);
    return reply.send({ ok: true });
  });
}
