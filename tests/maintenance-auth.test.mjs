import test from 'node:test';
import assert from 'node:assert/strict';
import {authorizeJob} from '../supabase/functions/_shared/job-auth.mjs';

test('Job credentials require POST and the exact server-only hash check',async()=>{
 const token='a'.repeat(64);let calls=[];
 const rpc=async(name,args)=>{calls.push({name,args});return true;};
 for(const request of [new Request('https://example.invalid'),new Request('https://example.invalid',{method:'POST'}),new Request('https://example.invalid',{method:'POST',headers:{authorization:'Bearer visitor-jwt'}})])
  assert.equal(await authorizeJob(request,'cleanup',rpc),false);
 assert.equal(calls.length,0);
 const request=new Request('https://example.invalid',{method:'POST',headers:{authorization:'Bearer '+token}});
 assert.equal(await authorizeJob(request,'cleanup',rpc),true);
 assert.equal(calls[0].name,'community_job_authorized');
 assert.equal(calls[0].args.p_name,'cleanup');
 assert.match(calls[0].args.p_hash,/^[a-f0-9]{64}$/);
 assert.notEqual(calls[0].args.p_hash,token);
 assert.equal(await authorizeJob(request,'social-sync',async()=>false),false);
 assert.equal(await authorizeJob(request,'cleanup',async()=>({ok:true})),false);
});
