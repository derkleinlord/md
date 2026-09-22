import type { FastifyInstance } from 'fastify';
import { PermissionSchema } from '@witch-town/shared';
import { z } from 'zod';
import { createPasswordHash, requirePermission } from '../auth';
import { db, withTransaction } from '../db';
import { writeAudit } from '../audit';

const RoleInput = z.object({ name: z.string().min(2).max(80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), permissions: z.array(PermissionSchema) });
const UserInput = z.object({ username: z.string().min(3).max(80), displayName: z.string().min(2).max(120), temporaryPassword: z.string().min(10).max(200), roleIds: z.array(z.string().uuid()).min(1), employeeId: z.string().uuid().nullable() });
const CatalogInput = z.object({ catalog: z.enum(['ranks','species','specialties','qualifications']), name: z.string().min(1).max(80), color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(), sortOrder: z.number().int().min(0).optional() });
const UnitInput=z.object({name:z.string().min(1).max(100),areaId:z.string().uuid().nullable(),type:z.enum(['field','inside','psychology','other']),zone:z.enum(['city','sandy','psychology','other']),status:z.enum(['ready','mission','pause','free','unavailable']),vehicleStatus:z.enum(['green','yellow','red']).nullable(),room:z.string().max(80).nullable(),radioChannel:z.string().max(20).nullable(),capacity:z.number().int().min(1).max(12),sortOrder:z.number().int().min(0),active:z.boolean()});

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.get('/overview', { preHandler: requirePermission('admin.catalogs') }, async () => {
    const [roles,users,ranks,species,specialties,qualifications,settings] = await Promise.all([
      db.query(`SELECT r.*,COALESCE(array_agg(rp.permission) FILTER(WHERE rp.permission IS NOT NULL),'{}') permissions FROM roles r LEFT JOIN role_permissions rp ON rp.role_id=r.id GROUP BY r.id ORDER BY r.name`),
      db.query(`SELECT u.id,u.username,u.display_name,u.active,u.must_change_password,e.name employee_name,COALESCE(array_agg(r.name) FILTER(WHERE r.name IS NOT NULL),'{}') roles FROM users u LEFT JOIN employees e ON e.id=u.employee_id LEFT JOIN user_roles ur ON ur.user_id=u.id LEFT JOIN roles r ON r.id=ur.role_id GROUP BY u.id,e.name ORDER BY u.display_name`),
      db.query('SELECT * FROM ranks ORDER BY sort_order,name'), db.query('SELECT * FROM species ORDER BY name'),
      db.query('SELECT * FROM specialties ORDER BY name'), db.query('SELECT * FROM qualifications ORDER BY name'), db.query('SELECT * FROM system_settings ORDER BY key'),
    ]);
    return { roles:roles.rows,users:users.rows,ranks:ranks.rows,species:species.rows,specialties:specialties.rows,qualifications:qualifications.rows,settings:settings.rows };
  });

  app.post('/roles', { preHandler: requirePermission('admin.roles') }, async (request, reply) => {
    const parsed=RoleInput.safeParse(request.body); if(!parsed.success) return reply.code(400).send({error:'Rollendaten sind ungültig.',code:'INVALID_INPUT'});
    const id=await withTransaction(async(client)=>{const inserted=await client.query<{id:string}>('INSERT INTO roles(name,color) VALUES($1,$2) RETURNING id',[parsed.data.name,parsed.data.color]);const roleId=inserted.rows[0]?.id;if(!roleId)throw new Error('ROLE_FAILED');for(const permission of parsed.data.permissions)await client.query('INSERT INTO role_permissions(role_id,permission) VALUES($1,$2)',[roleId,permission]);return roleId;});
    await writeAudit(request,'role.created','role',id,{name:parsed.data.name}); return reply.code(201).send({id});
  });

  app.post('/users', { preHandler: requirePermission('admin.users') }, async (request, reply) => {
    const parsed=UserInput.safeParse(request.body); if(!parsed.success)return reply.code(400).send({error:'Benutzerdaten sind ungültig.',code:'INVALID_INPUT'});
    const passwordHash=await createPasswordHash(parsed.data.temporaryPassword);
    const id=await withTransaction(async(client)=>{const inserted=await client.query<{id:string}>('INSERT INTO users(username,display_name,password_hash,employee_id,must_change_password) VALUES($1,$2,$3,$4,true) RETURNING id',[parsed.data.username,parsed.data.displayName,passwordHash,parsed.data.employeeId]);const userId=inserted.rows[0]?.id;if(!userId)throw new Error('USER_FAILED');for(const roleId of parsed.data.roleIds)await client.query('INSERT INTO user_roles(user_id,role_id) VALUES($1,$2)',[userId,roleId]);return userId;});
    await writeAudit(request,'user.created','user',id,{username:parsed.data.username}); return reply.code(201).send({id});
  });

  app.patch('/users/:id/status', { preHandler: requirePermission('admin.users') }, async (request, reply) => {
    const id=(request.params as {id:string}).id; const body=z.object({active:z.boolean()}).safeParse(request.body); if(!body.success)return reply.code(400).send({error:'Ungültiger Status.',code:'INVALID_INPUT'});
    if(!body.data.active){const protectedAdmin=await db.query<{protected:boolean}>('SELECT bool_or(r.protected) protected FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=$1',[id]);if(protectedAdmin.rows[0]?.protected){const count=await db.query<{count:string}>(`SELECT count(DISTINCT u.id)::text count FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.active=true AND r.protected=true`);if(Number(count.rows[0]?.count??0)<=1)return reply.code(409).send({error:'Der letzte Administrator kann nicht deaktiviert werden.',code:'LAST_ADMIN'});}}
    await db.query('UPDATE users SET active=$1,updated_at=now() WHERE id=$2',[body.data.active,id]);await writeAudit(request,'user.status_changed','user',id,{active:body.data.active});return reply.send({ok:true});
  });

  app.post('/catalogs', { preHandler: requirePermission('admin.catalogs') }, async (request, reply) => {
    const parsed=CatalogInput.safeParse(request.body);if(!parsed.success)return reply.code(400).send({error:'Katalogeintrag ist ungültig.',code:'INVALID_INPUT'});
    const allowed={ranks:'ranks',species:'species',specialties:'specialties',qualifications:'qualifications'} as const;const table=allowed[parsed.data.catalog];
    const result=table==='ranks'?await db.query<{id:string}>(`INSERT INTO ranks(name,color,sort_order) VALUES($1,$2,$3) RETURNING id`,[parsed.data.name,parsed.data.color??'#8f8a97',parsed.data.sortOrder??0]):table==='species'?await db.query<{id:string}>(`INSERT INTO species(name,color) VALUES($1,$2) RETURNING id`,[parsed.data.name,parsed.data.color??'#a970ff']):await db.query<{id:string}>(`INSERT INTO ${table}(name) VALUES($1) RETURNING id`,[parsed.data.name]);
    const id=result.rows[0]?.id??null;await writeAudit(request,'catalog.created',table,id,{name:parsed.data.name});return reply.code(201).send({id});
  });

  app.post('/units', {preHandler:requirePermission('admin.catalogs')},async(request,reply)=>{const parsed=UnitInput.safeParse(request.body);if(!parsed.success)return reply.code(400).send({error:'Einheitendaten sind ungültig.',code:'INVALID_INPUT'});const unit=parsed.data;const result=await db.query<{id:string}>(`INSERT INTO units(name,area_id,type,zone,status,vehicle_status,room,radio_channel,capacity,sort_order,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,[unit.name,unit.areaId,unit.type,unit.zone,unit.status,unit.vehicleStatus,unit.room,unit.radioChannel,unit.capacity,unit.sortOrder,unit.active]);const id=result.rows[0]?.id??null;await writeAudit(request,'unit.created','unit',id,{name:unit.name});return reply.code(201).send({id});});

  app.put('/units/:id', {preHandler:requirePermission('admin.catalogs')},async(request,reply)=>{const id=(request.params as {id:string}).id;const parsed=UnitInput.safeParse(request.body);if(!parsed.success)return reply.code(400).send({error:'Einheitendaten sind ungültig.',code:'INVALID_INPUT'});const unit=parsed.data;const result=await db.query(`UPDATE units SET name=$1,area_id=$2,type=$3,zone=$4,status=$5,vehicle_status=$6,room=$7,radio_channel=$8,capacity=$9,sort_order=$10,active=$11,updated_at=now() WHERE id=$12 RETURNING id`,[unit.name,unit.areaId,unit.type,unit.zone,unit.status,unit.vehicleStatus,unit.room,unit.radioChannel,unit.capacity,unit.sortOrder,unit.active,id]);if(!result.rows[0])return reply.code(404).send({error:'Einheit nicht gefunden.',code:'NOT_FOUND'});await writeAudit(request,'unit.updated','unit',id,{name:unit.name});return reply.send({ok:true});});

  app.put('/settings/:key', {preHandler:requirePermission('admin.catalogs')},async(request,reply)=>{const key=(request.params as {key:string}).key;if(!/^[a-z][a-z0-9_.-]{1,79}$/.test(key))return reply.code(400).send({error:'Ungültiger Einstellungsschlüssel.',code:'INVALID_INPUT'});const value=z.record(z.string(),z.unknown()).safeParse(request.body);if(!value.success)return reply.code(400).send({error:'Einstellung muss ein Objekt sein.',code:'INVALID_INPUT'});await db.query(`INSERT INTO system_settings(key,value,updated_by,updated_at) VALUES($1,$2,$3,now()) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_by=EXCLUDED.updated_by,updated_at=now()`,[key,value.data,request.sessionUser?.id]);await writeAudit(request,'setting.updated','system_setting',key);return reply.send({ok:true});});
}
