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

await db.exec(`INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
(gen_random_uuid(),'coach@portfolio-demo.example',now()),
(gen_random_uuid(),'collaborator@portfolio-demo.example',now()),
(gen_random_uuid(),'client-a@portfolio-demo.example',now()),
(gen_random_uuid(),'client-b@portfolio-demo.example',now());`);
await db.exec(await readFile(new URL('../hosted-demo/seed.sql',import.meta.url),'utf8'));
console.log(await db.query("SELECT (SELECT count(*) FROM public.user_profile) profiles,(SELECT count(*) FROM public.client_profile) clients,(SELECT count(*) FROM public.routine_version) versions,(SELECT count(*) FROM public.training_session WHERE status='closed') closed"));
await db.exec(await readFile(new URL("../hosted-demo/verify.sql",import.meta.url),"utf8")); console.log("Hosted verification script passed locally");
await db.close();
