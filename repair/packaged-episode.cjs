'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const [bin,clip,fixtures]=process.argv.slice(2);
const {createResolver}=require(path.join(bin,'media-sources.cjs'));
const {createPlayer}=require(path.join(bin,'player-process.cjs'));
const {endpoint}=require(path.join(bin,'player-pipe.cjs'));
const embedded=path.join(bin,'native','DekoyPlayer','build','bin','DekoyPlayer.exe');
const library=path.join(fixtures,'library');
fs.mkdirSync(path.join(library,'154587'),{recursive:true});
fs.copyFileSync(clip,path.join(library,'154587','1.mp4'),fs.constants.COPYFILE_EXCL);
const resolve=createResolver({library,config:path.join(fixtures,'no-config.json')});
const player=createPlayer((resolved)=>{
 assert.equal(resolved,true,'The fixture must use the mapped episode path');
 return spawn(embedded,['--bridge-source-test'],{windowsHide:true,stdio:['pipe','pipe','pipe']});
},resolve);
const request=endpoint(player);
let id=0;
const session=crypto.randomUUID();
const call=(action,value)=>request({id:++id,session,payload:{v:1,action,value}});
async function waitState(test){
 for(let i=0;i<60;i++){
  const reply=await call('state');
  if(reply.data.state==='error')throw new Error(reply.data.message);
  if(test(reply.data))return reply.data;
  await delay(120);
 }
 throw new Error('Mapped source did not reach expected playback state');
}
(async()=>{
 try{
  const key={aniId:154587,episode:1};
  const {data,status}=await call('sources',key);
  assert.equal(status,200);
  assert.equal(data.sources.length,1);
  assert.equal(data.sources[0].label,'Local MP4');
  assert(!JSON.stringify(data).includes(fixtures));
  assert.equal((await call('prepare',{...key,source:data.sources[0].id})).status,200);
  const paused=await waitState(s=>s.state==='paused' && s.duration>6);
  assert(paused.position<1);
  assert.equal((await call('seek',2)).status,200);
  await waitState(s=>s.state==='paused'&&s.position>=1.5);
  assert.equal((await call('pause',false)).status,200);
  await waitState(s=>s.state==='playing'&&s.position>2.1);
  await call('stop');
  await waitState(s=>s.state==='stopped');
  console.log('PASS packaged player mapped an episode and prepared, resumed, played, and stopped through private IPC (headless test mode).');
 }finally{player.stop();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
