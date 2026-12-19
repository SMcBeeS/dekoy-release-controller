'use strict';
const fs=require('node:fs'),p=require('node:path'),c=require('node:crypto'),a=require('node:assert/strict'),cp=require('node:child_process');
const fixedBase='2f09f18075b3987c47e830a31d714e414bcfa428';
const tools='C:/DekoyBuilderTools';
const cwd=process.cwd();
function run(exe,args,at=cwd){
  const v=cp.spawnSync(exe,args,{cwd:at,stdio:'inherit',windowsHide:true,env:process.env,timeout:360000});
  if(v.status!==0)throw Error(exe+' step failed with '+(v.error?.message??v.status));
}
a.equal(process.env.USERNAME?.toLowerCase(),'dekoybuilder');
for(const n of ['AWS_ACCESS_KEY_ID','AWS_SECRET_ACCESS_KEY','AWS_WEB_IDENTITY_TOKEN_FILE','AWS_SESSION_TOKEN','GH_TOKEN','GITHUB_TOKEN'])a(!process.env[n],'Unexpected credential environment');
const archive=p.join(cwd,'build-inputs','windows-overlay.zip');
a.equal(c.createHash('sha256').update(fs.readFileSync(archive)).digest('hex'),'7b9be031deb3c09ca8e6980fb6c8054d8eabae123e40e66097d6f3075f086fe0');
const pwsh=p.join(tools,'PowerShell','pwsh.exe');
a(fs.existsSync(pwsh),'Portable PowerShell missing');
const tmp=fs.mkdtempSync(p.join(process.env.RUNNER_TEMP,'dekoy-ci-')), overlay=p.join(tmp,'overlay'), tree=p.join(tmp,'candidate');
run('python',['-m','zipfile','-e',archive,overlay]);
run('git',['-c','http.sslBackend=openssl','-c','credential.helper=','clone','-c','core.autocrlf=false','--no-tags','--filter=blob:none','https://github.com/hu-14hub/Dekoy.git',tree]);
run('git',['checkout','--detach',fixedBase],tree);
run('git',['apply','--check','--index',p.join(overlay,'public-base.patch')],tree);
run('git',['apply','--index',p.join(overlay,'public-base.patch')],tree);
fs.copyFileSync(p.join(overlay,'settings.js'),p.join(tree,'settings.js'),fs.constants.COPYFILE_EXCL);
const windows=p.join(tree,'desktop','windows');
fs.cpSync(p.join(overlay,'desktop'),p.join(tree,'desktop'),{recursive:true,force:false,errorOnExist:true});
const input=p.join(windows,'.tools');fs.mkdirSync(input);
for(const n of ['webview2-sdk.zip','bc.zip','nsis.zip','nsis-common.deb','7z.exe','7z.dll'])fs.copyFileSync(p.join(tools,'inputs',n),p.join(input,n),fs.constants.COPYFILE_EXCL);
fs.writeFileSync(p.join(windows,'release.json'),'{"version":"0.1.6"}\n');
process.env.PATH=p.dirname(pwsh)+';'+process.env.PATH;
run(pwsh,['-NoProfile','-Command','Get-ExecutionPolicy -List']);
run(pwsh,['-NoProfile','-ExecutionPolicy','RemoteSigned','-File',p.join(overlay,'build-only.ps1'),'-Checkout',tree,'-LastPublished','0.1.5']);
const output=p.join(cwd,'unsigned-rehearsal');fs.mkdirSync(output);
for(const name of ['Dekoy-0.1.6-x64-Setup.exe','Dekoy-0.1.6-x64-Setup.exe.sha256','public-request.json'])fs.copyFileSync(p.join(windows,'bootstrap-0.1.6',name),p.join(output,name),fs.constants.COPYFILE_EXCL);
console.log('Private rehearsal only. No signing, installer execution, or public release.');

