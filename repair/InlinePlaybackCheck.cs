using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

internal static class InlinePlaybackCheck {
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after,string cls,string title);
 [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr window);
 public static async Task Run(CoreWebView2 c,Form form,EpisodeVideoSurface surface,string baseDir){
  string runtime=Environment.GetEnvironmentVariable("DEKOY_INLINE_PLAYER_FIXTURE");
  string fixture=Environment.GetEnvironmentVariable("DEKOY_INLINE_CLIP_FIXTURE");
  if(String.IsNullOrEmpty(runtime)||String.IsNullOrEmpty(fixture))return;
  var local=Path.Combine(baseDir,"inline-local");
  var library=Path.Combine(baseDir,"inline-library");
  var catalogId=await c.ExecuteScriptAsync("Number(catalog[0].aniId)");
  int id;if(!Int32.TryParse(catalogId,out id)||id<=0)throw new Exception("Invalid fixture catalog ID: "+catalogId);
  var dir=Path.Combine(library,id.ToString(System.Globalization.CultureInfo.InvariantCulture));
  Directory.CreateDirectory(dir);Directory.CreateDirectory(local);
  File.Copy(fixture,Path.Combine(dir,"2.mp4"));
  string[] vars={"LOCALAPPDATA","DEKOY_LIBRARY","DEKOY_SOURCES"};
  var original=Array.ConvertAll(vars,Environment.GetEnvironmentVariable);
  Environment.SetEnvironmentVariable(vars[0],local);
  Environment.SetEnvironmentVariable(vars[1],library);
  Environment.SetEnvironmentVariable(vars[2],Path.Combine(local,"absent.json"));
  var pipe=new NativePlayerPipe(runtime,surface.ParentId,reply=>{
   try{form.BeginInvoke(new Action(()=>{if(Policy.Trusted(c.Source))c.PostWebMessageAsJson(reply);}));}catch(InvalidOperationException){}
  });
  EventHandler<CoreWebView2WebMessageReceivedEventArgs> handle=(o,e)=>{
   if(e.Source==c.Source&&Policy.Trusted(e.Source))pipe.Receive(e.WebMessageAsJson);
  };
  c.WebMessageReceived+=handle;
  try{
   const string pick="(()=>{const a=document.querySelector('.dekoy-watch-view');if(!a)return false;const b=a.querySelector('[data-play]');if(!b||b.disabled||b.textContent!=='Play Episode 2')return false;b.click();return true})()";
   await c.ExecuteScriptAsync("EpisodeSource.timings=async()=>[];document.querySelectorAll(' .dekoy-watch-view li button '.trim())[1].click()");
   bool started=false;
   for(int i=0;i<80&&!started;i++){started=await c.ExecuteScriptAsync(pick)=="true";if(!started)await Task.Delay(100);}
   if(!started)throw new Exception("mapped fixture did not reach Play Episode 2: "+await c.ExecuteScriptAsync("document.querySelector('[data-play]')?.textContent"));
   IntPtr child=IntPtr.Zero;
   bool advancing=false;
   for(int i=0;i<130;i++){
    child=FindWindowEx(surface.Handle,IntPtr.Zero,"DekoyPlayer",null);
    advancing=await c.ExecuteScriptAsync("Boolean(document.querySelector('.episode-playback [role=status]')?.textContent.includes('0:01'))")=="true";
    if(child!=IntPtr.Zero&&GetParent(child)==surface.Handle&&advancing&&surface.Visible)break;
    await Task.Delay(80);
   }
   if(child==IntPtr.Zero||GetParent(child)!=surface.Handle||!advancing||!surface.Visible)
    throw new Exception("playing episode was not seen inside the real desktop surface");
   Console.WriteLine("PASS actual episode Play button starts the packaged native child and advances playback inside Dekoy");
   await c.ExecuteScriptAsync("modal.close()");
   for(int i=0;i<60 && (surface.Visible||FindWindowEx(surface.Handle,IntPtr.Zero,"DekoyPlayer",null)!=IntPtr.Zero);i++)await Task.Delay(80);
   if(surface.Visible||FindWindowEx(surface.Handle,IntPtr.Zero,"DekoyPlayer",null)!=IntPtr.Zero)
    throw new Exception("episode Back left playback or video visible");
   Console.WriteLine("PASS leaving the episode view stops the packaged child");
  }finally{
   c.WebMessageReceived-=handle;
   try{pipe.Stop();}finally{for(int i=0;i<vars.Length;i++)Environment.SetEnvironmentVariable(vars[i],original[i]);}
  }
 }
}
