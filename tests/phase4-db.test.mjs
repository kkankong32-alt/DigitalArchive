import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {database,migration} from './helpers/postgres.mjs';
test('Actual PostgreSQL WASM: empty schema migrations and phase 3 RLS contract',async()=>{
 const db=await database();
 try{
  await migration(db,'202612120001_community.sql');
  await migration(db,'202612120002_storage.sql');
  await db.exec("set app.community_local_test='yes'");
  await db.exec(await readFile(new URL('../supabase/tests/rls_contract.sql',import.meta.url),'utf8'));
  const version=(await db.query('select version()')).rows[0].version;
  const tables=(await db.query("select count(*)::int n from pg_tables where tablename like 'community_%' and schemaname='public'")).rows[0].n;
  assert.equal(tables,8);
  await writeFile(new URL('../../../outputs/phase4-postgres-results.json',import.meta.url),JSON.stringify({engine:version,backend:'PGlite PostgreSQL WASM',migrations:2,contract:'PASS',supabaseAuthStorage:'Compatibility schema fixtures only; NOT live integration',concurrency:'Single connection engine; real parallel transactions not verified'},null,2));
 }finally{await db.close();}
});

test('All four migrations with the rollback-only staging contract',async()=>{
 const db=await database();try{
 for(const f of ['202612120001_community.sql','202612120002_storage.sql','202612130003_operations.sql','202612130004_media_guards.sql'])await migration(db,f);
 await db.exec("set app.community_local_test='yes'");
 await db.exec(await readFile(new URL('../supabase/tests/phase4_staging_contract.sql',import.meta.url),'utf8'));
 assert.equal((await db.query('select count(*)::int n from public.community_posts')).rows[0].n,0);
 }finally{await db.close();}
});
