'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const {adaptHtml} = require('./stage-settings.cjs');

const [oldHtml, newHtml] = process.argv.slice(2).map(p=>fs.readFileSync(p,'utf8'));
for (const html of [oldHtml,newHtml]) {
 const result=adaptHtml(html);
 assert.equal(result.replace('<link rel="stylesheet" href="desktop-settings.css">\n','').replace('<script src="desktop-settings.js"></script>\n',''),html);
 assert(result.indexOf('app.js') < result.indexOf('desktop-settings.js'));
}
assert.throws(()=>adaptHtml('<head></head><body></body></body>'), /integration point/);
assert.throws(()=>adaptHtml('<head><meta http-equiv="Content-Security-Policy"></head><body></body>'), /upstream policy/);
class FakeElement {
 constructor(tag){this.tag=tag;this.dataset={};this.children=[];this.events={};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(){this.children=[];}
 setAttribute(k,v){this[k]=v;}
 addEventListener(k,fn){this.events[k]=fn;}
 click(){this.events.click?.();}
 focus(){this.focused=true;}
 showModal(){this.open=true;}
 close(){this.open=false;this.events.close?.();}
 querySelector(s){
  const q=[...this.children];
  const selectors={'[data-installed]':e=>'installed' in e.dataset,'[data-actions]':e=>'actions' in e.dataset,
   '[data-dekoy-settings]':e=>'dekoySettings' in e.dataset,'[role=status]':e=>e.role==='status',
   'progress':e=>e.tag==='progress','.actions':e=>e.className==='actions'};
  while(q.length){const e=q.shift();if(selectors[s]?.(e))return e;q.push(...e.children);}
  return null;
 }
}
async function run() {
 const calls=[], body=new FakeElement('body'), action=new FakeElement('button'), profile=new FakeElement('article');
 const fields={installed:'0.1.6',phase:'current'};
 let change;
 const updates={status:async()=>fields,onChange:fn=>{change=fn}};
 for(const method of ['check','download','restart','cancel'])updates[method]=()=>calls.push(method);
 const document={body,activeElement:action,readyState:'complete',createElement:t=>new FakeElement(t),
   querySelector:s=>s.startsWith('header')?action:profile};
 const src=fs.readFileSync(path.join(__dirname,'desktop-settings.js'),'utf8');
 vm.runInNewContext(src,{document,window:{velaUpdates:updates},queueMicrotask});
 await Promise.resolve();
 action.click();action.click();await Promise.resolve();
 assert.equal(profile.children.length,1);
 profile.children[0].click();
 const panel=body.children[0], status=panel.querySelector('[role=status]'), strip=panel.querySelector('[data-actions]');
 assert.equal(panel.open,true);
 assert.equal(status.textContent,'Dekoy is up to date.');
 strip.children[0].click();
 change({...fields,phase:'available',version:'0.1.7'});
 assert.equal(status.textContent,'Update available: 0.1.7');
 strip.children[1].click();
 change({...fields,phase:'ready',version:'0.1.7'});
 strip.children[0].click();
 assert.deepEqual(calls,['check','download','restart']);
 panel.close();
 assert(action.focused);
 // No Windows bridge: no privileged controls or page changes.
 const webDoc={body,querySelector(){throw Error('No DOM access in web build');}};
 vm.runInNewContext(src,{document:webDoc,window:{},queueMicrotask});
 console.log('PASS independent staging against two source versions, policy and marker guards, update UI actions, and web isolation.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
