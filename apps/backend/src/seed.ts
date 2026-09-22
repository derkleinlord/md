import { db } from './db';

const ranks = [
  ['Chief of Medical Department',1],['Assistant Chief of MD',2],['Deputy Chief / Supervisor',3],
  ['Leitender Chirurg',4],['Arzt',5],['Assistenzarzt',6],['Notfallsanitäter',7],['Sanitäter',8],['Azubi',9],
] as const;
for (const [name, order] of ranks) await db.query('INSERT INTO ranks(name,sort_order) VALUES($1,$2) ON CONFLICT(name) DO NOTHING',[name,order]);
for (const name of ['Mensch','Hexer','Vampir','Dämon','Werwolf','Magier','Kitsune','Phönix']) await db.query('INSERT INTO species(name) VALUES($1) ON CONFLICT(name) DO NOTHING',[name]);
for (const name of ['Allgemeinmedizin','Unfallchirurgie','Psychologie','Runenmagie','Blutmagie','Neurochirurgie']) await db.query('INSERT INTO specialties(name) VALUES($1) ON CONFLICT(name) DO NOTHING',[name]);
for (const [name, zone, color, order] of [
  ['Außendienst City','city','#58a7ff',1],['Außendienst Sandy','sandy','#a970ff',2],['Innendienst City','city','#58a7ff',3],
  ['Innendienst Sandy','sandy','#a970ff',4],['Psychologie','psychology','#d764d3',5],['Anderweitig beschäftigt','other','#ffb454',6],
] as const) await db.query('INSERT INTO duty_areas(name,zone,color,sort_order) VALUES($1,$2,$3,$4) ON CONFLICT(name) DO NOTHING',[name,zone,color,order]);

const units = [
  ['EMS 1 City','field','city','Außendienst City',3,1],['EMS 2 City','field','city','Außendienst City',3,2],['Delta 1 City','field','city','Außendienst City',3,3],
  ['EMS 4 Sandy','field','sandy','Außendienst Sandy',3,4],['Team 1 City','inside','city','Innendienst City',3,5],
  ['Team 1 Sandy','inside','sandy','Innendienst Sandy',3,6],['Psychologie City','psychology','psychology','Psychologie',2,7],
] as const;
for (const [name,type,zone,area,capacity,order] of units) await db.query(`INSERT INTO units(name,type,zone,area_id,capacity,sort_order,status,vehicle_status,radio_channel)
  VALUES($1,$2,$3,(SELECT id FROM duty_areas WHERE name=$4),$5,$6,'ready',CASE WHEN $2='field' THEN 'green' ELSE NULL END,CASE WHEN $2='field' THEN '9.00' ELSE NULL END)
  ON CONFLICT(name) DO NOTHING`,[name,type,zone,area,capacity,order]);

const employees = [
  ['01','Hans Eloris','Chief of Medical Department','Magier','4455'],['04','Mystik Luong Silvermoon','Arzt','Werwolf','902-959-6651'],
  ['07','Pascal Desantis','Assistenzarzt','Werwolf','907-961-1093'],['10','John Sinclair','Notfallsanitäter','Vampir','520-379-3808'],
  ['12','Skylar Elaris','Notfallsanitäter','Kitsune','2411'],['14','Serenity Light','Assistenzarzt','Magier','3104'],
  ['18','Jax Dellano','Notfallsanitäter','Magier','205-574-9659'],['20','Alaric Throne','Assistenzarzt','Werwolf','2411'],
  ['33','Aurora Moonlight','Arzt','Vampir','480-250-0420'],['69','Lilith de Sangre','Sanitäter','Vampir','205-662-6258'],
] as const;
for (const [serviceNumber,name,rank,species,phone] of employees) await db.query(`INSERT INTO employees(service_number,name,phone,rank_id,species_id,duty_state,in_duty,hired_at,permission_flags)
  VALUES($1,$2,$5,(SELECT id FROM ranks WHERE name=$3),(SELECT id FROM species WHERE name=$4),'active',true,'2026-06-01',ARRAY['city','sandy','tablet']) ON CONFLICT(service_number) DO NOTHING`,[serviceNumber,name,rank,species,phone]);

const documentFolders = [
  ['00000000-0000-4000-8000-000000000010','MD Handbuch'],
  ['00000000-0000-4000-8000-000000000020','Einsatz & Triage'],
  ['00000000-0000-4000-8000-000000000030','Psychologie'],
  ['00000000-0000-4000-8000-000000000040','Aktenvorlagen'],
] as const;
for(const [id,name] of documentFolders)await db.query('INSERT INTO document_folders(id,name) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name',[id,name]);

const documents = [
  ['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','Dienstvorschriften'],
  ['00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010','Dienstkleidung'],
  ['00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000010','Ränge und Aufgaben'],
  ['00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000010','Medikamentenkunde'],
  ['00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000020','Einsatzfahrzeug-Übersicht'],
  ['00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000020','Triageleitfaden'],
  ['00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000020','Funkstatus und Codes'],
  ['00000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000030','Wann Psychologie rufen?'],
  ['00000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-000000000030','Psychologisches Gespräch'],
  ['00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000030','Psychologisches Gutachten'],
  ['00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000030','Waffenschein-Fragebogen'],
  ['00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000040','Blanko Patientenakte'],
] as const;
for(const [id,folderId,title] of documents)await db.query(`INSERT INTO documents(id,folder_id,title) VALUES($1,$2,$3)
  ON CONFLICT(id) DO UPDATE SET folder_id=EXCLUDED.folder_id,title=EXCLUDED.title`,[id,folderId,title]);

await db.end();
