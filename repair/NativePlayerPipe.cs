using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

internal sealed class NativePlayerPipe {
    readonly string folder;
    readonly Action<string> reply;
    readonly object sync = new object();
    Process process;
    readonly HashSet<long> pending = new HashSet<long>();
    static readonly Regex Session = new Regex(@"\A[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\z",RegexOptions.CultureInvariant);
    public NativePlayerPipe(string folder, Action<string> reply){this.folder=folder;this.reply=reply;}
    static JavaScriptSerializer Json(){return new JavaScriptSerializer{MaxJsonLength=16384,RecursionLimit=8};}
    static long Numeric(object value){
        if(value is int)return (int)value;
        if(value is long)return (long)value;
        return 0;
    }
    static object Value(IDictionary<string,object> o,string key){
        object value;
        return o!=null && o.TryGetValue(key,out value)?value:null;
    }
    string Reply(long id,int status,object data){
        return Json().Serialize(new {kind="dekoy-native-reply",id=id,status=status,payload=data});
    }
    void Unavailable(long id){reply(Reply(id,503,new {message="Playback service unavailable."}));}
    public bool Receive(string message){
        if(String.IsNullOrEmpty(message)||message.Length>1600||message[0]!='{')return false;
        IDictionary<string,object> frame;
        try {frame=Json().Deserialize<Dictionary<string,object>>(message);}
        catch {return false;}
        if((Value(frame,"kind") as string)!="dekoy-native-request")return false;
        long id=Numeric(Value(frame,"id"));
        if(id<1||id>9007199254740991L)return true;
        var session=Value(frame,"session") as string;
        var payload=Value(frame,"payload") as IDictionary<string,object>;
        if(frame.Count!=4 || session==null || !Session.IsMatch(session)||payload==null){
            reply(Reply(id,400,new {message="Invalid playback request."}));return true;
        }
        var line=Json().Serialize(new {id=id,session=session,payload=payload});
        if(Encoding.UTF8.GetByteCount(line)>1024){reply(Reply(id,413,new {message="Request too large."}));return true;}
        lock(sync){
            if(pending.Count>=8||!pending.Add(id)){reply(Reply(id,429,new {message="Player is busy."}));return true;}
            try {Start();process.StandardInput.WriteLine(line);process.StandardInput.Flush();}
            catch {pending.Remove(id);Unavailable(id);}
        }
        return true;
    }
    void Start(){
        if(process!=null && !process.HasExited)return;
        var dir=Path.GetFullPath(folder);
        var runtime=Path.Combine(dir,"node.exe");
        var script=Path.Combine(dir,"player-pipe.cjs");
        if(!File.Exists(runtime)||!File.Exists(script))throw new IOException();
        var info=new ProcessStartInfo(runtime,"\""+script+"\""){
            WorkingDirectory=dir,UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,
            RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8
        };
        // Do not accept runtime injection via Node arguments or startup paths.
        info.EnvironmentVariables.Remove("NODE_OPTIONS");
        info.EnvironmentVariables.Remove("NODE_PATH");
        info.EnvironmentVariables.Remove("NODE_EXTRA_CA_CERTS");
        info.EnvironmentVariables.Remove("NODE_V8_COVERAGE");
        var child=new Process{StartInfo=info,EnableRaisingEvents=true};
        child.ErrorDataReceived+=(s,e)=>{};
        child.OutputDataReceived+=(s,e)=>{
            if(e.Data==null||e.Data.Length>14000)return;
            try {
                var frame=Json().Deserialize<Dictionary<string,object>>(e.Data);
                long id=Numeric(Value(frame,"id"));
                long status=Numeric(Value(frame,"status"));
                if(status<200||status>599||!frame.ContainsKey("data"))return;
                lock(sync){if(process!=child||!pending.Remove(id))return;}
                reply(Reply(id,(int)status,frame["data"]));
            }catch{}
        };
        child.Exited+=(s,e)=>{
            long[] failed=null;
            lock(sync){
                if(process!=child)return;
                failed=new List<long>(pending).ToArray();pending.Clear();process=null;
            }
            foreach(long id in failed)Unavailable(id);
            child.Dispose();
        };
        process=child;
        try{child.Start();child.BeginOutputReadLine();child.BeginErrorReadLine();}
        catch{process=null;child.Dispose();throw;}
    }
    public void Stop(){
        Process child;
        lock(sync){
            child=process;if(child==null)return;
            process=null;pending.Clear();
            if(!child.HasExited)child.StandardInput.Close();
        }
        try {
            if(!child.HasExited&&!child.WaitForExit(5000))throw new IOException("Player busy");
        } finally {
            if(child.HasExited)child.Dispose();
            else lock(sync){if(process==null)process=child;}
        }
    }
}
