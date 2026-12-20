'use strict';
const fs=require('node:fs'),a=require('node:assert/strict');
const [input,out]=process.argv.slice(2);
let s=fs.readFileSync(input,'utf8').replace(/\r\n/g,'\n');
function one(from,to){a.equal(s.split(from).length,2,'No unique entry test anchor: '+from.slice(0,120));s=s.replace(from,()=>to);}
one("     await Task.Delay(350);","     for(int n=0;n<100;n++){if(await c.ExecuteScriptAsync(\"Boolean(document.querySelector('#feature h1'))\")==\"true\")break;await Task.Delay(100);}");
one("&&typeof showSettings==='function'","&&(!window.velaUpdates||!!window.dekoyNativePlayback)");
one('     const string settings="$(\'[data-action=settings]\').click();";','     const string settings="$(\'[data-dekoy-settings]\').click();";');
const start=s.indexOf('       await Check(c,"browser Settings, no native controls"');
const end=s.indexOf('     }else{',start);
a(start>0&&end>start,'Web-only probe boundary changed');
s=s.slice(0,start)+[
 '       await c.ExecuteScriptAsync(profile);',
 '       await Task.Delay(80);',
 '       await Check(c,"browser profile has no privileged updater","return modal.open&&!$(\'[data-dekoy-settings]\')&&!window.velaUpdates&&!window.dekoyNativePlayback");',
 '       await c.ExecuteScriptAsync("modal.close();go(3)");',
 '       await Task.Delay(200);',
 '       await Check(c,"browser saved list renders","return location.hash===\'#my-list\'&&!!$(\'main .card[data-id=\\\\\\"0\\\\\\"]\')");'
].join('\n')+'\n'+s.slice(end);
one("&&location.href==='https://dekoy.invalid/index.html'","&&location.origin==='https://dekoy.invalid'");
one('       await Check(c,"legacy history and name "+step,profile+','       await c.ExecuteScriptAsync(profile);\n       await Task.Delay(100);\n       await Check(c,"legacy history and name "+step,');
one("return modal.open&&$('#installed')","return $('#dekoy-update-dialog').open&&$('#installed')");
one('   if(!CatalogNetwork.Permit(graph,','    if(!DesktopCatalogRoutes.Permit("https://api.ani.zip/mappings?anilist_id=154587","GET",xhr,origin)||DesktopCatalogRoutes.Permit("https://api.ani.zip/mappings?anilist_id=154587","GET","Document",origin))throw new Exception("Episode metadata policy");\n   if(!CatalogNetwork.Permit(graph,');
one('         if(e.Source!=home||c.Source!=home)return;','         if(!Policy.Trusted(e.Source)||e.Source!=c.Source)return;');
one('     string intents="";','     string trailerRequest=null; string intents="";');
one('         var m=e.TryGetWebMessageAsString();','         string m;try{m=e.TryGetWebMessageAsString();}catch{return;}\n         if(m.StartsWith("trailer:",StringComparison.Ordinal)){trailerRequest=m;return;}');
one('     if(step!=2)await Check',[
 '     if(step==3){',
 "       await Check(c,\"Play Trailer action\",\"const old=catalog[0].trailer; catalog[0].trailer={site:'youtube',id:'abcdefghI-2'};details(0);const b=modal.querySelector('.trailer-action');b.click();catalog[0].trailer=old;modal.close();return !b.hidden&&!document.querySelector('iframe')\");",
 '       for(int n=0;n<50&&trailerRequest==null;n++)await Task.Delay(50);',
 '       if(trailerRequest!="trailer:youtube:abcdefghI-2")throw new Exception("Unexpected trailer action");',
 '       await TrailerCheck.Run(trailerRequest,baseDir);',
 '       await InlineViewCheck.Run(c,form,view);',
 '     }',
 '     if(step!=2)await Check'
].join('\n'));
one('       await Check(c,"fixture check through Settings",settings+"const b=',
    '       await c.ExecuteScriptAsync(settings);\n       for(int n=0;n<30;n++){\n        if(await c.ExecuteScriptAsync("Boolean(document.querySelector(\\"#update-actions button\\")?.textContent===\\"Check for updates\\")")=="true")break;\n        await Task.Delay(50);\n       }\n       Console.WriteLine("Update fixture diagnostics: "+u.phase+" "+intents+" "+await c.ExecuteScriptAsync("JSON.stringify([!!document.querySelector(\\"#dekoy-update-dialog[open]\\"),document.querySelector(\\"#update-actions button\\")?.textContent,document.querySelector(\\"#update-actions button\\")?.disabled])"));\n       await Check(c,"fixture check through Settings","const b=');
fs.writeFileSync(out,s,{flag:'wx'});
