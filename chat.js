/* Chat & notifikasi developer <-> device */
document.addEventListener('DOMContentLoaded', () => {
  const app = window.__app, db = window.firebaseDb, auth = window.firebaseAuth;
  if (!app || !db || !auth) return;
  const me = app.getDeviceId();
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  const css = document.createElement('style');
  css.textContent = `
  .chat-btn{position:relative}
  .app-picker-icon .chat-badge{display:none!important}
  .chat-badge{position:absolute;top:5px;right:5px;min-width:18px;height:18px;padding:0 5px;border-radius:10px;background:var(--red);color:#fff;font-family:inherit;font-size:11px;font-weight:700;line-height:18px;display:none}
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
  .dev-log-send{margin-top:8px}
  .chat-sheet:has(#chatThread){max-height:94dvh}
  #chatThread .chat-log{height:calc(90dvh - 220px);min-height:160px;padding:8px 2px}
  .chat-log>:first-child{margin-top:auto}
  .chat-day{align-self:center;font-size:12px;color:var(--label-2);padding:3px 10px;border-radius:10px;background:var(--well)}
  #chatThread .chat-msg{flex:none;border-bottom-left-radius:5px}
  #chatThread .chat-msg.mine{border-bottom-left-radius:18px;border-bottom-right-radius:5px}
  #chatThread .chat-msg small{text-align:right}
  #chatThread .chat-form{align-items:flex-end;padding-bottom:6px}
  #chatThread textarea{height:46px;border-radius:23px;padding:12px 16px}
  #chatThread #chatSend{width:46px;height:46px;min-height:0;padding:0;border-radius:50%;display:grid;place-items:center}
  #chatSend svg{width:21px;height:21px}
  .chat-note{position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top) + 10px);width:calc(100% - 24px);max-width:456px;z-index:480;padding:14px;border-radius:22px;background:var(--bg-elev);color:var(--label);box-shadow:var(--shadow-pop);display:none}
  .chat-note p{margin:4px 0 10px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:30vh;overflow-y:auto}
  .chat-note div,.chat-dur{display:flex;gap:8px}
  .chat-dur{margin-top:10px;align-items:center}
  .chat-dur input,.chat-dur select{border:0;border-radius:12px;padding:8px 10px;background:var(--well);color:var(--label);font-family:inherit;font-size:16px}
  .chat-dur input{width:80px}`;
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
  // Chat digabung ke tombol menu aplikasi; angka notifikasi muncul di tombol itu
  const fab = $('appMenuBtn');
  fab.classList.add('chat-btn');
  fab.insertAdjacentHTML('beforeend', '<span class="chat-badge"></span>');
  const picker = app.openAppPicker.bind(app);
  app.openAppPicker = () => {
    picker();
    const list = app.dom.sheetBody.querySelector('.app-picker-options');
    if (!list || !mine.length) return;
    const n = mine.filter(m => m.from === 'dev' && m.at > seen()).length;
    const item = document.createElement('button');
    item.className = 'app-picker-btn';
    item.innerHTML = '<span class="app-picker-icon" style="background:var(--accent);color:#fff">' + BELL + '</span><span class="app-picker-text"><span class="app-picker-title">Chat Developer</span>'
      + '<span class="app-picker-desc">' + (n ? n + ' pesan baru' : 'Buka percakapan') + '</span></span>';
    item.addEventListener('click', () => openDevice());
    list.prepend(item);
  };
  const note = document.createElement('div');
  note.className = 'chat-note'; note.setAttribute('role', 'alert');
  note.innerHTML = '<b></b><p></p><div><button class="btn btn-primary">Balas</button><button class="btn">Tutup</button></div>';
  document.body.appendChild(note);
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
  const bubbles = (list, mineFrom) => {
    let day = '';
    return list.map(m => {
      const d = new Date(m.at), label = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
      const sep = label === day ? '' : '<div class="chat-day">' + label + '</div>';
      day = label;
      return sep + '<div class="chat-msg' + (m.from === mineFrom ? ' mine' : '') + '">' + esc(m.text)
        + '<small>' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + '</small></div>';
    }).join('') || '<div class="empty-state"><p>Belum ada pesan.</p></div>';
  };
  const paint = (list, mineFrom) => {
    const log = $('chatLog'); if (!log) return;
    log.innerHTML = bubbles(list, mineFrom); log.scrollTop = log.scrollHeight;
  };
  function openThread(title, onSend, draft) {
    app.dom.sheet.classList.add('chat-sheet');
    app.openSheet(title, '<div id="chatRoot"><div id="chatThread"><div class="chat-log" id="chatLog"></div><div class="chat-form">'
      + '<textarea id="chatText" rows="1" maxlength="500" placeholder="Tulis pesan"></textarea>'
      + '<button class="btn btn-primary" id="chatSend" aria-label="Kirim"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 20.5 22 12 3 3.500v6.600L15 12 3 13.900z"/></svg></button></div></div></div>', body => {
      const input = body.querySelector('#chatText');
      const submit = () => {
        const text = input.value.trim(); if (!text) return;
        input.value = '';
        onSend(text).catch(err => { input.value = text; fail(err); });
        input.focus();
      };
      input.value = draft || '';
      body.querySelector('#chatSend').addEventListener('click', submit);
      input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
    });
    app.dom.sheet.classList.add('show'); // agar pesan pertama langsung tergambar
  }

  /* ---------- sisi device ---------- */
  let mine = [], all = [], current = null;
  const seen = () => Number(localStorage.getItem('ds_chat_seen') || 0);
  const closed = () => JSON.parse(localStorage.getItem('ds_chat_closed') || '[]');
  const active = () => all.filter(b => b.expiresAt > Date.now());
  const sorted = () => mine.slice().sort((a, b) => a.at - b.at);
  function refreshDevice() {
    if (isOpen() && view === 'device') {
      paint(sorted(), 'device');
      localStorage.setItem('ds_chat_seen', String(Date.now()));
    }
    const fresh = sorted().filter(m => m.from === 'dev' && m.at > seen());
    badge(fab, fresh.length);
    // Pesan pribadi didahulukan, lalu pengumuman yang masih berlaku
    const b = active().find(x => !closed().includes(x.id));
    current = fresh.length ? { text: fresh[fresh.length - 1].text } : b || null;
    note.style.display = current ? 'block' : 'none';
    if (!current) return;
    note.querySelector('b').textContent = current.id ? 'Pengumuman developer' : 'Pesan dari developer';
    note.querySelector('p').textContent = current.text;
  }
  function dismiss(n) {
    if (n.id) localStorage.setItem('ds_chat_closed', JSON.stringify(closed().concat(n.id).slice(-50)));
    else localStorage.setItem('ds_chat_seen', String(Date.now()));
    refreshDevice();
  }
  function openDevice(announcement) {
    askPermission(); view = 'device';
    openThread('Developer', async text => {
      const reply = announcement ? '[Balasan pengumuman] ' + text : text;
      await send(me, 'device', reply, (await app.getDeviceInfo()).label);
    });
    if (announcement) {
      $('chatText').maxLength = 470;
      $('chatText').placeholder = 'Balas: ' + announcement.slice(0, 60);
    }
    setTimeout(refreshDevice, 50);
  }
  const [replyBtn, closeBtn] = note.querySelectorAll('button');
  replyBtn.addEventListener('click', () => {
    const n = current; dismiss(n); openDevice(n.id ? n.text : null);
  });
  closeBtn.addEventListener('click', () => dismiss(current));
  watch(db.collection('chats').doc(me).collection('messages').orderBy('at', 'desc').limit(100),
    l => { mine = l; refreshDevice(); }, m => { if (m.from === 'dev' && !(isOpen() && view === 'device')) notify('Pesan baru dari developer'); });
  db.collection('broadcasts').orderBy('at', 'desc').limit(30).onSnapshot(s2 => {
    all = s2.docs.map(d => ({ ...d.data(), id: d.id }));
    refreshDevice(); paintActive();
  }, fail);
  setInterval(() => { refreshDevice(); paintActive(); }, 15000); // hilangkan yang kedaluwarsa

  /* ---------- sisi developer ---------- */
  let chats = [], stops = [], stopThread = null;
  const unread = c => c.lastFrom === 'device' && c.lastAt > (c.devReadAt || 0);
  const name = c => ((app._devNick || {})[c.deviceId] || c.deviceLabel || c.deviceId);
  const row = (id, title, sub, cls) => '<button class="chat-row ' + (cls || '') + '" data-id="' + esc(id) + '"><b>'
    + esc(title) + '</b><small>' + esc(sub) + '</small></button>';

  function paintInbox() {
    badge(devBtn, chats.filter(unread).length);
    const list = $('chatInbox'); if (!list || view !== 'inbox') return;
    list.innerHTML = row('*', 'Notifikasi semua device', 'Dengan batas waktu')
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
  function openDevThread(id, draft, title) {
    if (stopThread) stopThread();
    view = id;
    const ref = db.collection('chats').doc(id);
    openThread(title || name(chats.find(c => c.deviceId === id) || { deviceId: id }), text => send(id, 'dev', text), draft);
    stopThread = ref.collection('messages').orderBy('at', 'desc').limit(100).onSnapshot(s => {
      if (!isOpen() || view !== id) return;
      paint(docs(s).reverse(), 'dev');
      const c = chats.find(x => x.deviceId === id);
      if (c && unread(c)) ref.set({ devReadAt: Date.now() }, { merge: true }).catch(fail);
    }, fail);
  }
  function paintActive() {
    const list = $('chatActive'); if (!list) return;
    list.innerHTML = active().map(b => row(b.id, b.text, 'Berlaku sampai ' + time(b.expiresAt) + '. Ketuk untuk menghentikan.')).join('')
      || '<div class="empty-state"><p>Tidak ada notifikasi aktif.</p></div>';
  }
  function openBroadcast() {
    view = 'broadcast';
    app.openSheet('Notifikasi Semua Device', '<div id="chatRoot"><div class="chat-form"><textarea id="chatText" rows="3" maxlength="300" placeholder="Isi notifikasi"></textarea></div>'
      + '<div class="chat-dur">Berlaku <input id="chatDur" type="number" min="1" value="1" inputmode="numeric">'
      + '<select id="chatUnit"><option value="1">menit</option><option value="60" selected>jam</option><option value="1440">hari</option></select></div>'
      + '<button class="btn btn-primary" id="chatSend" style="margin:12px 0">Kirim notifikasi</button>'
      + '<div class="chat-list" id="chatActive" style="max-height:30vh"></div></div>', body => {
      body.querySelector('#chatSend').addEventListener('click', () => {
        const input = body.querySelector('#chatText'), text = input.value.trim();
        const minutes = Number(body.querySelector('#chatDur').value) * Number(body.querySelector('#chatUnit').value);
        if (!text || !(minutes > 0)) return app.showToast('Isi pesan dan durasi.');
        const at = Date.now();
        input.value = '';
        db.collection('broadcasts').add({ text, at, expiresAt: at + minutes * 60000 }).catch(fail);
        app.showToast('Notifikasi dikirim', 'ok');
      });
      body.querySelector('#chatActive').addEventListener('click', e => {
        const b = e.target.closest('.chat-row');
        if (b) db.collection('broadcasts').doc(b.dataset.id).delete().catch(fail);
      });
    });
    paintActive();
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
      if (!block || card.querySelector('.dev-log-send')) return;
      const b = document.createElement('button');
      b.className = 'btn btn-primary dev-log-send'; b.textContent = 'Chat device ini';
      b.addEventListener('click', () => {
        const when = card.querySelector('.dev-log-time').textContent;
        const profile = card.querySelector('.dev-log-row .v').textContent;
        const out = card.querySelector('.dev-log-status.fail');
        openDevThread(block.dataset.deviceId, out ? 'Hasil ' + profile + ' (' + when + ') di luar standar. Mohon dicek.' : '', card.querySelector('.dev-log-device').textContent);
      });
      card.appendChild(b);
    });
  }).observe(logArea, { childList: true });
});
