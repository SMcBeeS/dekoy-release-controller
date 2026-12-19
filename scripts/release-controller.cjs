'use strict';
const assert=require('node:assert/strict'), c=require('node:crypto'), fs=require('node:fs'), p=require('node:path'), os=require('node:os'), cp=require('node:child_process');
const repo='hu-14hub/Dekoy', b='https://github.com/'+repo+'/releases/', api='https://api.github.com/repos/'+repo;
const pin={kty:'OKP',crv:'Ed25519',x:'2uYa5gmT0hCKAXDlag3YXBojvetbxHY7euaOT0-VbS8'};
const pub=c.createPublicKey({key:pin,format:'jwk'});
const sha=/^[a-f0-9]{40}$/, ver=/^(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})\.(0|[1-9][0-9]{0,3})$/, hex=/^[a-f0-9]{64}$/;
const overlaySha='b00c99aad277018090085b23c1792cd96906d29fab1a10243f39a8efca92f507';
const maxExe=24*1024*1024;
const hash=buf=>c.createHash('sha256').update(buf).digest('hex');
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const exeName=v=>'Dekoy-'+v+'-x64-Setup.exe';
const addr=v=>b+'download/v'+v+'/'+exeName(v);
const env=process.env;
function next(v){assert(ver.test(v),'Invalid public release version');const parts=v.split('.').map(Number);assert(parts[2]<9999,'Choose a fresh major/minor version before next release');parts[2]++;return parts.join('.');}
function evaluate(latest,previous,head,relation){
  assert(typeof latest==='string' && latest.startsWith('v') && ver.test(latest.slice(1)) && sha.test(previous) && sha.test(head),'Invalid public source or release identity');
  if(previous===head)return {changed:false,latest,previous,head,version:''};
  assert(relation==='ahead','Public main is not ahead of the published source. Release stopped.');
  return {changed:true,latest,previous,head,version:next(latest.slice(1))};
}
function requestFactory(token=''){
  return async function request(method,url,body,ok=[200],kind='json'){
    const u=new URL(url);
    assert(u.protocol==='https:' && !u.username&&!u.password&&!u.port&&['api.github.com','uploads.github.com'].includes(u.hostname),'Unexpected GitHub endpoint');
    const h={'Accept':'application/vnd.github+json','User-Agent':'Dekoy-release-controller','X-GitHub-Api-Version':'2022-11-28'};
    if(token)h.Authorization='Bearer '+token;
    if(body!==undefined)h['Content-Type']=kind==='json'?'application/json':kind;
    const r=await fetch(u,{method,headers:h,body:body===undefined?undefined:kind==='json'?JSON.stringify(body):body,redirect:'error',signal:AbortSignal.timeout(40000)});
    assert(ok.includes(r.status),'GitHub '+method+' '+u.pathname+' returned HTTP '+r.status);
    if(r.status===204||r.status===404)return null;
    return await r.json();
  };
}
async function livePlan(request=requestFactory()){
  const get=path=>request('GET',api+path);
  const [latest,main]=await Promise.all([get('/releases/latest'),get('/git/ref/heads/main')]);
  const tag=latest?.tag_name;
  assert(tag?.startsWith('v')&&ver.test(tag.slice(1))&&!latest.draft&&!latest.prerelease,'No approved stable Dekoy baseline');
  assert(latest.html_url===b+'tag/'+tag && main.ref==='refs/heads/main' && main.object?.type==='commit' && sha.test(main.object.sha),'Unexpected GitHub target');
  const ref=await get('/git/ref/tags/'+tag);
  assert(ref.ref==='refs/tags/'+tag && sha.test(ref.object?.sha),'Published tag missing or malformed');
  const found=ref.object.type==='tag'?(await get('/git/tags/'+ref.object.sha)).object:ref.object;
  assert(found?.type==='commit'&&sha.test(found.sha),'Published tag must identify a commit');
  const head=main.object.sha;
  const relation=found.sha===head?'identical':(await get('/compare/'+found.sha+'...'+head)).status;
  return evaluate(tag,found.sha,head,relation);
}
function suppliedPlan(){
  const {DEKOY_SOURCE_SHA:head,DEKOY_PREVIOUS_SHA:previous,DEKOY_LATEST_TAG:latest,DEKOY_VERSION:version}=env;
  const expected=evaluate(latest,previous,head,'ahead');
  assert(expected.changed&&version===expected.version,'Invalid or unchanged planned version');
  return expected;
}
async function recheck(plan){assert.deepEqual(await livePlan(),plan,'Public main or Latest changed. Restart with a fresh plan; nothing will publish.');}
function ordinary(file,max){
  const s=fs.lstatSync(file);assert(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=max,'Unexpected artifact file: '+p.basename(file));
  return fs.readFileSync(file);
}
function inspect(dir,plan,signed=false){
  const name=exeName(plan.version), files=[name,name+'.sha256','public-request.json','candidate.json'];
  if(signed)files.push('release.jws');
  assert.deepEqual(fs.readdirSync(dir).sort(),files.sort(),'Unexpected artifact inventory');
  const exe=ordinary(p.join(dir,name),maxExe);
  assert(exe.length>102400&&exe[0]===77&&exe[1]===90,'Invalid Windows installer');
  const d=hash(exe), expected={id:'com.smcbees.vela',version:plan.version,platform:'win32',arch:'x64',url:addr(plan.version),size:exe.length,sha256:d};
  const message=b64({alg:'Ed25519',typ:'vela-windows-v1+jws'})+'.'+b64(expected);
  const sum=ordinary(p.join(dir,name+'.sha256'),256);
  assert.equal(sum.toString('ascii').trim(),d+'  '+name);
  const req=JSON.parse(ordinary(p.join(dir,'public-request.json'),8192));
  assert.deepEqual(req,{fields:expected,message,pin},'Signing input differs from independently verified installer');
  const stamp=JSON.parse(ordinary(p.join(dir,'candidate.json'),4096));
  assert.deepEqual(stamp,{head:plan.head,previous:plan.previous,latest:plan.latest,version:plan.version,overlaySha,tests:'passed'},'Build provenance mismatch');
  const rec=signed?ordinary(p.join(dir,'release.jws'),8192):null;
  if(rec)validateSignature(rec,message);
  return {exe,sum,name,message,rec,digest:d};
}
function validateSignature(record,message,key=pub){
  const sig=Buffer.from(record.toString('ascii').split('.')[2]||'','base64url');
  assert(sig.length===64 && record.equals(Buffer.from(message+'.'+sig.toString('base64url'),'ascii')) && c.verify(null,Buffer.from(message,'ascii'),key,sig),'Invalid or mismatched release signature');
}
function assertNoWriteCredentials(){
  for(const n of ['AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY','AWS_WEB_IDENTITY_TOKEN_FILE','AWS_SESSION_TOKEN','GH_TOKEN','GITHUB_TOKEN'])
    assert(!env[n],'Credential leaked into the build environment: '+n);
}
function command(exe,args,at,capture=false){
  const r=cp.spawnSync(exe,args,{cwd:at,stdio:capture?'pipe':'inherit',encoding:'utf8',windowsHide:true,env,timeout:400000});
  if(r.status!==0)throw Error(p.basename(exe)+' step failed: '+(r.error?.message||r.stderr?.trim()||r.status));
  return r.stdout?.trim();
}
async function build(plan){
  aLocal();
  await recheck(plan);
  const base=process.cwd(), archive=p.join(base,'build-inputs','windows-overlay.zip');
  assert.equal(hash(ordinary(archive,10*1024*1024)),overlaySha,'Private Windows overlay pin mismatch');
  const tools='C:/DekoyBuilderTools', pwsh=p.join(tools,'PowerShell','pwsh.exe');
  const ru=fs.realpathSync(env.RUNNER_TEMP), tmp=fs.mkdtempSync(p.join(ru,'dekoy-release-')), overlay=p.join(tmp,'overlay'), tree=p.join(tmp,'candidate');
  try{
    command('python',['-m','zipfile','-e',archive,overlay],base);
    command('git',['-c','http.sslBackend=openssl','-c','credential.helper=','clone','-c','core.autocrlf=false','--no-tags','--single-branch','--branch','main','--filter=blob:none','https://github.com/hu-14hub/Dekoy.git',tree],base);
    assert.equal(command('git',['rev-parse','HEAD'],tree,true),plan.head,'Build fetched a different public main commit');
    // Use the exact authored patch first; integrate nearby non-conflicting upstream
    // edits by their pinned Git base when context alone is no longer sufficient.
    // A true conflict or missing base still stops before packaging or signing.
    const patch=p.join(overlay,'public-base.patch');
    const direct=cp.spawnSync('git',['apply','--check','--index',patch],{cwd:tree,stdio:'ignore',windowsHide:true,env,timeout:60000});
    if(direct.error)throw direct.error;
    command('git',['apply',...(direct.status===0?[]:['--3way']),'--index',patch],tree);
    assert.equal(command('git',['ls-files','--unmerged'],tree,true),'','Public source and private updater have unresolved changes');
    command('git',['diff','--cached','--check'],tree);
    fs.copyFileSync(p.join(overlay,'settings.js'),p.join(tree,'settings.js'),fs.constants.COPYFILE_EXCL);
    assert(!fs.existsSync(p.join(tree,'desktop','windows')),'Public source unexpectedly overlaps the private Windows source');
    fs.cpSync(p.join(overlay,'desktop'),p.join(tree,'desktop'),{recursive:true,force:false,errorOnExist:true});
    const win=p.join(tree,'desktop','windows'),input=p.join(win,'.tools');
    fs.mkdirSync(input);
    for(const n of ['webview2-sdk.zip','bc.zip','nsis.zip','nsis-common.deb','7z.exe','7z.dll'])fs.copyFileSync(p.join(tools,'inputs',n),p.join(input,n),fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(p.join(win,'release.json'),JSON.stringify({version:plan.version})+'\n');
    env.PATH=p.dirname(pwsh)+';'+env.PATH;
    command(pwsh,['-NoProfile','-ExecutionPolicy','RemoteSigned','-File',p.join(overlay,'build-only.ps1'),'-Checkout',tree,'-LastPublished',plan.latest.slice(1)],base);
    const out=p.join(base,'candidate-artifact'), selected=p.join(win,'bootstrap-'+plan.version), n=exeName(plan.version);
    fs.mkdirSync(out);
    for(const f of [n,n+'.sha256','public-request.json'])fs.copyFileSync(p.join(selected,f),p.join(out,f),fs.constants.COPYFILE_EXCL);
    fs.writeFileSync(p.join(out,'candidate.json'),JSON.stringify({head:plan.head,previous:plan.previous,latest:plan.latest,version:plan.version,overlaySha,tests:'passed'}),{flag:'wx'});
    inspect(out,plan);
    console.log('Unsigned candidate built and tested; no production credentials present.');
  } finally {
    if(fs.realpathSync(tmp)===tmp&&p.dirname(tmp)===ru&&/^dekoy-release-[A-Za-z0-9]+$/.test(p.basename(tmp)))fs.rmSync(tmp,{recursive:true,force:true});
  }
}
function aLocal(){assert(process.platform==='win32'&&env.USERNAME?.toLowerCase()==='dekoybuilder','Dedicated Windows builder required');assertNoWriteCredentials();}
async function sign(plan){
  await recheck(plan);
  assert(!env.GH_TOKEN,'Publisher token must not be present in signer');
  const dir=p.resolve('candidate-artifact'), v=inspect(dir,plan);
  const key=env.DEKOY_KMS_KEY_ARN;
  assert(/^arn:aws:kms:eu-north-1:\d{12}:key\/[0-9a-f-]{36}$/.test(key??''),'Invalid pinned KMS key identifier');
  const kms=(...args)=>JSON.parse(command('aws',['kms',...args,'--key-id',key,'--region','eu-north-1','--output','json','--no-cli-pager'],process.cwd(),true));
  const info=kms('get-public-key');assert.equal(info.KeyId,key);
  const actual=c.createPublicKey({key:Buffer.from(info.PublicKey,'base64'),type:'spki',format:'der'}).export({format:'jwk'});
  assert.deepEqual(actual,pin,'KMS key is not trusted by Dekoy clients');
  const d=fs.mkdtempSync(p.join(os.tmpdir(),'dekoy-release-sign-')), f=p.join(d,'message');
  try{
    fs.writeFileSync(f,v.message,{encoding:'ascii',flag:'wx'});
    const sig=kms('sign','--message','fileb://'+f,'--message-type','RAW','--signing-algorithm','ED25519_SHA_512');
    assert.equal(sig.KeyId,key);
    const rec=Buffer.from(v.message+'.'+Buffer.from(sig.Signature,'base64').toString('base64url'),'ascii');
    validateSignature(rec,v.message);
    fs.writeFileSync(p.join(dir,'release.jws'),rec,{flag:'wx'});
    inspect(dir,plan,true);
  }finally{if(fs.existsSync(f))fs.unlinkSync(f);fs.rmdirSync(d);}
  console.log('Production update record signed and independently verified; no GitHub writes.');
}
async function publishDraft(plan, v, check, request){
  const tag='v'+plan.version;
  await check(plan);
  assert.equal(await request('GET',api+'/git/ref/tags/'+tag,undefined,[200,404]),null,'Release tag already exists; never replacing it');
  assert.equal(await request('GET',api+'/releases/tags/'+tag,undefined,[200,404]),null,'Release already exists');
  let finished=false;
  for(let page=1;page<=10;page++){
    const rs=await request('GET',api+'/releases?per_page=100&page='+page);
    assert(Array.isArray(rs)&&!rs.some(x=>x.tag_name===tag),'A draft or release already exists for this version; review manually');
    if(rs.length<100){finished=true;break;}
  }
  assert(finished,'Unable to rule out an existing draft');
  const draft=await request('POST',api+'/releases',{tag_name:tag,target_commitish:plan.head,name:'Dekoy '+plan.version+' (Windows x64)',body:'Binary-only Windows release. Download Setup.exe for the full app and built-in updater. GitHub’s source archives contain the public base, not the Windows updater.\n\nPublic source commit: '+plan.head,draft:true,prerelease:false,generate_release_notes:false},[201]);
  assert(Number.isSafeInteger(draft?.id)&&draft.id>0&&draft.draft&&draft.tag_name===tag&&draft.target_commitish===plan.head,'Unexpected draft identity');
  const expected=new Map([[v.name,[v.exe,'application/octet-stream']],[v.name+'.sha256',[v.sum,'text/plain']],['release.jws',[v.rec,'application/octet-stream']]]);
  for(const [name,[blob,type]] of expected){
    const got=await request('POST','https://uploads.github.com/repos/'+repo+'/releases/'+draft.id+'/assets?name='+encodeURIComponent(name),blob,[201],type);
    assert(got.name===name&&got.size===blob.length&&got.state==='uploaded'&&got.digest==='sha256:'+hash(blob),'Uploaded asset did not verify: '+name);
  }
  const assets=await request('GET',api+'/releases/'+draft.id+'/assets');
  assert(Array.isArray(assets)&&assets.length===3&&new Set(assets.map(x=>x.name)).size===3&&assets.every(x=>{
    const ent=expected.get(x.name);return ent&&x.state==='uploaded'&&x.size===ent[0].length&&x.digest==='sha256:'+hash(ent[0]);
  }),'Draft asset set mismatch');
  await check(plan);
  const ref=await request('POST',api+'/git/refs',{ref:'refs/tags/'+tag,sha:plan.head},[201]);
  assert(ref.ref==='refs/tags/'+tag&&ref.object?.sha===plan.head,'Publication tag did not point to the tested commit');
  await check(plan);
  const current=await request('GET',api+'/git/ref/tags/'+tag);
  assert(current.object?.type==='commit'&&current.object.sha===plan.head,'Publication tag moved');
  const published=await request('PATCH',api+'/releases/'+draft.id,{draft:false,prerelease:false,make_latest:'true'});
  assert(!published.draft&&published.tag_name===tag&&published.html_url===b+'tag/'+tag,'Publication response mismatch; verify publicly before retrying');
  return published.html_url;
}
async function publicBytes(url,limit){
  const r=await fetch(url,{signal:AbortSignal.timeout(20000),cache:'no-store'});
  assert(r.ok,'Public download not available: '+r.status);
  const stream=r.body.getReader(), chunks=[];let size=0;
  try{while(true){const x=await stream.read();if(x.done)break;size+=x.value.length;assert(size<=limit,'Public asset exceeded size limit');chunks.push(Buffer.from(x.value));}}finally{await stream.cancel();}
  return Buffer.concat(chunks);
}
async function publish(plan){
  for(const n of ['AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY','AWS_SESSION_TOKEN','AWS_WEB_IDENTITY_TOKEN_FILE'])assert(!env[n],'AWS credentials must not be present in publisher');
  assert(env.DEKOY_PUBLISH_APPROVED==='enabled','Production publisher not enabled');
  const token=env.GH_TOKEN;
  assert(typeof token==='string'&&token.length>20,'Missing short-lived publishing token');
  const v=inspect(p.resolve('candidate-artifact'),plan,true), request=requestFactory(token);
  const access=await request('GET','https://api.github.com/installation/repositories');
  assert(access.total_count===1&&access.repositories?.[0]?.full_name===repo,'App token is not limited to Dekoy');
  const url=await publishDraft(plan,v,recheck,request);
  for(let i=0;i<4;i++){
    try{
      const latest=await livePlan();
      assert(!latest.changed&&latest.latest==='v'+plan.version&&latest.head===plan.head,'Latest did not become the expected release');
      const [r,e,s]=await Promise.all([publicBytes(b+'latest/download/release.jws',8192),publicBytes(addr(plan.version),v.exe.length),publicBytes(addr(plan.version)+'.sha256',256)]);
      assert(r.equals(v.rec)&&e.length===v.exe.length&&hash(e)===v.digest&&s.equals(v.sum),'Published assets disagree with the approved build');
      console.log('Verified public Latest, signed record and exact installer: '+url);return;
    }catch(err){if(i===3)throw Error('A release was published but post-publication verification failed. Inspect before re-running: '+err.message);await new Promise(r=>setTimeout(r,3000));}
  }
}
async function selfTest(){
 const x='1'.repeat(40), y='2'.repeat(40), plan=evaluate('v0.1.5',x,y,'ahead');
 assert(!evaluate('v0.1.5',x,x,'identical').changed);
 assert.throws(()=>evaluate('v0.1.5',x,y,'diverged'));
 assert.equal(plan.version,'0.1.6');
 const k=c.generateKeyPairSync('ed25519'), msg='non-release.test', rec=Buffer.from(msg+'.'+c.sign(null,Buffer.from(msg),k.privateKey).toString('base64url'));
 validateSignature(rec,msg,k.publicKey);
 assert.throws(()=>validateSignature(rec,msg));
 assert.throws(()=>validateSignature(rec,msg+' altered',k.publicKey));
 const v={name:exeName(plan.version),exe:Buffer.from('inert'),sum:Buffer.from('checksum fixture'),rec:Buffer.from('record fixture')};
 const events=[]; const assets=[];
 const fake=async(method,url,body)=>{
  events.push([method,url]);
  if(method==='GET'&&url.includes('/releases?')) return [];
  if(method==='GET'&&(url.endsWith('/git/ref/tags/v0.1.6')||url.includes('/releases/tags/'))&&!events.some(e=>e[0]==='POST'&&e[1].endsWith('/git/refs')))return null;
  if(method==='POST'&&url.endsWith('/releases')){assert(body.draft);return {id:7,draft:true,target_commitish:y,tag_name:'v0.1.6'};}
  if(method==='POST'&&url.includes('uploads.github.com')){const item={name:new URL(url).searchParams.get('name'),state:'uploaded',size:body.length,digest:'sha256:'+hash(body)};assets.push(item);return item;}
  if(method==='GET'&&url.endsWith('/assets'))return assets;
  if(method==='POST'&&url.endsWith('/git/refs')){assert.equal(assets.length,3);return {ref:body.ref,object:{sha:body.sha}};}
  if(method==='GET'&&url.includes('/git/ref/tags/'))return {object:{type:'commit',sha:y}};
  if(method==='PATCH'){assert.equal(assets.length,3);assert(events.some(e=>e[0]==='POST'&&e[1].endsWith('/git/refs')));return {draft:false,tag_name:'v0.1.6',html_url:b+'tag/v0.1.6'};}
  throw Error('Unexpected mock mutation');
 };
 assert.equal(await publishDraft(plan,v,async()=>{},fake),b+'tag/v0.1.6');
 let called=false;await assert.rejects(()=>publishDraft(plan,v,async()=>{throw Error('updated main');},async()=>{called=true;}));assert(!called);
 events.length=0;assets.length=0;
 await assert.rejects(()=>publishDraft(plan,v,async()=>{},async(method,url,body)=>{
  const r=await fake(method,url,body);return method==='POST'&&url.includes('uploads.github.com')?{...r,digest:'sha256:invalid'}:r;
 }));
 assert(!events.some(e=>e[0]==='PATCH'||e[1].endsWith('/git/refs')));
 console.log('PASS production controller unit tests: no-change and divergent history, signature handling, masked mock publish order, stale main and modified upload fail closed.');
}
async function main(){
 const mode=process.argv[2];
 if(mode==='--self-test'){await selfTest();return;}
 if(mode==='plan'){
  assertNoWriteCredentials();
  const x=await livePlan();
  const output=env.GITHUB_OUTPUT;
  if(output)fs.appendFileSync(output,'changed='+x.changed+'\nhead='+x.head+'\nprevious='+x.previous+'\nlatest='+x.latest+'\nversion='+x.version+'\n');
  console.log(x.changed?'A new main commit is eligible for the build.':'No new commit on main. No build, signing, or publication.');
  return;
 }
 if(mode==='build')return build(suppliedPlan());
 if(mode==='sign')return sign(suppliedPlan());
 if(mode==='publish')return publish(suppliedPlan());
 throw Error('Expected plan, build, sign, publish, or --self-test');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
