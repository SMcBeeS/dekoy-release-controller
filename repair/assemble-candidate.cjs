'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {stage}=require('./stage-shell.cjs');
const [root,overlay,native,runtime,tools,out,version='0.1.7']=process.argv.slice(2);
assert(/^(?:0|[1-9][0-9]{0,3})(?:[.](?:0|[1-9][0-9]{0,3})){2}$/.test(version),'Invalid planned release version');
const here=__dirname;
function read(file){return fs.readFileSync(file,'utf8');}
function write(file,text){fs.writeFileSync(file,text);}
function change(text,needle,replacement){
 assert.equal(text.split(needle).length,2,'Changed desktop contract: '+needle.slice(0,120));
 return text.replace(needle,()=>replacement);
}
assert(!fs.existsSync(out),'Use a fresh candidate folder');
stage(root,out);
for(const item of ['art','logos'])fs.cpSync(path.join(root,item),path.join(out,item),{recursive:true,errorOnExist:true,force:false});
fs.copyFileSync(path.join(root,'OFL.txt'),path.join(out,'OFL.txt'),fs.constants.COPYFILE_EXCL);
const win=path.join(out,'desktop','windows');
fs.cpSync(path.join(overlay,'desktop'),path.join(out,'desktop'),{recursive:true,errorOnExist:true,force:false});
const html=path.join(out,'index.html'), pj=path.join(out,'player.js');
write(html,change(read(html),'<script src="player.js">','<script src="desktop-player-transport.js"></script><script src="player.js">'));
write(pj,change(change(read(pj)," const supported=location.hostname===",
 " const native=window.dekoyNativePlayback\n const supported=!!native||location.hostname==="),
 "  return fetch('/player'", "  if(native)return native.request(action,value,session,keepalive,signal)\n  return fetch('/player'"));
for(const n of ['desktop-player-transport.js'])fs.copyFileSync(path.join(here,n),path.join(out,n),fs.constants.COPYFILE_EXCL);
const side=path.join(win,'player-runtime'), bin=path.join(side,'native','DekoyPlayer','build','bin');
fs.mkdirSync(bin,{recursive:true});
for(const n of ['DekoyPlayer.exe','libmpv-2.dll','LICENSE.LGPL'])fs.copyFileSync(path.join(native,n),path.join(bin,n),fs.constants.COPYFILE_EXCL);
fs.copyFileSync(runtime,path.join(side,'node.exe'),fs.constants.COPYFILE_EXCL);
for(const n of ['player-process.cjs','media-sources.cjs'])
 fs.copyFileSync(path.join(root,n),path.join(side,n),fs.constants.COPYFILE_EXCL);
fs.copyFileSync(path.join(here,'player-pipe.cjs'),path.join(side,'player-pipe.cjs'),fs.constants.COPYFILE_EXCL);
const runtimeLicense=path.join(path.dirname(runtime),'NODE-LICENSE.txt');
assert(fs.existsSync(runtimeLicense),'Pinned Node license missing');
fs.copyFileSync(runtimeLicense,path.join(side,'NODE-LICENSE.txt'),fs.constants.COPYFILE_EXCL);
const sideFiles=['NODE-LICENSE.txt','node.exe','player-process.cjs','media-sources.cjs','player-pipe.cjs','native/DekoyPlayer/build/bin/DekoyPlayer.exe','native/DekoyPlayer/build/bin/libmpv-2.dll','native/DekoyPlayer/build/bin/LICENSE.LGPL'];
write(path.join(win,'player-files.json'),JSON.stringify(sideFiles));
const src=path.join(win,'src');
fs.copyFileSync(path.join(here,'NativePlayerPipe.cs'),path.join(src,'NativePlayerPipe.cs'),fs.constants.COPYFILE_EXCL);
fs.copyFileSync(path.join(here,'DesktopCatalogRoutes.cs'),path.join(src,'DesktopCatalogRoutes.cs'),fs.constants.COPYFILE_EXCL);
for(const file of ['TrailerPolicy.cs','TrailerSurface.cs'])
 fs.copyFileSync(path.join(here,file),path.join(src,file),fs.constants.COPYFILE_EXCL);
const trailer=path.join(out,'trailer.js');
const trailerText=read(trailer);
const body=trailerText.match(/ const player=document\.createElement\('div'\)[\s\S]*?\n}\s*(?=function stopTrailer\()/);
assert(body,'Changed trailer entry contract');
write(trailer,change(trailerText,body[0],
 " const {site,id}=catalog[i].trailer\n window.chrome.webview.postMessage('trailer:'+site+':'+id)\n}\n"));
const host=path.join(src,'Host.cs');
let h=change(read(host),'CatalogNetwork.Permit(', 'DesktopCatalogRoutes.Permit(');
h=change(h,' static Process player;',' static Process player;\n static NativePlayerPipe native;');
h=change(h,' public static void StopPlayer(){',' public static void StopPlayer(){\n   if(native!=null)native.Stop();');
h=change(h,'     bool confirm=false;',String.raw`     native=new NativePlayerPipe(Path.Combine(root,"player-runtime"),value=>{
       try{BeginInvoke(new Action(()=>{if(!closing&&!warm&&Trusted(c.Source))c.PostWebMessageAsJson(value);}));}
       catch(InvalidOperationException){}
     });
     TrailerSurface trailerWindow=null;
     bool confirm=false;`);
