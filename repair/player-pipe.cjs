'use strict';
// Private pipe adapter for the upstream playback service. Never opens a local HTTP listener.
const {createInterface} = require('node:readline');
const protocolActions = new Set(['sources','open','play','prepare','state','stop','pause','mute',
  'fullscreen','volume','seek','timing','navigation','countdown','cancel-next']);
const sessionId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function endpoint(player) {
  return async (frame) => {
    if (!frame || !Number.isSafeInteger(frame.id) || frame.id<1 ||
        typeof frame.session!=='string' || !sessionId.test(frame.session) || !frame.payload ||
        typeof frame.payload !== 'object' || Array.isArray(frame.payload) ||
        frame.payload.v!==1 || !protocolActions.has(frame.payload.action) ||
        Object.keys(frame).some(k=>!['id','session','payload'].includes(k))) return null;
    const body = JSON.stringify(frame.payload);
    if (Buffer.byteLength(body)>512) return null;
    return new Promise((resolve,reject)=>{
      let status;
      const request = {
        method:'POST',
        headers:{host:'dekoy.internal',origin:'http://dekoy.internal',
          'content-type':'application/json','x-dekoy-session':frame.session},
        async *[Symbol.asyncIterator]() { yield body; }
      };
      const response = {
        writeHead(code){ status=code; },
        end(data){
          try{resolve({id:frame.id,status,data:JSON.parse(data)});}
          catch(err){reject(err);}
        }
      };
      Promise.resolve(player.handle(request,response)).catch(reject);
    });
  };
}
function run(player,input=process.stdin,output=process.stdout) {
  const serve = endpoint(player);
  const lines = createInterface({input,crlfDelay:Infinity});
  let closed=false, active=0;
  lines.on('line',async line=>{
    if (closed || Buffer.byteLength(line)>1024 || active>=8) return;
    let value;
    try { value=JSON.parse(line); } catch { return; }
    active++;
    try {
      const reply=await serve(value);
      if (reply && !closed) output.write(JSON.stringify(reply)+'\n');
    } catch {
      if (!closed && Number.isSafeInteger(value?.id)) output.write(JSON.stringify(
        {id:value.id,status:503,data:{message:'Playback service unavailable.'}})+'\n');
    } finally {active--;}
  });
  lines.once('close',()=>{closed=true;player.stop();});
}
module.exports={endpoint,run};
if (require.main===module) run(require('./player-process.cjs').createPlayer());
