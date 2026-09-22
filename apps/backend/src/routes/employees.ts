import type { FastifyInstance } from 'fastify';
import { CreateEmployeeInputSchema, SetDutyInputSchema } from '@witch-town/shared';
import { requirePermission } from '../auth';
import { db, withTransaction } from '../db';
import { writeAudit } from '../audit';

export async function employeeRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: requirePermission('employees.read') }, async () => {
    const result = await db.query(`SELECT e.*, r.name AS rank, s.name AS species,
      COALESCE(array_agg(DISTINCT sp.name) FILTER (WHERE sp.name IS NOT NULL), '{}') AS specialties
      FROM employees e LEFT JOIN ranks r ON r.id=e.rank_id LEFT JOIN species s ON s.id=e.species_id
      LEFT JOIN employee_specialties es ON es.employee_id=e.id LEFT JOIN specialties sp ON sp.id=es.specialty_id
      GROUP BY e.id,r.name,s.name ORDER BY r.sort_order,e.service_number`);
    return result.rows;
  });

  app.post('/', { preHandler: requirePermission('employees.write') }, async (request, reply) => {
    const parsed = CreateEmployeeInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Mitarbeiterdaten sind unvollständig.', code: 'INVALID_INPUT', details: parsed.error.flatten().fieldErrors });
    const employee = parsed.data;
    const id=await withTransaction(async(client)=>{const result=await client.query<{id:string}>(`INSERT INTO employees
      (service_number,name,phone,duty_state,in_duty,hired_at,promoted_at,note,permission_flags,rank_id,species_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,(SELECT id FROM ranks WHERE name=$10 LIMIT 1),(SELECT id FROM species WHERE name=$11 LIMIT 1)) RETURNING id`,[employee.serviceNumber,employee.name,employee.phone,employee.dutyState,employee.inDuty,employee.hiredAt,employee.promotedAt,employee.note,employee.permissions,employee.rank,employee.species]);const employeeId=result.rows[0]?.id;if(!employeeId)throw new Error('EMPLOYEE_FAILED');for(const name of employee.specialties)await client.query('INSERT INTO employee_specialties(employee_id,specialty_id) SELECT $1,id FROM specialties WHERE name=$2 ON CONFLICT DO NOTHING',[employeeId,name]);for(const name of employee.qualifications)await client.query('INSERT INTO employee_qualifications(employee_id,qualification_id) SELECT $1,id FROM qualifications WHERE name=$2 ON CONFLICT DO NOTHING',[employeeId,name]);await writeAudit(request,'employee.created','employee',employeeId,{name:employee.name},client);return employeeId;});
    return reply.code(201).send({ id });
  });

  app.put('/:id', {preHandler:requirePermission('employees.write')},async(request,reply)=>{const id=(request.params as {id:string}).id;const parsed=CreateEmployeeInputSchema.safeParse(request.body);if(!parsed.success)return reply.code(400).send({error:'Mitarbeiterdaten sind unvollständig.',code:'INVALID_INPUT',details:parsed.error.flatten().fieldErrors});const employee=parsed.data;await withTransaction(async(client)=>{const result=await client.query(`UPDATE employees SET service_number=$1,name=$2,phone=$3,duty_state=$4,in_duty=$5,hired_at=$6,promoted_at=$7,note=$8,permission_flags=$9,rank_id=(SELECT id FROM ranks WHERE name=$10 LIMIT 1),species_id=(SELECT id FROM species WHERE name=$11 LIMIT 1),updated_at=now() WHERE id=$12 RETURNING id`,[employee.serviceNumber,employee.name,employee.phone,employee.dutyState,employee.inDuty,employee.hiredAt,employee.promotedAt,employee.note,employee.permissions,employee.rank,employee.species,id]);if(!result.rows[0])throw new Error('NOT_FOUND');await client.query('DELETE FROM employee_specialties WHERE employee_id=$1',[id]);await client.query('DELETE FROM employee_qualifications WHERE employee_id=$1',[id]);for(const name of employee.specialties)await client.query('INSERT INTO employee_specialties(employee_id,specialty_id) SELECT $1,id FROM specialties WHERE name=$2',[id,name]);for(const name of employee.qualifications)await client.query('INSERT INTO employee_qualifications(employee_id,qualification_id) SELECT $1,id FROM qualifications WHERE name=$2',[id,name]);await writeAudit(request,'employee.updated','employee',id,{name:employee.name},client);});return reply.send({ok:true});});

  app.patch('/duty', { preHandler: async (request, reply) => {
    if (!request.sessionUser) return reply.code(401).send({ error: 'Nicht angemeldet.', code: 'UNAUTHENTICATED' });
    const target = (request.body as { employeeId?: string }).employeeId;
    const self = target && target === request.sessionUser.employeeId;
    if (!(self && request.sessionUser.permissions.includes('duty.self')) && !request.sessionUser.permissions.includes('duty.manage')) return reply.code(403).send({ error: 'Dafür fehlt die Berechtigung.', code: 'FORBIDDEN' });
  } }, async (request, reply) => {
    const parsed = SetDutyInputSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Ungültiger Dienststatus.', code: 'INVALID_INPUT' });
    await withTransaction(async (client) => {
      await client.query('UPDATE employees SET in_duty=$1, updated_at=now() WHERE id=$2', [parsed.data.inDuty, parsed.data.employeeId]);
      if (!parsed.data.inDuty) await client.query('UPDATE assignments SET ended_at=now(), ended_by=$1 WHERE employee_id=$2 AND ended_at IS NULL', [request.sessionUser?.id, parsed.data.employeeId]);
      await writeAudit(request, parsed.data.inDuty ? 'duty.started' : 'duty.ended', 'employee', parsed.data.employeeId, {}, client);
    });
    return reply.send({ ok: true });
  });
}