h=change(h,'       string msg;try{msg=e.TryGetWebMessageAsString();}catch{return;}',String.raw`#if !ISOLATED
       if(native.Receive(e.WebMessageAsJson))return;
#endif
       string msg;try{msg=e.TryGetWebMessageAsString();}catch{return;}`);
h=change(h,"typeof showSettings==='function'","!!window.dekoyNativePlayback && !!document.querySelector('header button[aria-label=Profile]')");
h=change(h,'       if(msg==null||msg.Length>64)return;',String.raw`       if(msg==null||msg.Length>64)return;
#if !ISOLATED
       if(msg.StartsWith("trailer:",StringComparison.Ordinal)){
         var parts=msg.Split(':');
         if(parts.Length!=3||TrailerPolicy.Resolve(parts[1],parts[2])==null||migration.Pending)return;
         var separate=Path.Combine(run,"TrailerWebView2");
         if(trailerWindow!=null&&!trailerWindow.IsDisposed){trailerWindow.Activate();return;}
         try{
           Directory.CreateDirectory(separate);CheckPath(separate);
           trailerWindow=new TrailerSurface(parts[1],parts[2],separate);
           trailerWindow.Show(this);
         }catch{MessageBox.Show(this,"Trailer unavailable.");}
         return;
       }
#endif`);
write(host,h);
require('./stage-inline-player.cjs')(out,win);
const web=[];
for(const n of fs.readdirSync(out)){
 const f=path.join(out,n);
 if(fs.statSync(f).isFile()&&/^[a-z0-9-]+\.(?:js|css|html)$/.test(n))web.push(n);
}
for(const dir of ['anilist','art','logos']){
 for(const n of fs.readdirSync(path.join(out,dir))){
   if(dir==='anilist'&&/^[a-z0-9-]+\.js$/.test(n) || dir!=='anilist'&&/^[a-z0-9-]+\.(?:jpg|png|svg|webp)$/.test(n))
    web.push(dir+'/'+n);
 }
}
write(path.join(win,'web-files.json'),JSON.stringify(web));
const b=path.join(win,'build.ps1');
let build=read(b);
build=change(build,'src\\Bridge.cs src\\CatalogNetwork.cs src\\Host.cs','src\\Bridge.cs src\\CatalogNetwork.cs src\\DesktopCatalogRoutes.cs src\\NativePlayerPipe.cs src\\EpisodeVideoSurface.cs src\\TrailerPolicy.cs src\\TrailerSurface.cs src\\Host.cs');
build=change(build,"$web=Get-Content web-files.json -Raw|ConvertFrom-Json",[
 "$playerFiles=Get-Content player-files.json -Raw|ConvertFrom-Json",
 "foreach($f in $playerFiles){",
 " if($f -cnotmatch '^(?:NODE-LICENSE\\.txt|node\\.exe|[a-z-]+\\.cjs|native/DekoyPlayer/build/bin/(?:DekoyPlayer\\.exe|libmpv-2\\.dll|LICENSE\\.LGPL))$'){throw 'bad native payload path'}",
 " New-Item -ItemType Directory -Force (Split-Path \"$p/player-runtime/$f\")|Out-Null",
 " Copy-Item -LiteralPath \"player-runtime/$f\" -Destination \"$p/player-runtime/$f\"",
 "}",
 "$web=Get-Content web-files.json -Raw|ConvertFrom-Json"
].join('\n'));
const original=build.split(/\r?\n/).find(s=>s.includes("throw 'bad web asset'"));
assert(original);
assert.equal(build.split(original).length,2);build=build.replaceAll(original,()=>" if($file -cnotmatch '^(?:[a-z0-9-]+\\.(?:js|css|html)|anilist/[a-z0-9-]+\\.js|(?:art|logos)/[a-z0-9-]+\\.(?:jpg|png|svg|webp))$'){throw 'bad web asset'}");
write(b,build);
const packageScript=path.join(win,'package.ps1');
const p=read(packageScript);
write(packageScript,change(p,'$web=Get-Content web-files.json -Raw|ConvertFrom-Json',[
 "$files+=@((Get-Content player-files.json -Raw|ConvertFrom-Json) | ForEach-Object {'player-runtime\\'+$_.Replace('/','\\')})",
 "$web=Get-Content web-files.json -Raw|ConvertFrom-Json"
].join('\n')));
const v=path.join(win,'release.json'), current=JSON.parse(read(v));current.version=version;write(v,JSON.stringify(current));
fs.mkdirSync(path.join(win,'.tools'));
for(const f of ['webview2-sdk.zip','bc.zip','nsis.zip','nsis-common.deb','7z.exe','7z.dll'])
 fs.copyFileSync(path.join(tools,f),path.join(win,'.tools',f),fs.constants.COPYFILE_EXCL);
console.log('Disposable package inputs staged: '+win);
