import pg from 'pg';
import { rrulestr } from 'rrule';

const pool=new pg.Pool({connectionString:process.env.DATABASE_URL??'postgres://witchtown:witchtown@localhost:5432/witchtown',max:2});

type RecurringEvent={id:string;title:string;location:string|null;starts_at:Date;recurrence_rule:string;reminder_minutes:number;created_by:string;participants:string[]};

async function createReminders():Promise<void>{
  await pool.query(`INSERT INTO notifications(user_id,event_id,title,body,due_at)
    SELECT target.user_id,e.id,e.title,COALESCE(e.location,''),e.starts_at-(e.reminder_minutes||' minutes')::interval
    FROM calendar_events e CROSS JOIN LATERAL(
      SELECT e.created_by user_id UNION SELECT cp.user_id FROM calendar_participants cp WHERE cp.event_id=e.id
    ) target
    WHERE e.reminder_minutes IS NOT NULL AND e.recurrence_rule IS NULL
      AND e.starts_at-(e.reminder_minutes||' minutes')::interval BETWEEN now()-interval '1 minute' AND now()+interval '1 minute'
    ON CONFLICT(user_id,event_id,due_at) DO NOTHING`);

  const recurring=await pool.query<RecurringEvent>(`SELECT e.id,e.title,e.location,e.starts_at,e.recurrence_rule,e.reminder_minutes,e.created_by,
    COALESCE(array_agg(cp.user_id) FILTER(WHERE cp.user_id IS NOT NULL),'{}') participants
    FROM calendar_events e LEFT JOIN calendar_participants cp ON cp.event_id=e.id
    WHERE e.recurrence_rule IS NOT NULL AND e.reminder_minutes IS NOT NULL GROUP BY e.id`);
  const now=Date.now();
  for(const event of recurring.rows){
    const offset=event.reminder_minutes*60_000;const occurrences=rrulestr(event.recurrence_rule,{dtstart:new Date(event.starts_at)}).between(new Date(now+offset-60_000),new Date(now+offset+60_000),true);
    const users=new Set([event.created_by,...event.participants]);
    for(const occurrence of occurrences)for(const userId of users)await pool.query(`INSERT INTO notifications(user_id,event_id,title,body,due_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,event_id,due_at) DO NOTHING`,[userId,event.id,event.title,event.location??'',new Date(occurrence.getTime()-offset)]);
  }
  await pool.query('DELETE FROM sessions WHERE expires_at<now()');
}

await createReminders();
const timer=setInterval(()=>void createReminders().catch((error:unknown)=>console.error('Reminder worker failed',error)),60_000);
const stop=async()=>{clearInterval(timer);await pool.end();process.exit(0);};
process.on('SIGTERM',stop);process.on('SIGINT',stop);
