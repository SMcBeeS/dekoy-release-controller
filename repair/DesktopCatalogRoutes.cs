using System;
using System.Text.RegularExpressions;
static class DesktopCatalogRoutes {
 static bool Match(string s,string pattern){return Regex.IsMatch(s,@"\A(?:"+pattern+@")\z",RegexOptions.CultureInvariant);}
 public static bool Permit(string url,string method,string context,string origin){
  if(CatalogNetwork.Permit(url,method,context,origin))return true;
  if(method!="GET")return false;
  // Match literal endpoints and numeric metadata keys; no redirects or arbitrary ports/credentials.
  if(context=="XmlHttpRequest" && origin=="https://dekoy.invalid")
   return Match(url,@"https://api\.ani\.zip/mappings\?anilist_id=[1-9][0-9]{0,9}") ||
    Match(url,@"https://api\.tvmaze\.com/(?:lookup/shows\?thetvdb=[1-9][0-9]{0,9}|shows/[1-9][0-9]{0,9}/episodes)") ||
    Match(url,@"https://api\.aniskip\.com/v2/skip-times/[1-9][0-9]{0,9}/[1-9][0-9]{0,4}\?types(?:\[\]|%5B%5D)=op&types(?:\[\]|%5B%5D)=ed&episodeLength=0");
  if(context!="Image")return false;
  return Match(url,@"https://images\.metahub\.space/logo/medium/tt[0-9]{1,12}/img") ||
   Match(url,@"https://static\.tvmaze\.com/uploads/images/(?:original_untouched|medium_untouched|medium_landscape)/[0-9]{1,8}/[0-9]{1,12}\.(?:jpg|jpeg|png|webp)") ||
   Match(url,@"https://artworks\.thetvdb\.com/banners/(?:[a-zA-Z0-9_-]{1,100}/){0,6}[a-zA-Z0-9_.-]{1,100}\.(?:jpg|jpeg|png|webp)");
 }
}
