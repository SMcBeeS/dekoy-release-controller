using System;
static class RouteCheck{
 static void Need(bool value){if(!value)throw new Exception("Unexpected request policy");}
 static int Main() {
  const string origin="https://dekoy.invalid";
  const string zip="https://api.ani.zip/mappings?anilist_id=154587";
  const string maze="https://api.tvmaze.com/shows/12/episodes";
  const string skip="https://api.aniskip.com/v2/skip-times/12/3?types[]=op&types[]=ed&episodeLength=0";
  Need(DesktopCatalogRoutes.Permit(zip,"GET","XmlHttpRequest",origin));
  Need(DesktopCatalogRoutes.Permit(maze,"GET","XmlHttpRequest",origin));
  Need(DesktopCatalogRoutes.Permit(skip,"GET","XmlHttpRequest",origin));
  Need(DesktopCatalogRoutes.Permit("https://static.tvmaze.com/uploads/images/original_untouched/296/741995.jpg","GET","Image",null));
  Need(!DesktopCatalogRoutes.Permit(zip,"GET","Document",origin));
  Need(!DesktopCatalogRoutes.Permit(zip,"GET","XmlHttpRequest","https://example.com"));
  Need(!DesktopCatalogRoutes.Permit(zip+"&redirect=https://example.com","GET","XmlHttpRequest",origin));
  Need(!DesktopCatalogRoutes.Permit("https://api.tvmaze.com:8443/shows/12/episodes","GET","XmlHttpRequest",origin));
  Need(!DesktopCatalogRoutes.Permit("https://artworks.thetvdb.com/banners/../file.png","GET","Image",null));
  Need(!DesktopCatalogRoutes.Permit("https://www.youtube.com/watch?v=test","GET","Document",origin));
  Console.WriteLine("PASS narrowly scoped metadata routes and untrusted navigation denied.");
  return 0;
 }
}
