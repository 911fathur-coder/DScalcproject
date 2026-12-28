/* Chat & notifikasi developer <-> device */
document.addEventListener('DOMContentLoaded', () => {
  const app = window.__app, db = window.firebaseDb, auth = window.firebaseAuth;
  if (!app || !db || !auth) return;
  const me = app.getDeviceId();
  const $ = id => document.getElementById(id);

  const css = document.createElement('style');
  css.textContent = `
  .chat-fab{position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom) + 18px);z-index:45}
  .chat-btn{position:relative}
  .chat-badge{position:absolute;top:-4px;right:-4px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:var(--red);color:#fff;font-family:inherit;font-size:11px;font-weight:700;line-height:19px;display:none}
  .chat-log{height:46vh;overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding:4px 2px}
  .chat-msg{max-width:82%;align-self:flex-start;padding:9px 13px;border-radius:18px;background:var(--well);color:var(--label);white-space:pre-wrap;overflow-wrap:anywhere;font-size:14.5px}
  .chat-msg.mine{align-self:flex-end;background:var(--accent);color:#1A1000}
  .chat-msg small{display:block;opacity:.65;font-size:11px;margin-top:3px}
  .chat-form{display:flex;gap:8px;margin-top:10px}
  .chat-form textarea{flex:1;min-width:0;resize:none;border:0;border-radius:16px;padding:10px 12px;background:var(--well);color:var(--label);font-family:inherit;font-size:16px}
  .chat-form .btn{width:auto;flex:none}
  .chat-row{display:block;width:100%;text-align:left;border:0;border-radius:16px;padding:12px 14px;margin-bottom:8px;background:var(--well);color:var(--label);font-family:inherit;overflow-wrap:anywhere}
  .chat-row small{display:block;color:var(--label-2);margin-top:3px}
  .chat-row.unread{box-shadow:inset 4px 0 0 var(--red)}
  .chat-list{max-height:60vh;overflow-y:auto}
  .dev-log-send{margin-top:8px}`;
  document.head.appendChild(css);

  const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z"/></svg><span class="chat-badge"></span>';
  const makeBtn = (cls, label, onClick) => {
    const b = document.createElement('button');
    b.className = cls + ' chat-btn'; b.innerHTML = BELL; b.setAttribute('aria-label', label);
    b.addEventListener('click', onClick);
    return b;
  };
  const badge = (btn, n) => {
    const el = btn.querySelector('.chat-badge');
    el.textContent = n > 9 ? '9+' : n; el.style.display = n ? 'block' : 'none';
  };
  const fab = makeBtn('nav-btn chat-fab', 'Pesan dari developer', () => openDevice());
  document.querySelector('.app-shell').appendChild(fab);
  const devBtn = makeBtn('icon-btn', 'Pesan device', () => openInbox());
  document.querySelector('.dev-header-actions').prepend(devBtn);

  const time = t => new Date(t).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
  const docs = snap => snap.docs.map(d => d.data());
  const fail = err => { console.error('Chat:', err); app.showToast('Pesan gagal. Cek koneksi & Firestore Rules.'); };

  function notify(text) {
    app.showToast(text, 'ok');
    if (document.hidden && window.Notification && Notification.permission === 'granted') {
      try { new Notification('DS.Calc', { body: text }); } catch (e) { /* Android: perlu service worker */ }
    }
  }
  const askPermission = () => {
    if (window.Notification && Notification.permission === 'default') Notification.requestPermission();
  };
  // Panggil cb hanya untuk dokumen yang masuk setelah listener pertama kali terisi
  const watch = (query, cb, onNew) => {
    let first = true;
    return query.onSnapshot(snap => {
      cb(docs(snap));
      if (!first && !snap.metadata.hasPendingWrites) snap.docChanges().forEach(c => {
        if (c.type !== 'removed' && onNew) onNew(c.doc.data());
      });
      first = false;
    }, fail);
  };

  /* ---------- kirim ---------- */
  async function send(deviceId, from, text, label) {
    const at = Date.now(), ref = db.collection('chats').doc(deviceId), batch = db.batch();
    const head = { deviceId, lastText: text, lastAt: at, lastFrom: from };
    if (label) head.deviceLabel = label;
    batch.set(ref, head, { merge: true });
    batch.set(ref.collection('messages').doc(), { from, text, at });
    await batch.commit();
  }

  /* ---------- tampilan percakapan ---------- */
  let view = null; // {type, deviceId, render}
  const isOpen = () => $('chatRoot') && app.dom.sheet.classList.contains('show');
  const bubbles = (list, mineFrom) => list.map(m =>
    '<div class="chat-msg' + (m.from === mineFrom ? ' mine' : '') + '">' + esc(m.text)
    + '<small>' + (m.all ? 'Untuk semua device, ' : '') + time(m.at) + '</small></div>').join('')
    || '<div class="empty-state"><p>Belum ada pesan.</p></div>';
  const paint = (list, mineFrom) => {
    const log = $('chatLog'); if (!log) return;
    log.innerHTML = bubbles(list, mineFrom); log.scrollTop = log.scrollHeight;
  };
  function openThread(title, onSend, draft) {
    app.openSheet(title, '<div id="chatRoot"><div class="chat-log" id="chatLog"></div><div class="chat-form">'
      + '<textarea id="chatText" rows="2" maxlength="500" placeholder="Tulis pesan"></textarea>'
      + '<button class="btn btn-primary" id="chatSend">Kirim</button></div></div>', body => {
      const input = body.querySelector('#chatText');
      input.value = draft || '';
      body.querySelector('#chatSend').addEventListener('click', () => {
        const text = input.value.trim(); if (!text) return;
        input.value = '';
        onSend(text).catch(err => { input.value = text; fail(err); });
      });
    });
  }

  /* ---------- sisi device ---------- */
  let mine = [], all = [];
  const seen = () => Number(localStorage.getItem('ds_chat_seen') || 0);
  const merged = () => mine.concat(all.map(b => ({ ...b, from: 'dev', all: true }))).sort((a, b) => a.at - b.at);
  function refreshDevice() {
    if (isOpen() && view === 'broadcast') paint(all.slice().reverse().map(b => ({ ...b, from: 'dev', all: true })), 'dev');
    if (isOpen() && view === 'device') {
      paint(merged(), 'device');
      localStorage.setItem('ds_chat_seen', String(Date.now()));
    }
    badge(fab, merged().filter(m => m.from === 'dev' && m.at > seen()).length);
  }
  function openDevice() {
    askPermission(); view = 'device';
    openThread('Pesan Developer', async text => send(me, 'device', text, (await app.getDeviceInfo()).label));
    setTimeout(refreshDevice, 50);
  }
  watch(db.collection('chats').doc(me).collection('messages').orderBy('at', 'desc').limit(100),
    l => { mine = l; refreshDevice(); }, m => { if (m.from === 'dev') notify('Pesan baru dari developer'); });
  watch(db.collection('broadcasts').orderBy('at', 'desc').limit(30),
    l => { all = l; refreshDevice(); }, () => notify('Pengumuman baru dari developer'));

  /* ---------- sisi developer ---------- */
  let chats = [], stops = [], stopThread = null;
  const unread = c => c.lastFrom === 'device' && c.lastAt > (c.devReadAt || 0);
  const name = c => ((app._devNick || {})[c.deviceId] || c.deviceLabel || c.deviceId);
  const row = (id, title, sub, cls) => '<button class="chat-row ' + (cls || '') + '" data-id="' + esc(id) + '"><b>'
    + esc(title) + '</b><small>' + esc(sub) + '</small></button>';

  function paintInbox() {
    badge(devBtn, chats.filter(unread).length);
    const list = $('chatInbox'); if (!list || view !== 'inbox') return;
    list.innerHTML = row('*', 'Kirim ke semua device', 'Pengumuman')
      + row('+', 'Pesan ke device tertentu', 'Pilih dari daftar device')
      + chats.map(c => row(c.deviceId, name(c), (c.lastFrom === 'dev' ? 'Anda: ' : '') + c.lastText + ' (' + time(c.lastAt) + ')', unread(c) ? 'unread' : '')).join('');
  }
  function openList(title, onPick) {
    app.openSheet(title, '<div id="chatRoot"><div class="chat-list" id="chatInbox"></div></div>', body => {
      body.querySelector('#chatInbox').addEventListener('click', e => {
        const b = e.target.closest('.chat-row'); if (b) onPick(b.dataset.id);
      });
    });
  }
  function openInbox() {
    askPermission(); view = 'inbox';
    openList('Pesan Device', id => id === '*' ? openBroadcast() : id === '+' ? openPicker() : openDevThread(id));
    paintInbox();
  }
  async function openPicker() {
    view = 'picker';
    try {
      const list = docs(await db.collection('devices').get()).sort((a, b) => b.lastSeen - a.lastSeen);
      openList('Pilih Device', id => openDevThread(id));
      $('chatInbox').innerHTML = list.map(d => row(d.deviceId, d.nickname || d.deviceLabel || d.deviceId, 'Aktif ' + time(d.lastSeen))).join('');
    } catch (e) { fail(e); }
  }
  function openDevThread(id, draft) {
    if (stopThread) stopThread();
    view = id;
    const ref = db.collection('chats').doc(id);
    openThread(name(chats.find(c => c.deviceId === id) || { deviceId: id }), text => send(id, 'dev', text), draft);
    stopThread = ref.collection('messages').orderBy('at', 'desc').limit(100).onSnapshot(s => {
      if (!isOpen() || view !== id) return;
      paint(docs(s).reverse(), 'dev');
      const c = chats.find(x => x.deviceId === id);
      if (c && unread(c)) ref.set({ devReadAt: Date.now() }, { merge: true }).catch(fail);
    }, fail);
  }
  function openBroadcast() {
    view = 'broadcast';
    openThread('Semua Device', text => db.collection('broadcasts').add({ text, at: Date.now() }));
    paint(all.slice().reverse().map(b => ({ ...b, from: 'dev', all: true })), 'dev');
  }

  auth.onAuthStateChanged(user => {
    stops.concat(stopThread || []).forEach(stop => stop());
    stops = []; stopThread = null; chats = []; paintInbox();
    if (user) stops.push(watch(db.collection('chats').orderBy('lastAt', 'desc').limit(100),
      l => { chats = l; paintInbox(); },
      c => { if (unread(c)) notify('Balasan dari ' + name(c)); }));
  });

  /* ---------- tombol pesan di log outspec ---------- */
  const logArea = $('devLogListArea');
  new MutationObserver(() => {
    logArea.querySelectorAll('.dev-log-card').forEach(card => {
      const block = card.querySelector('.dev-log-block');
      if (!block || !card.querySelector('.dev-log-status.fail') || card.querySelector('.dev-log-send')) return;
      const b = document.createElement('button');
      b.className = 'btn btn-primary dev-log-send'; b.textContent = 'Kirim pesan ke device';
      b.addEventListener('click', () => {
        const when = card.querySelector('.dev-log-time').textContent;
        const profile = card.querySelector('.dev-log-row .v').textContent;
        openDevThread(block.dataset.deviceId, 'Hasil ' + profile + ' (' + when + ') di luar standar. Mohon dicek dan balas tindakan yang dilakukan.');
      });
      card.appendChild(b);
    });
  }).observe(logArea, { childList: true });
});
