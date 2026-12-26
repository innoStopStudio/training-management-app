import { PGlite } from '@electric-sql/pglite';
import { readdir, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db = new PGlite();
await db.exec(`
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon,authenticated;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated;
`);
const dir = new URL('../../web/supabase/migrations/', import.meta.url);
const files=(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort();
for(const f of files){try{await db.exec(await readFile(new URL(f, dir),'utf8')); console.log('PASS migration',f)}catch(e){console.error('FAIL migration',f,e.message);process.exit(1)}}
console.log('Applied',files.length,'migrations');
const coach='00000000-0000-4000-8000-000000000001', client='00000000-0000-4000-8000-000000000002', other='00000000-0000-4000-8000-000000000003', collab='00000000-0000-4000-8000-000000000004';
await db.exec(`
INSERT INTO auth.users (id,email,email_confirmed_at) VALUES ('${coach}','coach@example.com',now()),('${client}','client@example.com',now()),('${other}','other@example.com',now()),('${collab}','collab@example.com',now());
INSERT INTO public.user_profile(auth_user_id,role,display_name) VALUES ('${coach}','coach','Demo coach'),('${client}','client','Demo client'),('${other}','client','Other client'),('${collab}','collaborator','Demo collaborator');
INSERT INTO public.client_profile(account_id,first_name,last_name,email_normalized,date_of_birth,nationality,residence_country,region,city,phone,height_cm,occupation) VALUES ('${client}','Demo','One','client@example.com','1990-01-01','Demo','Demo','Demo','Demo','000',170,'Demo'),('${other}','Demo','Two','other@example.com','1990-01-01','Demo','Demo','Demo','Demo','000',170,'Demo');
INSERT INTO public.responsibility_assignment(client_id,responsible_user_id,assigned_by_user_id) SELECT id,'${collab}','${coach}' FROM public.client_profile WHERE account_id='${client}';
`);
async function checkUser(uid, count, label){
 await db.exec('RESET ROLE;');
 await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)",[uid]);
 await db.exec('SET ROLE authenticated');
 const result=await db.query('SELECT count(*)::int AS n FROM public.client_profile');
 assert.equal(result.rows[0].n,count,label);
 console.log('PASS RLS', label, count);
}
await checkUser(coach,2,'coach sees two clients');
await checkUser(client,1,'client sees own profile only');
await checkUser(other,1,'second client sees own profile only');
await checkUser(collab,1,'collaborator sees assigned client only');
await db.exec('RESET ROLE');
await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
await db.exec('SET ROLE anon');
try { const r=await db.query('SELECT count(*)::int AS n FROM public.client_profile'); assert.equal(r.rows[0].n,0); console.log('PASS RLS anonymous sees zero'); } catch(e) { if(e.code!=='42501')throw e; console.log('PASS RLS anonymous denied'); }
// Exercise the actual database RPCs and policies under simulated identities.
async function actor(uid) {
 await db.exec('RESET ROLE');
 await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [uid]);
 await db.exec('SET ROLE authenticated');
}
async function scalar(sql, params = []) {
 const {rows} = await db.query(sql, params);
 assert.equal(rows.length, 1);
 return Object.values(rows[0])[0];
}
let workflowCount = 0;
async function pass(label, fn) {
 await fn(); workflowCount++; console.log('PASS workflow', label);
}
const denied = (sql, params, reason) =>
 assert.rejects(() => db.query(sql, params), reason);
