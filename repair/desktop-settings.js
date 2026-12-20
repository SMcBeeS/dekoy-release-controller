'use strict';
(() => {
  const updates = window.velaUpdates;
  if (!updates) return;
  let state, restore, panel;
  const el = (tag, value) => {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    return node;
  };
  function draw() {
    if (!panel?.open || !state) return;
    const { installed, phase, version, percent, failure } = state;
    panel.querySelector('[data-installed]').textContent = 'Dekoy ' + installed;
    const failures = {
      missing: 'No public update record was found. Try again later. Nothing was installed.',
      network: 'Update service unavailable. Check your connection. Nothing was installed.',
      metadata: 'Dekoy rejected the update information. Nothing was installed.',
      download: 'Dekoy could not verify the downloaded installer. Nothing was installed.',
      cancelled: 'Update canceled.',
      player: 'Close playback before restarting.',
      handoff: 'Dekoy could not confirm that setup started.'
    };
    const messages = {
      idle: 'Ready to check', checking: 'Checking for updates.',
      current: 'Dekoy is up to date.',
      failed: failures[failure] || 'Update stopped. Check your installed version.',
      disabled: 'Updates are disabled in this local build. No update server was contacted.',
      available: 'Update available: ' + version,
      downloading: 'Downloading update: ' + percent + '%',
      ready: 'Download complete. Restarting will close playback.',
      restarting: 'Restarting.'
    };
    panel.querySelector('[role=status]').textContent = messages[phase] || 'Updates unavailable.';
    const progress = panel.querySelector('progress');
    progress.hidden = phase !== 'downloading';
    progress.value = percent || 0;
    const actions = panel.querySelector('[data-actions]');
    actions.replaceChildren();
    function offer(label, action) {
      const button = el('button', label);
      button.type = 'button';
      button.className = 'ts-button';
      if (action) button.addEventListener('click', () => updates[action]());
      else button.disabled = true;
      actions.append(button);
    }
    if (phase === 'disabled') offer('Check for updates');
    if (['idle', 'current', 'available'].includes(phase)) offer('Check for updates', 'check');
    if (phase === 'available') offer('Update', 'download');
    if (['checking', 'downloading'].includes(phase)) offer('Cancel', 'cancel');
    if (phase === 'ready') offer('Restart to update', 'restart');
    if (phase === 'failed') offer('Retry', 'check');
  }
  function openSettings() {
    if (panel?.open) return;
    restore = document.activeElement;
    if (!panel) {
      panel = el('dialog');
      panel.id = 'dekoy-update-dialog';
      panel.setAttribute('aria-labelledby', 'dekoy-update-title');
      const content = el('article');
      const close = el('button', 'Close');
      close.className = 'ts-button';
      close.type = 'button';
      close.addEventListener('click', () => panel.close());
      const title = el('h2', 'Settings');
      title.id = 'dekoy-update-title';
      const installed = el('p'); installed.dataset.installed = ''; installed.id = 'installed';
      const info = el('p', 'Reading update status.'); info.setAttribute('role', 'status'); info.id = 'update-status';
      const progress = el('progress'); progress.max = 100; progress.hidden = true;
      const actions = el('div'); actions.dataset.actions = ''; actions.id = 'update-actions';
      content.append(title, installed, info, progress, actions, close);
      panel.append(content);
      panel.addEventListener('close', () => restore?.focus());
      document.body.append(panel);
    }
    panel.showModal();
    draw();
  }
  function mount() {
    const action = document.querySelector('header button[aria-label="Profile"]');
    if (!action) return;
    action.addEventListener('click', () => {
      queueMicrotask(() => {
        const profile = document.querySelector('dialog[open]:not(#dekoy-update-dialog) article');
        if (!profile || profile.querySelector('[data-dekoy-settings]')) return;
        const button = el('button', 'Settings');
        button.type = 'button';
        button.className = 'ts-button';
        button.dataset.dekoySettings = '';
        button.addEventListener('click', openSettings);
  
      const actionBox=profile.querySelector('.actions') || profile;
      actionBox.append(button);
      const nativeLegacy=window.velaLocal;
      if(nativeLegacy && !profile.querySelector('#local-resume')){
        const resume=el('div');
        resume.id='local-resume';
        profile.append(resume);
        const drawCards=cards=>{
          if(!resume.isConnected||!Array.isArray(cards))return;
          resume.replaceChildren();
          for(const card of cards){
            if(!card || typeof card.id!=='string'||typeof card.name!=='string'||!Number.isFinite(card.position))continue;
            const b=el('button','Resume '+card.name+' · '+Math.floor(card.position)+'s');
            b.type='button';b.className='remove';
            b.addEventListener('click',()=>nativeLegacy.resume(card.id));
            resume.append(b);
          }
        };
        nativeLegacy.onChange(drawCards);
        nativeLegacy.list().then(drawCards);
      }
      let legacy;
      try { legacy=JSON.parse(localStorage.getItem('vela.demo.1')); } catch { return; }
      if (!legacy || !Array.isArray(legacy.list) || !Array.isArray(legacy.history)) return;
      const heading=profile.querySelector('#dialog-title');
      if (heading && typeof legacy.name==='string' && legacy.name) heading.textContent=legacy.name;
      if (!legacy.list.length && !legacy.history.length) return;
      if(profile.querySelector('[data-dekoy-legacy]'))return;
      const detail=el('details'); detail.id='legacy';
      detail.dataset.dekoyLegacy='';
      detail.append(el('summary','Previous desktop saves'));
      for(const id of legacy.list)detail.append(el('p','My List: Title unavailable — '+String(id)));
      for(const row of legacy.history) if(row && typeof row==='object')
        detail.append(el('p','History: Title unavailable — '+String(row.id)+' — '+String(row.time)+'s'));
      profile.append(detail);
      });
    });

    let lastNotice;
    updates.onChange(value => {
      state = value; draw();
      if(panel?.open || !['available','ready'].includes(value.phase))return;
      const key=value.phase+':'+value.version;
      const notice=document.querySelector('#notice');
      if(notice && key!==lastNotice){
        lastNotice=key;
        if(typeof notify==='function')notify((value.phase==='available'?'Update available: '+value.version:'Update ready')+' · Open Profile → Settings');
        else notice.textContent=(value.phase==='available'?'Update available: '+value.version:'Update ready')+' · Open Profile → Settings';
      }
    });
    updates.status().then(value => { if (!state) { state = value; draw(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
