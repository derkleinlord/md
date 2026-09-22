import { Server } from '@hocuspocus/server';
import { jwtVerify } from 'jose';
import pg from 'pg';
import * as Y from 'yjs';

const databaseUrl=process.env.DATABASE_URL??'postgres://witchtown:witchtown@localhost:5432/witchtown';
const sessionSecret=process.env.SESSION_SECRET??'development-only-secret-change-before-production';
const port=Number(process.env.COLLABORATION_PORT??1234);
const address=process.env.COLLABORATION_HOST??'127.0.0.1';
const pool=new pg.Pool({connectionString:databaseUrl,max:8});
const secret=new TextEncoder().encode(sessionSecret);

const server=new Server({
  port,
  address,
  debounce:2000,
  maxDebounce:10000,
  async onAuthenticate({token,documentName}) {
    if(!token)throw new Error('Not authenticated');
    const verified=await jwtVerify(token,secret);
    const userId=verified.payload.sub;const sessionId=verified.payload.sid;
    if(!userId||typeof sessionId!=='string'||verified.payload.scope!=='collaboration')throw new Error('Invalid session');
    const access=await pool.query(`SELECT 1 FROM sessions s JOIN users u ON u.id=s.user_id
      JOIN user_roles ur ON ur.user_id=u.id JOIN role_permissions rp ON rp.role_id=ur.role_id
      JOIN documents d ON d.id=$3
      WHERE s.id=$1 AND s.user_id=$2 AND s.expires_at>now() AND u.active=true
      AND rp.permission='documents.edit' AND d.archived_at IS NULL
      AND (NOT EXISTS(SELECT 1 FROM document_permissions p WHERE p.document_id=d.id OR p.folder_id=d.folder_id)
        OR EXISTS(SELECT 1 FROM document_permissions p JOIN user_roles permitted ON permitted.role_id=p.role_id AND permitted.user_id=u.id
          WHERE (p.document_id=d.id OR p.folder_id=d.folder_id) AND p.access IN('edit','manage')))`,[sessionId,userId,documentName]);
    if(!access.rows[0])throw new Error('Document access denied');
    return {userId};
  },
  async onLoadDocument({document,documentName}) {
    const result=await pool.query<{snapshot:Buffer}>('SELECT snapshot FROM document_collab WHERE document_id=$1',[documentName]);
    const snapshot=result.rows[0]?.snapshot;if(snapshot)Y.applyUpdate(document,new Uint8Array(snapshot));
    return document;
  },
  async onStoreDocument({document,documentName}) {
    const snapshot=Buffer.from(Y.encodeStateAsUpdate(document));
    const text=document.getXmlFragment('default').toString().replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
    await pool.query(`INSERT INTO document_collab(document_id,snapshot,search_text,updated_at) VALUES($1,$2,$3,now())
      ON CONFLICT(document_id) DO UPDATE SET snapshot=EXCLUDED.snapshot,search_text=EXCLUDED.search_text,updated_at=now()`,[documentName,snapshot,text]);
    await pool.query('UPDATE documents SET search_text=$1,updated_at=now() WHERE id=$2',[text,documentName]);
  },
});

await server.listen();
console.info(`Collaboration server listening on ${port}`);
const stop=async()=>{await server.destroy();await pool.end();process.exit(0);};
process.on('SIGTERM',stop);process.on('SIGINT',stop);
