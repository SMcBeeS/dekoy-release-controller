'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function replace(s,a,b){assert.equal(s.split(a).length,2,'Changed episode renderer contract: '+a.slice(0,110));return s.replace(a,()=>b);}
function edit(f,change){fs.writeFileSync(f,change(fs.readFileSync(f,'utf8')));}
module.exports=function stageInline(out,win){
 const src=path.join(win,'src'),here=__dirname;
 for(const f of ['desktop-episode-view.css','desktop-episode-view.js'])fs.copyFileSync(path.join(here,f),path.join(out,f),fs.constants.COPYFILE_EXCL);
 fs.copyFileSync(path.join(here,'EpisodeVideoSurface.cs'),path.join(src,'EpisodeVideoSurface.cs'),fs.constants.COPYFILE_EXCL);
 edit(path.join(out,'index.html'),s=>{
  s=replace(s,'<script src="desktop-player-transport.js">','<link rel="stylesheet" href="desktop-episode-view.css"><script src="desktop-episode-view.js"></script><script src="desktop-player-transport.js">');
  return s;
 });
 edit(path.join(out,'episodes.js'),s=>replace(s,"if(rail.getBoundingClientRect().bottom>innerHeight)rail.scrollIntoView({block:'end'})",
  "if(!window.dekoyEpisodeView&&rail.getBoundingClientRect().bottom>innerHeight)rail.scrollIntoView({block:'end'})"));
 edit(path.join(out,'player.js'),s=>{
  s=replace(s,' let renderEpisode,nowPlaying',' const embedded=window.dekoyEpisodeView\n let renderEpisode,nowPlaying,profileVideo');
  s=replace(s,'  if(!panel?.isConnected)return','  if(profileVideo)embedded?.update(profileVideo,!nowPlaying&&active(current.state))\n  if(!panel?.isConnected)return');
  // Update the profile slot only while it is the owner; it must not replace the episode slot during playback.
  s=replace(s,'  if(profileVideo)embedded?.update(profileVideo,!nowPlaying&&active(current.state))',
   '  if(profileVideo&&!nowPlaying&&!renderEpisode)embedded?.update(profileVideo,active(current.state))');
  s=replace(s,'  profile.append(panel)','  profile.append(panel)\n  if(embedded){profileVideo=embedded.slot(panel,panel.children[1]);}\n  const profileDialog=profile.closest("dialog")\n  profileDialog?.addEventListener("close",()=>{if(profileVideo){embedded?.clear(profileVideo);profileVideo=null;if(!nowPlaying&&running(current.state))stop()}},{once:true})');
  s=replace(s,'  root.querySelector(\'.ep-copy\').append(row)',String.raw`  const copy=root.querySelector('.ep-copy')
  copy.append(row)
  let video
  if(embedded){
   root.classList.add('dekoy-watch-view')
   video=embedded.slot(root,copy)
  }`);
  s=replace(s,'  root.closest(\'dialog\').addEventListener(\'close\',()=>{',String.raw`  root.closest('dialog').addEventListener('close',()=>{
   if(video){
    embedded.clear(video)
    if(nowPlaying?.aniId===aniId&&running(current.state))stop()
   }`);
  s=replace(s,'   const controlling=same&&active(s)','   const controlling=same&&active(s)\n   if(video)embedded.update(video,controlling)');
  s=replace(s,"   if(select.value==='picker')send('open',undefined,episode)","   if(video)embedded.reveal(video)\n   if(select.value==='picker')send('open',undefined,episode)");
  s=replace(s,'   target={aniId,episode,label}',String.raw`   if(video&&target&&target.episode!==episode&&nowPlaying?.aniId===aniId&&running(current.state)&&transition?.episode!==episode)stop()
   target={aniId,episode,label}`);
  return s;
 });
 // Playback replies use their own envelope and independent sequence. Never let a matching
 // numeric playback request ID overwrite the updater's state or resolve its startup promise.
 edit(path.join(src,'Bridge.cs'),s=>{
  s=replace(s,'         const s=e.data;',"         const s=e.data;\n         if(!s||typeof s!=='object'||s.kind!==undefined)return;");
  return replace(s,'         if(s.id!==seq)return;',"         if(s.id!==seq||typeof s.phase!=='string'||typeof s.installed!=='string')return;");
 });
 edit(path.join(src,'Host.cs'),s=>{
  s=replace(s,' Update updater;',' EpisodeVideoSurface surface;\n Update updater;');
  s=replace(s,'Controls.Add(view);if(migration.Pending)','Controls.Add(view);surface=new EpisodeVideoSurface(view);Controls.Add(surface);if(migration.Pending)');
  s=replace(s,'     native=new NativePlayerPipe(Path.Combine(root,"player-runtime"),value=>{','     native=new NativePlayerPipe(Path.Combine(root,"player-runtime"),surface.ParentId,value=>{');
  s=replace(s,'       if(native.Receive(e.WebMessageAsJson))return;',String.raw`       if(!migration.Pending&&surface.Receive(e.WebMessageAsJson))return;
       if(!migration.Pending&&native.Receive(e.WebMessageAsJson))return;`);
  s=replace(s,'     c.FrameNavigationStarting+=(s,e)=>e.Cancel=true;',String.raw`     c.ProcessFailed+=(s,e)=>{surface.HideVideo();try{StopPlayer();}catch{}};
     c.FrameNavigationStarting+=(s,e)=>e.Cancel=true;`);
  return s;
 });
 edit(path.join(src,'NativePlayerPipe.cs'),s=>{
  s=replace(s,'    readonly string folder;','    readonly string folder,parentId;');
  s=replace(s,'public NativePlayerPipe(string folder, Action<string> reply){this.folder=folder;this.reply=reply;}',
   'public NativePlayerPipe(string folder,string parentId, Action<string> reply){this.folder=folder;this.parentId=parentId;this.reply=reply;}');
  return replace(s,'ProcessStartInfo(runtime,"\\""+script+"\\"")','ProcessStartInfo(runtime,"\\""+script+"\\" "+parentId)');
 });
 edit(path.join(win,'player-runtime','player-pipe.cjs'),s=>replace(s,"if (require.main===module) run(require('./player-process.cjs').createPlayer());",String.raw`if(require.main===module){
 const {createPlayer}=require('./player-process.cjs');
 const parent=process.argv[2];
 if(parent===undefined){run(createPlayer());}
 else{
  if(process.argv.length!==3||!/^[1-9][0-9]{0,18}$/.test(parent))throw new Error('Invalid video surface');
  const {spawn}=require('node:child_process'), {join}=require('node:path');
  const binary=join(__dirname,'native','DekoyPlayer','build','bin','DekoyPlayer.exe');
  const launch=hasSource=>spawn(binary,[hasSource?'--bridge-source-embedded':'--bridge-embedded',parent],
   {windowsHide:true,stdio:['pipe','pipe','pipe']});
  run(createPlayer(launch));
 }
}`));
};
