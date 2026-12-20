using System;
class TrailerPolicyCheck {
 static void Check(bool v) { if(!v)throw new Exception("Unexpected trailer scope"); }
 static int Main(){
  var y=TrailerPolicy.Resolve("youtube","abcdefghI-2");
  var d=TrailerPolicy.Resolve("dailymotion","x1abc");
  Check(y=="https://www.youtube-nocookie.com/embed/abcdefghI-2?autoplay=1&playsinline=1&rel=0");
  Check(d=="https://www.dailymotion.com/embed/video/x1abc?autoplay=1");
  Check(TrailerPolicy.Resolve("other","x1abc")==null);
  Check(TrailerPolicy.Resolve("youtube","../video?x=")==null);
  Check(TrailerPolicy.Resolve("dailymotion","x1abc/redirect")==null);
  Check(TrailerPolicy.Resolve("youtube",null)==null);
  Check(TrailerPolicy.MatchesFrame(y,y));
  Check(!TrailerPolicy.MatchesFrame(y+"&other=1",y));
  Check(!TrailerPolicy.MatchesFrame("https://example.com",y));
  Console.WriteLine("PASS trailer request scope: two named providers and exact embed targets only.");
  return 0;
 }
}
