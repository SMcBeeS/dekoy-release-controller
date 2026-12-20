using System;
using System.Text.RegularExpressions;
internal static class TrailerPolicy {
    const string YouTube="https://www.youtube-nocookie.com/embed/";
    const string DailyMotion="https://www.dailymotion.com/embed/video/";
    public static string Resolve(string provider,string id){
        if(provider=="youtube" && id!=null && Regex.IsMatch(id,@"\A[A-Za-z0-9_-]{11}\z",RegexOptions.CultureInvariant))
          return YouTube+id+"?autoplay=1&playsinline=1&rel=0";
        if(provider=="dailymotion" && id!=null && Regex.IsMatch(id,@"\A[A-Za-z0-9]{1,24}\z",RegexOptions.CultureInvariant))
          return DailyMotion+id+"?autoplay=1";
        return null;
    }
    public static bool MatchesFrame(string candidate,string expected){
        return expected!=null && candidate==expected;
    }
}
