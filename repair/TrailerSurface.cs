using System;
using System.IO;
using System.Net;
using System.Text;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class TrailerSurface : Form {
    const string wrapper="https://dekoy-trailer.invalid/index.html";
    readonly string provider,embed,profile;
    readonly WebView2 view=new WebView2{Dock=DockStyle.Fill};
    public TrailerSurface(string provider,string id,string profile) {
        if(provider!="youtube" && provider!="dailymotion")throw new ArgumentException("Unsupported trailer");
        this.provider=provider;
        embed=TrailerPolicy.Resolve(provider,id);
        if(embed==null)throw new ArgumentException("Unsupported trailer ID");
        this.profile=profile;
        Text="Dekoy Trailer"; Width=960; Height=600; StartPosition=FormStartPosition.CenterParent;
        Controls.Add(view); Shown+=Start;
    }
    static bool Domain(string host,string root) {
        return host==root||host.EndsWith("."+root,StringComparison.Ordinal);
    }
    bool MediaRequest(string value){
        Uri uri;
        if(!Uri.TryCreate(value,UriKind.Absolute,out uri)||uri.Scheme!="https"||!uri.IsDefaultPort||uri.UserInfo!="")return false;
        var host=uri.IdnHost;
        if(provider=="youtube")return Domain(host,"youtube-nocookie.com")||Domain(host,"youtube.com")||
            Domain(host,"ytimg.com")||Domain(host,"googlevideo.com")||Domain(host,"gstatic.com");
        return Domain(host,"dailymotion.com")||Domain(host,"dmcdn.net");
    }
    string WrapperHTML() {
        return "<!doctype html><html><head><meta charset=\"utf-8\"><title>Dekoy Trailer</title></head>"+
            "<body style=\"margin:0;background:#000\"><iframe style=\"width:100vw;height:100vh;border:0\" title=\"Trailer\" "+
            "sandbox=\"allow-scripts allow-same-origin allow-presentation\" allow=\"autoplay; encrypted-media; fullscreen; picture-in-picture\" "+
            "allowfullscreen referrerpolicy=\"strict-origin-when-cross-origin\" src=\""+WebUtility.HtmlEncode(embed)+"\"></iframe></body></html>";
    }
    async void Start(object sender,EventArgs args) {
        try {
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            if(IsDisposed||!IsHandleCreated)return;
            await view.EnsureCoreWebView2Async(env);
            if(IsDisposed||!IsHandleCreated)return;
            var c=view.CoreWebView2;
            c.Settings.AreHostObjectsAllowed=false;
            c.Settings.IsWebMessageEnabled=false;
            c.Settings.AreDevToolsEnabled=false;
            c.Settings.AreDefaultContextMenusEnabled=false;
            c.Settings.IsPasswordAutosaveEnabled=false;
            c.Settings.IsGeneralAutofillEnabled=false;
            c.NavigationStarting+=(s,e)=>e.Cancel=e.IsRedirected||e.Uri!=wrapper;
            c.FrameNavigationStarting+=(s,e)=>e.Cancel=e.IsRedirected||!(e.Uri=="about:blank"||TrailerPolicy.MatchesFrame(e.Uri,embed));
            c.NewWindowRequested+=(s,e)=>e.Handled=true;
            c.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
            c.LaunchingExternalUriScheme+=(s,e)=>e.Cancel=true;
            c.DownloadStarting+=(s,e)=>e.Cancel=true;
            c.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
            c.WebResourceRequested+=(s,e)=>{
                if(e.Request.Method=="GET"&&e.Request.Uri==wrapper){
                    var content=new MemoryStream(Encoding.UTF8.GetBytes(WrapperHTML()),false);
                    string host=new Uri(embed).GetLeftPart(UriPartial.Authority);
                    e.Response=env.CreateWebResourceResponse(content,200,"OK","Content-Type: text/html; charset=utf-8\r\n"+
                      "Cache-Control: no-store\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; "+
                      "frame-src "+host+"; base-uri 'none'; form-action 'none'; frame-ancestors 'none'\r\n");
                    return;
                }
                if((e.Request.Method=="GET"||e.Request.Method=="OPTIONS"||e.Request.Method=="POST")&&MediaRequest(e.Request.Uri))return;
                e.Response=env.CreateWebResourceResponse(null,403,"Forbidden","");
            };
            c.Navigate(wrapper);
        }catch{
            if(!IsDisposed){Text="Trailer unavailable";Close();}
        }
    }
}
