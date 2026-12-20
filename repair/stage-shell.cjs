'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {adaptHtml}=require('./stage-settings.cjs');
const events=/\son([a-z]+)\s*=\s*(?=["'])/gi;
const supported=new Set(['click','change','scroll','load','error']);
function noInline(text,name){
 return text.replace(events,(m,type)=>{
  assert(supported.has(type.toLowerCase()),'Unhandled inline event in '+name+': '+type);
  return ' data-dk-on'+type.toLowerCase()+'=';
 });
}
function buildHtml(html) {
 const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://s4.anilist.co https://static.tvmaze.com https://images.metahub.space https://artworks.thetvdb.com; font-src 'self' data:; connect-src https://graphql.anilist.co https://api.ani.zip https://api.tvmaze.com https://api.aniskip.com; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
 let out=noInline(adaptHtml(html),'index.html');
 assert.equal([...out.matchAll(/<head\s*>/gi)].length,1,'Changed private desktop page head');
 out=out.replace(/<head\s*>/i,'<head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+csp+'">');
 assert(out.includes('<script src="desktop-settings.js">'));
 return out.replace('<script src="desktop-settings.js">','<script src="desktop-actions.js"></script><script src="desktop-settings.js">');
}
function stage(root,out) {
 assert(!fs.existsSync(out),'Fresh staging directory required');
 const html=buildHtml(fs.readFileSync(path.join(root,'index.html'),'utf8'));
 const files=new Map([['index.html',html]]);
 for(const m of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/gi)){
  const n=m[1];
  if(n.startsWith('desktop-')) continue;
  if(!/\.(?:js|css)$/.test(n))continue;
  assert(/^(?:anilist\/)?[a-z0-9-]+\.(?:js|css)$/.test(n),'Unexpected desktop script or stylesheet '+n);
  const source=fs.readFileSync(path.join(root,n),'utf8');
  files.set(n,n.endsWith('.js')?noInline(source,n):source);
 }
 for(const n of ['desktop-actions.js','desktop-settings.js','desktop-settings.css'])
  files.set(n,fs.readFileSync(path.join(__dirname,n),'utf8'));
 fs.mkdirSync(out);
 for(const [n,source] of files){
  const f=path.join(out,n);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,source,{flag:'wx'});
 }
}
module.exports={noInline,buildHtml,stage};
if(require.main===module)stage(path.resolve(process.argv[2]),path.resolve(process.argv[3]));