await actor(coach);
const clientId = await scalar('SELECT id FROM public.client_profile WHERE account_id=$1', [client]);
const exerciseId = await scalar("INSERT INTO public.exercise(name,instructions) VALUES ('Demo exercise','Synthetic instructions') RETURNING id");
const days = JSON.stringify([{label:'Demo day', exercises:[{exerciseId,tempo:'2-1-2',sets:[{reps:10,rir:2},{reps:8,rir:1}]}]}]);
let template, draft, version, day, session, series, payload, receipt;
await pass('coach creates reusable template', async()=> {
 template=await scalar('SELECT public.create_training_template($1,$2::jsonb)', ['Demo routine',days]);
 assert.ok(template);
});
await pass('coach creates trainee draft', async()=>{
 draft=await scalar('SELECT public.copy_template_to_draft($1,$2)', [template,clientId]);
 assert.ok(draft);
});
let updatedAt = await scalar('SELECT updated_at::text FROM public.routine_draft WHERE id=$1',[draft]);
await pass('stale draft publication rejected', async()=>{
 await denied('SELECT public.publish_routine_draft($1,$2::timestamptz)',[draft,'2000-01-01'], /actualiz|cambi|desactual|versión/i);
});
await pass('coach publishes version', async()=>{
 version=await scalar('SELECT public.publish_routine_draft($1,$2::timestamptz)',[draft,updatedAt]);
 day=await scalar('SELECT id FROM public.version_day WHERE routine_version_id=$1',[version]);
 assert.ok(day);
});
await actor(collab);
await pass('collaborator cannot create a template',async()=> {
 await denied('SELECT public.create_training_template($1,$2::jsonb)',['Forbidden',days],/no autorizada/i);
});
await actor(other);
await pass('other trainee cannot see published routine',async()=> {
 assert.equal(await scalar('SELECT count(*)::int FROM public.routine_version WHERE id=$1',[version]),0);
});
await pass('other trainee cannot read days, exercises or sets of another routine',async()=>{
 for (const table of ['version_day','version_exercise','version_set']) {
  assert.equal(await scalar('SELECT count(*)::int FROM public.'+table),0);
 }
});
await pass('other trainee cannot start this workout',async()=> {
 await denied('SELECT public.start_training_day($1)',[day],/Día no disponible/i);
});
await actor(client);
await pass('trainee starts own workout',async()=> {
 session=await scalar('SELECT public.start_training_day($1)',[day]);
 assert.ok(session);
});
await pass('starting twice resumes same session',async()=> {
 assert.equal(await scalar('SELECT public.start_training_day($1)',[day]),session);
});
series=(await db.query('SELECT vs.id FROM public.version_set vs JOIN public.version_exercise ve ON ve.id=vs.version_exercise_id WHERE ve.version_day_id=$1 ORDER BY vs.set_number',[day])).rows;
assert.equal(series.length,2);
payload=series.map((s,i)=>({setId:s.id,performed:i===0,load:i===0?'12.50':'',unit:'kg',expectedRevision:0}));
const request='00000000-0000-4000-8000-000000000011';
const request2='00000000-0000-4000-8000-000000000012';
await pass('save results including partial completion',async()=>{
 receipt=await scalar('SELECT public.save_training_results_once($1,$2,$3::jsonb)',[session,request,JSON.stringify(payload)]);
 assert.equal(receipt.length,2);
 assert.ok(receipt.every(r=>Number(r.revision)===1));
});
await pass('retry is idempotent',async()=>{
 const again=await scalar('SELECT public.save_training_results_once($1,$2,$3::jsonb)',[session,request,JSON.stringify(payload)]);
 assert.deepEqual(again,receipt);
});
await pass('reuse request ID with changed data rejected',async()=>{
 const changed=payload.map((x,i)=>i===0?{...x,load:'13.00'}:x);
 await denied('SELECT public.save_training_results_once($1,$2,$3::jsonb)',[session,request,JSON.stringify(changed)],/Identificador reutilizado/i);
});
await pass('stale write rejected',async()=>{
 await denied('SELECT public.save_training_results_once($1,$2,$3::jsonb)',[session,request2,JSON.stringify(payload)],/Datos desactualizados/i);
});
await actor(other);
await pass('other trainee cannot read session',async()=>{
 assert.equal(await scalar('SELECT count(*)::int FROM public.training_session WHERE id=$1',[session]),0);
});
await pass('other trainee cannot write results',async()=>{
 await denied('SELECT public.save_training_results_once($1,$2,$3::jsonb)',[session,request2,JSON.stringify(payload)],/Sesión no autorizada/i);
});
await actor(coach);
await pass('another publication blocked while session open',async()=>{
 const draft2=await scalar('SELECT public.copy_template_to_draft($1,$2)',[template,clientId]);
 const ts=await scalar('SELECT updated_at::text FROM public.routine_draft WHERE id=$1',[draft2]);
 await denied('SELECT public.publish_routine_draft($1,$2::timestamptz)',[draft2,ts],/entrenamiento en uso/i);
});
await actor(client);
const fresh=payload.map(x=>({...x,expectedRevision:1}));
await pass('closure requires confirmation',async()=>{
 await denied('SELECT public.finish_training_session($1,$2::jsonb,false)',[session,JSON.stringify(fresh)],/Cierre no confirmado/i);
});
await pass('trainee closes partially completed session',async()=>{
 assert.equal(await scalar('SELECT public.finish_training_session($1,$2::jsonb,true)',[session,JSON.stringify(fresh)]),'partial');
 assert.equal(await scalar('SELECT status FROM public.training_session WHERE id=$1',[session]),'closed');
});
await pass('closed session cannot be changed',async()=>{
 await denied('SELECT public.save_training_results_once($1,$2,$3::jsonb)',[session,request2,JSON.stringify(fresh)],/Entrenamiento cerrado/i);
});
await actor(collab);
await pass('assigned collaborator can read published days, exercises and sets',async()=>{
 for (const table of ['version_day','version_exercise','version_set']) {
  assert.ok(await scalar('SELECT count(*)::int FROM public.'+table)>0);
 }
});
await pass('assigned collaborator can read completed session',async()=>{
 assert.equal(await scalar('SELECT count(*)::int FROM public.training_session WHERE id=$1',[session]),1);
});
await actor(coach);
await pass('coach reassigns trainee',async()=>{
 assert.ok(await scalar('SELECT public.reassign_client_responsible($1,$2)',[clientId,coach]));
});
await actor(collab);
await pass('former collaborator loses access to profile and history',async()=>{
 assert.equal(await scalar('SELECT count(*)::int FROM public.client_profile WHERE id=$1',[clientId]),0);
 assert.equal(await scalar('SELECT count(*)::int FROM public.training_session WHERE id=$1',[session]),0);
 for (const table of ['version_day','version_exercise','version_set']) {
  assert.equal(await scalar('SELECT count(*)::int FROM public.'+table),0);
 }
});
// Identity lifecycle: simulated auth confirmation, not email delivery or JWT validation.
const invited='00000000-0000-4000-8000-000000000005';
const unrelated='00000000-0000-4000-8000-000000000006';
await db.exec('RESET ROLE');
await db.query("INSERT INTO auth.users(id,email,email_confirmed_at) VALUES ($1,'invite@example.com',NULL),($2,'unrelated@example.com',now())",[invited,unrelated]);
const inviteId=await scalar("INSERT INTO public.client_profile(first_name,last_name,email_normalized,date_of_birth,nationality,residence_country,region,city,phone,height_cm,occupation) VALUES ('Demo','Invite','invite@example.com','1990-01-01','Demo','Demo','Demo','Demo','000',170,'Demo') RETURNING id");
await actor(coach);
await pass('invitation rejects a mismatched email',async()=>{
 await denied('SELECT public.record_client_invitation($1,$2)',[inviteId,unrelated],/no coincide/i);
});
await actor(invited);
await pass('unconfirmed email cannot activate',async()=>{
 await denied('SELECT public.activate_invited_client()',[],/Correo no confirmado/i);
});
await db.exec('RESET ROLE');
await db.query('UPDATE auth.users SET email_confirmed_at=now() WHERE id=$1',[invited]);
await actor(invited);
await pass('confirmed email alone is insufficient without a recorded invitation',async()=>{
 await denied('SELECT public.activate_invited_client()',[],/No hay una invitación vigente/i);
});
await actor(coach);
await pass('coach records invitation for exact email',async()=>{
 await db.query('SELECT public.record_client_invitation($1,$2)',[inviteId,invited]);
});
await actor(invited);
await pass('invited confirmed identity activates own profile',async()=>{
 assert.equal(await scalar('SELECT public.activate_invited_client()'),inviteId);
 assert.equal(await scalar('SELECT public.activate_invited_client()'),inviteId);
 assert.equal(await scalar('SELECT count(*)::int FROM public.client_profile'),1);
});
await actor(coach);
await pass('new publication preserves closed session historical version',async()=>{
 const draft3=await scalar('SELECT public.copy_template_to_draft($1,$2)',[template,clientId]);
 const ts=await scalar('SELECT updated_at::text FROM public.routine_draft WHERE id=$1',[draft3]);
 const nextVersion=await scalar('SELECT public.publish_routine_draft($1,$2::timestamptz)',[draft3,ts]);
 assert.notEqual(nextVersion,version);
 assert.equal(await scalar('SELECT routine_version_id FROM public.training_session WHERE id=$1',[session]),version);
});
const createClientSql="SELECT public.create_client_with_assignment('Demo','Created','new-client@example.com','1990-01-01','Demo','Demo','Demo','Demo','000',170,'Demo')";
await actor(other);
await pass('trainee cannot execute administrative client creation',async()=>{
 await denied(createClientSql,[],/Operación no autorizada/i);
});
await actor(coach);
await pass('coach creates client and assignment through invoker wrapper',async()=>{
 const created=await scalar(createClientSql);
 assert.equal(await scalar('SELECT responsible_user_id FROM public.responsibility_assignment WHERE client_id=$1',[created]),coach);
});
console.log('Workflow checks passed:',workflowCount);
await db.close();
