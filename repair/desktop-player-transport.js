'use strict';
// Only loaded in the private desktop entry page; the public web launcher is unchanged.
(() => {
  if (window !== top || location.href !== 'https://dekoy.invalid/index.html' || !window.chrome?.webview) return;
  const webview = window.chrome.webview;
  const pending = new Map();
  let counter = 0;
  webview.addEventListener('message', ({data}) => {
    if (data?.kind !== 'dekoy-native-reply' || !pending.has(data.id)) return;
    const entry = pending.get(data.id);
    entry.finish();
    if (!Number.isInteger(data.status) || data.status < 200 || data.status > 599) {
      entry.reject(new Error('Invalid player reply')); return;
    }
    entry.resolve(new Response(JSON.stringify(data.payload), {
      status:data.status,headers:{'Content-Type':'application/json'}
    }));
  });
  function request(action, value, session, _keepalive, signal) {
    if (pending.size >= 8) return Promise.reject(new Error('Player busy'));
    if (signal?.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve,reject) => {
      const id = ++counter;
      const fail = reason => { finish(); reject(reason); };
      const abort = () => fail(signal.reason);
      const timer = setTimeout(() => fail(new Error('Playback request timed out')), 4500);
      function finish(){clearTimeout(timer);signal?.removeEventListener('abort',abort);pending.delete(id);}
      pending.set(id,{finish,resolve,reject});
      signal?.addEventListener('abort',abort,{once:true});
      try {
        webview.postMessage({kind:'dekoy-native-request',id,session,payload:{v:1,action,value}});
      } catch (err) { fail(err); }
    });
  }
  Object.defineProperty(window, 'dekoyNativePlayback', {value:Object.freeze({request})});
})();
