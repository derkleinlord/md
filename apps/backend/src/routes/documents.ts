import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requirePermission } from '../auth';
import { db } from '../db';
import { writeAudit } from '../audit';

const CreateDocumentSchema = z.object({ title: z.string().min(1).max(160), folderId: z.string().uuid().nullable() });
const CommentSchema = z.object({ body: z.string().min(1).max(4000), anchor: z.record(z.string(), z.unknown()).nullable() });
const FolderSchema = z.object({ name: z.string().min(1).max(120), parentId: z.string().uuid().nullable() });

async function canAccess(userId:string,documentId:string,levels:readonly string[]):Promise<boolean>{
  const result=await db.query(`SELECT 1 FROM documents d WHERE d.id=$1 AND d.archived_at IS NULL AND (
    NOT EXISTS(SELECT 1 FROM document_permissions p WHERE p.document_id=d.id OR p.folder_id=d.folder_id)
    OR EXISTS(SELECT 1 FROM document_permissions p JOIN user_roles ur ON ur.role_id=p.role_id
      WHERE ur.user_id=$2 AND (p.document_id=d.id OR p.folder_id=d.folder_id) AND p.access=ANY($3::text[])))`,[documentId,userId,levels]);
  return Boolean(result.rows[0]);
}

export async function documentRoutes(app: FastifyInstance): Promise<void> {
  app.post('/folders', { preHandler: requirePermission('documents.create') }, async (request, reply) => {
    const parsed=FolderSchema.safeParse(request.body);if(!parsed.success)return reply.code(400).send({error:'Ordnerdaten sind ungültig.',code:'INVALID_INPUT'});
    const result=await db.query<{id:string}>('INSERT INTO document_folders(name,parent_id,created_by) VALUES($1,$2,$3) RETURNING id',[parsed.data.name,parsed.data.parentId,request.sessionUser?.id]);const id=result.rows[0]?.id??null;await writeAudit(request,'folder.created','document_folder',id,{name:parsed.data.name});return reply.code(201).send({id});
  });
  app.get('/', { preHandler: requirePermission('documents.read') }, async (request) => {
    const folders = await db.query(`SELECT f.* FROM document_folders f WHERE f.archived_at IS NULL AND (
      NOT EXISTS(SELECT 1 FROM document_permissions p WHERE p.folder_id=f.id)
      OR EXISTS(SELECT 1 FROM document_permissions p JOIN user_roles ur ON ur.role_id=p.role_id
        WHERE p.folder_id=f.id AND ur.user_id=$1 AND p.access IN('read','comment','edit','manage')))
      ORDER BY f.parent_id NULLS FIRST,f.name`,[request.sessionUser?.id]);
    const documents = await db.query(`SELECT d.id,d.folder_id,d.title,d.updated_at,u.display_name AS updated_by_name
      FROM documents d LEFT JOIN users u ON u.id=d.updated_by WHERE d.archived_at IS NULL AND (
        NOT EXISTS(SELECT 1 FROM document_permissions p WHERE p.document_id=d.id OR p.folder_id=d.folder_id)
        OR EXISTS(SELECT 1 FROM document_permissions p JOIN user_roles ur ON ur.role_id=p.role_id
          WHERE ur.user_id=$1 AND (p.document_id=d.id OR p.folder_id=d.folder_id) AND p.access IN('read','comment','edit','manage')))
      ORDER BY d.updated_at DESC`,[request.sessionUser?.id]);
    return { folders: folders.rows, documents: documents.rows };
  });

  app.post('/', { preHandler: requirePermission('documents.create') }, async (request, reply) => {
    const parsed = CreateDocumentSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Dokumentdaten sind ungültig.', code: 'INVALID_INPUT' });
    const result = await db.query<{ id: string }>('INSERT INTO documents(folder_id,title,created_by,updated_by) VALUES($1,$2,$3,$3) RETURNING id', [parsed.data.folderId, parsed.data.title, request.sessionUser?.id]);
    const id = result.rows[0]?.id ?? null;
    await writeAudit(request, 'document.created', 'document', id, { title: parsed.data.title });
    return reply.code(201).send({ id });
  });

  app.get('/:id/comments', { preHandler: requirePermission('documents.read') }, async (request) => {
    const id = (request.params as { id: string }).id;
    if(!request.sessionUser||!(await canAccess(request.sessionUser.id,id,['read','comment','edit','manage'])))return [];
    return (await db.query(`SELECT c.*,u.display_name AS author_name FROM document_comments c JOIN users u ON u.id=c.author_id WHERE c.document_id=$1 ORDER BY c.created_at`, [id])).rows;
  });

  app.post('/:id/comments', { preHandler: requirePermission('documents.comment') }, async (request, reply) => {
    const parsed = CommentSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Der Kommentar ist ungültig.', code: 'INVALID_INPUT' });
    const documentId = (request.params as { id: string }).id;
    if(!request.sessionUser||!(await canAccess(request.sessionUser.id,documentId,['comment','edit','manage'])))return reply.code(403).send({error:'Keine Kommentarberechtigung.',code:'FORBIDDEN'});
    const result = await db.query<{ id: string }>('INSERT INTO document_comments(document_id,author_id,body,anchor) VALUES($1,$2,$3,$4) RETURNING id', [documentId,request.sessionUser?.id,parsed.data.body,parsed.data.anchor]);
    const id = result.rows[0]?.id ?? null;
    await writeAudit(request, 'document.comment_created', 'document_comment', id, { documentId });
    return reply.code(201).send({ id });
  });

  app.patch('/:id/comments/:commentId/resolve', { preHandler: requirePermission('documents.comment') }, async (request, reply) => {
    const {id:documentId,commentId}=request.params as {id:string;commentId:string};if(!request.sessionUser||!(await canAccess(request.sessionUser.id,documentId,['comment','edit','manage'])))return reply.code(403).send({error:'Keine Kommentarberechtigung.',code:'FORBIDDEN'});
    const parsed=z.object({resolved:z.boolean()}).safeParse(request.body);if(!parsed.success)return reply.code(400).send({error:'Ungültiger Kommentarstatus.',code:'INVALID_INPUT'});
    await db.query('UPDATE document_comments SET resolved_at=CASE WHEN $1 THEN now() ELSE NULL END,resolved_by=CASE WHEN $1 THEN $2 ELSE NULL END,updated_at=now() WHERE id=$3 AND document_id=$4',[parsed.data.resolved,request.sessionUser.id,commentId,documentId]);await writeAudit(request,'document.comment_resolved','document_comment',commentId,{documentId,resolved:parsed.data.resolved});return reply.send({ok:true});
  });

  app.get('/:id/versions', { preHandler: requirePermission('documents.read') }, async (request, reply) => {
    const documentId=(request.params as {id:string}).id;if(!request.sessionUser||!(await canAccess(request.sessionUser.id,documentId,['read','comment','edit','manage'])))return reply.code(403).send({error:'Keine Dokumentberechtigung.',code:'FORBIDDEN'});
    return (await db.query(`SELECT v.id,v.name,v.created_at,u.display_name created_by_name FROM document_versions v LEFT JOIN users u ON u.id=v.created_by WHERE v.document_id=$1 ORDER BY v.created_at DESC`,[documentId])).rows;
  });

  app.post('/:id/versions', { preHandler: requirePermission('documents.edit') }, async (request, reply) => {
    const documentId = (request.params as { id: string }).id;
    if(!request.sessionUser||!(await canAccess(request.sessionUser.id,documentId,['edit','manage'])))return reply.code(403).send({error:'Keine Bearbeitungsberechtigung.',code:'FORBIDDEN'});
    const body = request.body as { name?: string };
    const result = await db.query<{ id: string }>(`INSERT INTO document_versions(document_id,name,snapshot,created_by)
      SELECT $1,$2,snapshot,$3 FROM document_collab WHERE document_id=$1 RETURNING id`, [documentId,body.name?.slice(0,120) ?? null,request.sessionUser?.id]);
    if (!result.rows[0]) return reply.code(404).send({ error: 'Dokumentinhalt wurde noch nicht gespeichert.', code: 'NOT_FOUND' });
    await writeAudit(request, 'document.version_created', 'document_version', result.rows[0].id, { documentId });
    return reply.code(201).send({ id: result.rows[0].id });
  });

  app.post('/:id/versions/:versionId/restore', { preHandler: requirePermission('documents.edit') }, async (request, reply) => {
    const {id:documentId,versionId}=request.params as {id:string;versionId:string};if(!request.sessionUser||!(await canAccess(request.sessionUser.id,documentId,['edit','manage'])))return reply.code(403).send({error:'Keine Bearbeitungsberechtigung.',code:'FORBIDDEN'});
    const result=await db.query(`INSERT INTO document_collab(document_id,snapshot,updated_at) SELECT $1,snapshot,now() FROM document_versions WHERE id=$2 AND document_id=$1 ON CONFLICT(document_id) DO UPDATE SET snapshot=EXCLUDED.snapshot,updated_at=now() RETURNING document_id`,[documentId,versionId]);if(!result.rows[0])return reply.code(404).send({error:'Version nicht gefunden.',code:'NOT_FOUND'});await db.query(`INSERT INTO document_versions(document_id,name,snapshot,created_by) SELECT $1,'Wiederherstellung',snapshot,$3 FROM document_versions WHERE id=$2`,[documentId,versionId,request.sessionUser.id]);await writeAudit(request,'document.version_restored','document_version',versionId,{documentId});return reply.send({ok:true});
  });
}
