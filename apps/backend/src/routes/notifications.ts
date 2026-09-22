import type { FastifyInstance } from 'fastify';
import { db } from '../db';

export async function notificationRoutes(app:FastifyInstance):Promise<void>{
  app.get('/',async(request,reply)=>{if(!request.sessionUser)return reply.code(401).send({error:'Nicht angemeldet.',code:'UNAUTHENTICATED'});return (await db.query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY due_at DESC LIMIT 100',[request.sessionUser.id])).rows;});
  app.patch('/:id/read',async(request,reply)=>{if(!request.sessionUser)return reply.code(401).send({error:'Nicht angemeldet.',code:'UNAUTHENTICATED'});const id=(request.params as {id:string}).id;await db.query('UPDATE notifications SET read_at=COALESCE(read_at,now()) WHERE id=$1 AND user_id=$2',[id,request.sessionUser.id]);return reply.send({ok:true});});
}
