import type { FastifyInstance } from 'fastify';
import { CalendarEventSchema } from '@witch-town/shared';
import { requirePermission } from '../auth';
import { db } from '../db';
import { writeAudit } from '../audit';

export async function calendarRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: requirePermission('calendar.read') }, async (request) => {
    const result = await db.query(`SELECT ce.* FROM calendar_events ce
      WHERE ce.visibility='all' OR ce.created_by=$1 OR (ce.visibility='role' AND EXISTS(
        SELECT 1 FROM user_roles ur WHERE ur.user_id=$1 AND ur.role_id=ce.role_id)) ORDER BY ce.starts_at`, [request.sessionUser?.id]);
    return result.rows;
  });

  app.post('/', { preHandler: requirePermission('calendar.write') }, async (request, reply) => {
    const parsed = CalendarEventSchema.omit({ id: true }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Termindaten sind ungültig.', code: 'INVALID_INPUT' });
    const event = parsed.data;
    if (new Date(event.endsAt) <= new Date(event.startsAt)) return reply.code(400).send({ error: 'Das Ende muss nach dem Beginn liegen.', code: 'INVALID_RANGE' });
    const result = await db.query<{ id: string }>(`INSERT INTO calendar_events
      (title,description,location,starts_at,ends_at,visibility,role_id,recurrence_rule,reminder_minutes,created_by)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`, [event.title,event.description,event.location,event.startsAt,event.endsAt,event.visibility,event.roleId,event.recurrenceRule,event.reminderMinutes,request.sessionUser?.id]);
    const id = result.rows[0]?.id ?? null;
    await writeAudit(request, 'calendar.created', 'calendar_event', id, { title: event.title });
    return reply.code(201).send({ id });
  });

  app.put('/:id', { preHandler: requirePermission('calendar.write') }, async (request, reply) => {
    const id=(request.params as {id:string}).id;const parsed=CalendarEventSchema.omit({id:true}).safeParse(request.body);if(!parsed.success)return reply.code(400).send({error:'Termindaten sind ungültig.',code:'INVALID_INPUT'});const event=parsed.data;if(new Date(event.endsAt)<=new Date(event.startsAt))return reply.code(400).send({error:'Das Ende muss nach dem Beginn liegen.',code:'INVALID_RANGE'});
    const result=await db.query(`UPDATE calendar_events SET title=$1,description=$2,location=$3,starts_at=$4,ends_at=$5,visibility=$6,role_id=$7,recurrence_rule=$8,reminder_minutes=$9,updated_at=now() WHERE id=$10 AND (created_by=$11 OR $12::boolean) RETURNING id`,[event.title,event.description,event.location,event.startsAt,event.endsAt,event.visibility,event.roleId,event.recurrenceRule,event.reminderMinutes,id,request.sessionUser?.id,request.sessionUser?.permissions.includes('admin.catalogs')??false]);if(!result.rows[0])return reply.code(404).send({error:'Termin nicht gefunden.',code:'NOT_FOUND'});await writeAudit(request,'calendar.updated','calendar_event',id,{title:event.title});return reply.send({ok:true});
  });

  app.delete('/:id', { preHandler: requirePermission('calendar.write') }, async (request, reply) => {
    const id=(request.params as {id:string}).id;const result=await db.query('DELETE FROM calendar_events WHERE id=$1 AND (created_by=$2 OR $3::boolean) RETURNING id',[id,request.sessionUser?.id,request.sessionUser?.permissions.includes('admin.catalogs')??false]);if(!result.rows[0])return reply.code(404).send({error:'Termin nicht gefunden.',code:'NOT_FOUND'});await writeAudit(request,'calendar.deleted','calendar_event',id);return reply.send({ok:true});
  });
}
