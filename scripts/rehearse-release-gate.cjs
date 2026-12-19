'use strict';
const a=require('node:assert/strict'),c=require('node:crypto'),fs=require('node:fs'),p=require('node:path');
const pin={kty:'OKP',crv:'Ed25519',x:'2uYa5gmT0hCKAXDlag3YXBojvetbxHY7euaOT0-VbS8'};
const expectedTag='v0.1.5', version='0.1.6', name='Dekoy-'+version+'-x64-Setup.exe', root='https://github.com/hu-14hub/Dekoy/releases/';
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function validate(exe, sum, record){
 a(exe.length>102400&&exe.length<=12*1024*1024&&exe[0]===0x4d&&exe[1]===0x5a,'Not the expected bounded Windows installer');
 const digest=c.createHash('sha256').update(exe).digest('hex');
 const expected={id:'com.smcbees.vela',version,platform:'win32',arch:'x64',url:root+'download/v'+version+'/'+name,size:exe.length,sha256:digest};
 a.equal(sum.trim(),digest+'  '+name);
 a.deepEqual(record.fields,expected);
 a.deepEqual(record.pin,pin);
 a.equal(record.message,b64({alg:'Ed25519',typ:'vela-windows-v1+jws'})+'.'+b64(expected));
 return expected;
}
function disposition(ok,main,released,relation){
 if(!ok)return 'tests_failed';
 if(main===released)return 'no_change';
 if(relation!=='ahead')return 'history_not_forward';
 return 'private_rehearsal_only';
}
async function get(endpoint){
 const r=await fetch('https://api.github.com/repos/hu-14hub/Dekoy/'+endpoint,{signal:AbortSignal.timeout(12000),headers:{'User-Agent':'Dekoy-private-release-rehearsal'},redirect:'error'});
 a(r.ok,'GitHub read failed: '+r.status+' '+endpoint);
 return r.json();
}
async function main(){
 const dir=p.resolve('candidate');
 a.deepEqual(fs.readdirSync(dir).sort(),[name,name+'.sha256','public-request.json'].sort());
 for(const f of fs.readdirSync(dir)){const st=fs.lstatSync(p.join(dir,f));a(st.isFile() && !st.isSymbolicLink());a(st.size<=(f===name?12*1024*1024:8192));}
 const exe=fs.readFileSync(p.join(dir,name)), sum=fs.readFileSync(p.join(dir,name+'.sha256'),'ascii');
 const request=JSON.parse(fs.readFileSync(p.join(dir,'public-request.json'),'utf8'));
 const fields=validate(exe,sum,request);
 const bad=Buffer.from(exe);bad[1]^=1;
 a.throws(()=>validate(bad,sum,request));
 a.throws(()=>validate(exe,sum,{...request,pin:{...pin,x:'wrong'}}));
 const sim=c.generateKeyPairSync('ed25519');
 const message=Buffer.from('PRIVATE DEKOY REHEARSAL ONLY; NOT A RELEASE RECORD\n'+JSON.stringify(fields));
 const sig=c.sign(null,message,sim.privateKey);
 a(c.verify(null,message,sim.publicKey,sig));
 a(!c.verify(null,Buffer.from(request.message,'ascii'),sim.publicKey,sig),'Rehearsal signature must not be a release signature');
 a(!c.verify(null,message,c.createPublicKey({key:pin,format:'jwk'}),sig),'Rehearsal signature must not match production key');
 a.equal(disposition(false,'b','a','ahead'),'tests_failed');
 a.equal(disposition(true,'a','a','ahead'),'no_change');
 a.equal(disposition(true,'b','a','diverged'),'history_not_forward');
 a.equal(disposition(true,'b','a','ahead'),'private_rehearsal_only');
 const [latest,branch,tag]=await Promise.all([get('releases/latest'),get('git/ref/heads/main'),get('git/ref/tags/'+expectedTag)]);
 a.equal(latest.tag_name,expectedTag,'This rehearsal only supports the approved live baseline');
 let released=tag.object;
 if(released.type==='tag')released=(await get('git/tags/'+released.sha)).object;
 a.equal(released.type,'commit'); a.equal(branch.object.type,'commit');
 const sha=/^[a-f0-9]{40}$/;
 a(sha.test(released.sha)&&sha.test(branch.object.sha));
 const relation=branch.object.sha===released.sha?'identical':(await get('compare/'+released.sha+'...'+branch.object.sha)).status;
 console.log('PASS: exact unsigned artifact checked, altered bytes and wrong key rejected, and disposable signature verified.');
 console.log('Live gating result: '+disposition(true,branch.object.sha,released.sha,relation));
 console.log('No production signer or publisher credentials were provided. No release was written.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
