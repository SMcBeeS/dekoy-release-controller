'use strict';
const assert=require('node:assert/strict');
const {endpoint}=require('./player-pipe.cjs');
const session='98765432-1234-4abc-abcd-0123456789ab';
async function test(){
 let seen=0;
 const pipe=endpoint({async handle(req,res){
   seen++;
   assert.equal(req.headers['x-dekoy-session'],session);
   assert.equal(req.method,'POST');
   let body=''; for await(const item of req)body+=item;
   assert.deepEqual(JSON.parse(body),{v:1,action:'sources',value:{aniId:1,episode:1}});
   res.writeHead(200);
   res.end('{"sources":[]}');
 }});
 const f={id:7,session,payload:{v:1,action:'sources',value:{aniId:1,episode:1}}};
 assert.deepEqual(await pipe(f),{id:7,status:200,data:{sources:[]}});
 assert.equal(await pipe({...f,session:'unknown'}),null);
 assert.equal(await pipe({...f,payload:{...f.payload,action:'exec'}}),null);
 assert.equal(await pipe({...f,payload:{...f.payload,value:'x'.repeat(600)}}),null);
 assert.equal(await pipe({...f,origin:'external'}),null);
 assert.equal(seen,1);
 console.log('PASS bounded private player pipe contract and rejection paths.');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
