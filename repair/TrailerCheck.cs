using System;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

static class TrailerCheck {
 public static async Task Run(string message,string root){
  var parts=message.Split(':');
  if(parts.Length!=3||parts[0]!="trailer")throw new Exception("trailer message");
  var embed=TrailerPolicy.Resolve(parts[1],parts[2]);
  var done=new TaskCompletionSource<bool>();
  using(var surface=new TrailerSurface(parts[1],parts[2],Path.Combine(root,"trailer-fixture"))){
   surface.Opacity=0;surface.ShowInTaskbar=false;
   var w=(WebView2)surface.Controls[0];
   w.CoreWebView2InitializationCompleted+=(s,e)=>{
    if(!e.IsSuccess){done.TrySetResult(false);return;}
    var c=w.CoreWebView2;
    c.WebResourceRequested+=(sender,req)=>{
     string url=req.Request.Uri;
     if(url=="https://dekoy-trailer.invalid/index.html")return;
     req.Response=c.Environment.CreateWebResourceResponse(new MemoryStream(System.Text.Encoding.UTF8.GetBytes("<!doctype html><title>inert</title>")),200,"OK","Content-Type: text/html");
     if(url==embed)done.TrySetResult(true);
    };
   };
   surface.Show();
   if(await Task.WhenAny(done.Task,Task.Delay(12000))!=done.Task||!done.Task.Result)throw new Exception("embed not requested");
   var core=w.CoreWebView2;
   if(core.Settings.AreHostObjectsAllowed||core.Settings.IsWebMessageEnabled||core.Settings.IsPasswordAutosaveEnabled||
     await core.ExecuteScriptAsync("!window.velaUpdates&&!window.dekoyNativePlayback&&!!document.querySelector('iframe[sandbox]')")!="true")
     throw new Exception("trailer privilege isolation");
   surface.Close();
  }
  Console.WriteLine("PASS isolated trailer wrapper, exact inert frame request, no privileged bridge");
 }
}
