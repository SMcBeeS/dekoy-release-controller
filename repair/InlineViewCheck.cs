using System;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
internal static class InlineViewCheck {
 public static async Task Run(CoreWebView2 c, Form form, WebView2 view){
  using(var surface=new EpisodeVideoSurface(view)){
   form.Controls.Add(surface);
   bool sawBounds=false, sawHide=false;
   EventHandler<CoreWebView2WebMessageReceivedEventArgs> events=(o,e)=>{
    if(e.Source!=c.Source||!Policy.Trusted(e.Source))return;
    if(!surface.Receive(e.WebMessageAsJson))return;
    if(surface.Visible)sawBounds=true;
    else if(sawBounds)sawHide=true;
   };
   c.WebMessageReceived+=events;
   try {
    if(await c.ExecuteScriptAsync("Boolean(window.dekoyEpisodeView)")!="true")throw new Exception("inline view not loaded");
    await c.ExecuteScriptAsync("EpisodeSource.load=async()=>[{num:1,name:'Fixture pilot',summary:'First test episode',minutes:24},{num:2,name:'Fixture follow-up',summary:'Second test episode',minutes:25}]; catalog[0].streams={}; showEpisodes(0)");
    for(int i=0;i<50;i++){if(await c.ExecuteScriptAsync("Boolean(document.querySelector('.dekoy-watch-view .dekoy-video-slot'))")=="true")break;await Task.Delay(100);}
    const string select="(()=>{const a=document.querySelector('.dekoy-watch-view');if(!a)return false;a.querySelectorAll('li button')[1].click();return a.querySelector('.ep-copy h3').textContent==='Fixture follow-up'&&a.querySelector('.ep-copy p').textContent==='Second test episode'&&!a.querySelector('video,iframe')})()";
    if(await c.ExecuteScriptAsync(select)!="true")throw new Exception("episode picker did not update inline details");
    if(!String.IsNullOrEmpty(Environment.GetEnvironmentVariable("DEKOY_INLINE_PLAYER_FIXTURE"))){await InlinePlaybackCheck.Run(c,form,surface,Path.GetTempPath()+"dekoy-playback-"+Guid.NewGuid().ToString("N"));return;}
    await c.ExecuteScriptAsync("modal.scrollTop=0;window.dekoyEpisodeView.update(document.querySelector('.dekoy-video-slot'),true)");
    for(int i=0;i<35&&!sawBounds;i++)await Task.Delay(75);
    if(!sawBounds||surface.Bounds.Width<64||surface.FindForm()!=form)throw new Exception("no visible in-window native container");
    Console.WriteLine("PASS episode card opens integrated view with selected title and synopsis");
    Console.WriteLine("PASS WebView viewport bounds map to a child of the same app window");
    await c.ExecuteScriptAsync("modal.close()");
    for(int i=0;i<25&&!sawHide;i++)await Task.Delay(75);
    if(!sawHide||surface.Visible)throw new Exception("player surface stayed visible on Back");
    if(!surface.Receive("{\"kind\":\"dekoy-episode-bounds\",\"left\":-1,\"right\":10000,\"top\":0,\"bottom\":10000}")||surface.Visible)
       throw new Exception("invalid bounds were accepted");
    Console.WriteLine("PASS close hides the native surface; invalid geometry stays hidden");
   }finally{c.WebMessageReceived-=events;}
  }
 }
}
