using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.Windows.Forms;
using System.Web.Script.Serialization;

internal sealed class EpisodeVideoSurface : Panel {
    readonly Control web;
    readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=512,RecursionLimit=4};
    public EpisodeVideoSurface(Control web){
        this.web=web;
        Visible=false;TabStop=false;BackColor=Color.Black;
        Name="DekoyEpisodeVideo";
    }
    public string ParentId {get { return Handle.ToInt64().ToString(CultureInfo.InvariantCulture); }}
    public void HideVideo(){if(Visible)Hide();}
    static bool Coordinate(IDictionary<string,object> frame,string key,out int result){
        object value;
        if(frame.TryGetValue(key,out value)&&value is int){
            result=(int)value;
            return result>=0&&result<=10000;
        }
        result=0;return false;
    }
    public bool Receive(string text){
        if(String.IsNullOrEmpty(text)||text.Length>512||text[0]!='{')return false;
        IDictionary<string,object> frame;
        object kind;
        try{frame=json.Deserialize<Dictionary<string,object>>(text);}catch{return false;}
        if(frame==null||!frame.TryGetValue("kind",out kind)||(kind as string)!="dekoy-episode-bounds")return false;
        int left,top,right,bottom;
        if(frame.Count!=5||!Coordinate(frame,"left",out left)||!Coordinate(frame,"top",out top)
             ||!Coordinate(frame,"right",out right)||!Coordinate(frame,"bottom",out bottom)
             ||right<=left||bottom<=top||!web.Visible||Parent==null||web.Parent!=Parent){
            HideVideo();return true;
        }
        Rectangle area=web.Bounds;
        int l=area.X+(area.Width*left+9999)/10000;
        int t=area.Y+(area.Height*top+9999)/10000;
        int r=area.X+area.Width*right/10000;
        int b=area.Y+area.Height*bottom/10000;
        if(r-l<64||b-t<36){HideVideo();return true;}
        SetBounds(l,t,r-l,b-t);
        if(!Visible){BringToFront();Show();}
        return true;
    }
}
