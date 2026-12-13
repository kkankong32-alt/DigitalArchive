import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
export async function database(){
 const db=new PGlite();
 // Compatibility fixtures ONLY: actual PostgreSQL engine, no Supabase Auth/Storage service.
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create schema storage;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}');
 create function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 grant usage on schema public,auth,storage to anon,authenticated,service_role;
 grant execute on function auth.uid(),auth.jwt() to anon,authenticated,service_role;
 create table storage.buckets(id text primary key,name text,public boolean default false,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,metadata jsonb default '{}');
 alter table storage.objects enable row level security;
 grant select on storage.objects to anon,authenticated;
 `);
 return db;
}
export async function migration(db,name){return db.exec(await readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));}
export async function asRole(db,role,uid,fn,{aal='aal1',anonymous=true}={}){
 return db.transaction(async tx=>{
  await tx.exec('set local role '+role);
  await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[uid||'',JSON.stringify({sub:uid,role,aal,is_anonymous:anonymous})]);
  return fn(tx);
 });
}
