'use strict';
// These are app-owned UI actions, never callbacks evaluated from HTML.
(() => {
 const click=Object.freeze({
   go: n => go(n),
   save: n => save(n),
   details: n => details(n),
   finish: n => finish(n),
   feature: n => feature(n),
   showEpisodes: (n, arg) => showEpisodes(n, arg),
   watch: n => watch(n),
   record: n => record(n),
   playTrailer: n => playTrailer(n),
   loadFacts: n => loadFacts(n),
   browse: (immediate, page) => browse(immediate, page),
   movePreview: open => movePreview(open)
 });
 function invoke(event, element, action) {
   switch (action) {
     case 'profile()': return profile();
     case 'discover()': return discover();
     case 'modal.close()': return modal.close();
     case 'modal.close();go(3)': modal.close(); return go(3);
     case 'feature(slide-1)': return feature(slide-1);
     case 'feature(slide+1)': return feature(slide+1);
     case 'expandRow(this)': return expandRow(element);
     case 'choose(this)': return choose(element);
     case 'shiftRail(this,-1)': return shiftRail(element,-1);
     case 'shiftRail(this,1)': return shiftRail(element,1);
     case 'browse()': return browse();
     case 'paging(this)': return paging(element);
     case "this.parentNode.classList.add('ready')": return element.parentElement?.classList.add('ready');
     case 'this.hidden=true': element.hidden = true; return;
   }
   let match=/^imageFallback\(this,(\d{1,10})\)$/.exec(action);
   if (match) return imageFallback(element,Number(match[1]));
   match=/^([a-zA-Z]+)\((\d{1,10}|true|false)(?:,(\d{1,10}|true|false))?\)$/.exec(action);
   if (!match || !Object.prototype.hasOwnProperty.call(click,match[1])) return;
   function param(value){ return value === undefined ? undefined : value === 'true' ? true : value === 'false' ? false : Number(value); }
   click[match[1]](param(match[2]),param(match[3]));
 }
 for(const name of ['click','change','scroll','load','error']){
   const attr='data-dk-on'+name;
   document.addEventListener(name,event=>{
     const target=['click','change'].includes(name) ? event.target.closest?.('['+attr+']') : event.target;
     const action=target?.getAttribute?.(attr);
     if(action)invoke(event,target,action);
   }, true);
 }
})();
