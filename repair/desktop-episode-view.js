'use strict';
(() => {
 if(window!==top || location.href!=='https://dekoy.invalid/index.html' || !window.chrome?.webview)return;
 const bus=window.chrome.webview;
 let area=null, active=false, frame=0, sent='';
 const watcher=new ResizeObserver(schedule);
 function schedule(){if(!frame) frame=requestAnimationFrame(report);}
 function send(rect){
  const v=JSON.stringify(rect);
  if(v!==sent){sent=v;bus.postMessage({kind:'dekoy-episode-bounds',...rect});}
 }
 function report(){
  frame=0;
  const owning=area?.closest('dialog');
  if(!active||!area?.isConnected||(owning&&!owning.open)||document.hidden){send({});return;}
  const box=area.getBoundingClientRect();
  if(box.width<64||box.height<36||box.left<0||box.top<0||box.right>innerWidth||box.bottom>innerHeight){send({});return;}
  // The HWND occupies only its reserved, fully visible rectangle, not menus or gutters.
  const inset=Math.min(8,box.width/8,box.height/8);
  for(const [x,y] of [[box.left+inset,box.top+inset],[box.right-inset,box.top+inset],
                         [box.left+inset,box.bottom-inset],[box.right-inset,box.bottom-inset]]){
    if(!area.contains(document.elementFromPoint(x,y))){send({});return;}
  }
  const px=(n,d)=>Math.round(10000*n/d);
  send({left:px(box.left,innerWidth),top:px(box.top,innerHeight),right:px(box.right,innerWidth),bottom:px(box.bottom,innerHeight)});
 }
 addEventListener('resize',()=>{sent='';schedule()});
 addEventListener('scroll',schedule,true);
 document.addEventListener('visibilitychange',schedule);
 document.addEventListener('close',schedule,true);
 new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['open','hidden']});
 const api=Object.freeze({
  slot(root,before){
   const s=document.createElement('div');
   s.className='dekoy-video-slot';s.setAttribute('role','region');s.setAttribute('aria-label','Video player');
   const caption=document.createElement('span');caption.textContent='Choose Play to watch here.';s.append(caption);
   root.insertBefore(s,before||null);return s;
  },
  update(next, playing){
   if(next!==area){if(area)watcher.unobserve(area);area=next;if(area)watcher.observe(area);}
   active=Boolean(playing);schedule();
  },
  clear(slot){if(area===slot){watcher.unobserve(area);area=null;active=false;send({});}},
  reveal(slot){if(slot?.isConnected)slot.scrollIntoView({block:'start',behavior:'instant'});}
 });
 Object.defineProperty(window,'dekoyEpisodeView',{value:api});
})();
