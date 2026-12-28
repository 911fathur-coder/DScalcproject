/* Chat & notifikasi developer <-> device */
document.addEventListener('DOMContentLoaded', () => {
  const app = window.__app, db = window.firebaseDb, auth = window.firebaseAuth;
  if (!app || !db || !auth) return;
  const me = app.getDeviceId();
  // HP milik developer: cukup login sekali, sesi tetap tersimpan
  const OWNER_ID = 'dev_mnu3oebjmr7d01j0';
  const isOwner = me === OWNER_ID;
  let signedIn = false, fails = [], changes = [], ownerAlert = null, tab = 'chat';
  const ownerOn = () => isOwner && signedIn;
  const seenAt = key => Number(localStorage.getItem('ds_seen_' + key) || 0);
  const newFails = () => fails.filter(l => l.timestamp > seenAt('outspec'));
  const newChanges = () => changes.filter(c => c.at > seenAt('standar'));
  if (isOwner) {
    // Menutup panel tidak logout di HP ini
    const closePanel = app.closeDevPanel.bind(app);
    app.closeDevPanel = () => signedIn ? app.dom.devPanel.classList.remove('show') : closePanel();
  }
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
  .chat-tabs{display:flex;gap:6px;margin-bottom:10px}
  .chat-tabs button{flex:1;border:0;border-radius:14px;padding:9px 4px;background:var(--well);color:var(--label);font-family:inherit;font-weight:700;font-size:13px}
  .chat-tabs button.on{background:var(--accent);color:#1A1000}
  .chat-tabs i{font-style:normal;display:inline-block;margin-left:5px;min-width:17px;border-radius:9px;background:var(--red);color:#fff;font-size:11px;line-height:17px}
  .chat-btn.has-new{animation:heartBtn 1.5s ease-in-out infinite}
  .app-picker-btn.chat-pulse{animation:heartCard 1.5s ease-in-out infinite}
  /* dua ketukan lalu jeda, seperti detak jantung */
  @keyframes heartBtn{0%,56%,100%{scale:1;box-shadow:var(--shadow-key),0 0 0 0 rgba(240,70,60,0)}
    10%{scale:1.11;box-shadow:var(--shadow-key),0 0 0 3px rgba(240,70,60,.45)}
    20%{scale:1;box-shadow:var(--shadow-key),0 0 0 5px rgba(240,70,60,.24)}
    30%{scale:1.08;box-shadow:var(--shadow-key),0 0 0 8px rgba(240,70,60,.16)}
    55%{scale:1;box-shadow:var(--shadow-key),0 0 0 14px rgba(240,70,60,0)}}
  @keyframes heartCard{0%,56%,100%{scale:1;box-shadow:var(--shadow-key),0 0 0 0 rgba(240,70,60,0)}
    10%{scale:1.04;box-shadow:var(--shadow-key),0 0 0 3px rgba(240,70,60,.4)}
    20%{scale:1;box-shadow:var(--shadow-key),0 0 0 5px rgba(240,70,60,.22)}
    30%{scale:1.03;box-shadow:var(--shadow-key),0 0 0 7px rgba(240,70,60,.15)}
    55%{scale:1;box-shadow:var(--shadow-key),0 0 0 12px rgba(240,70,60,0)}}
  @media (prefers-reduced-motion:reduce){.chat-btn.has-new,.app-picker-btn.chat-pulse{animation:none;box-shadow:0 0 0 3px var(--red)}}
  #chatThread .chat-msg.mine[data-id]{cursor:pointer}
  .chat-msg.gone{font-style:italic;opacity:.6}
  .chat-undo,.chat-del,.chat-wipe{border:0;border-radius:14px;padding:7px 14px;background:var(--well);color:var(--red);font-family:inherit;font-weight:700;font-size:13px}
  .chat-undo{align-self:flex-end;flex:none}
  .chat-wipe{display:block;margin:0 auto 6px}
  .chat-item{display:flex;gap:6px;align-items:stretch;margin-bottom:8px}
  .chat-item .chat-row{margin:0;flex:1;min-width:0}
  .chat-dur{display:flex;gap:8px}
  .chat-note{position:fixed;left:10px;right:10px;margin:0 auto;max-width:440px;top:calc(env(safe-area-inset-top) + 8px);z-index:480;padding:14px 14px 8px;border-radius:30px;color:var(--label);
    background:color-mix(in srgb,var(--bg-elev) 86%,transparent);backdrop-filter:blur(28px) saturate(1.7);-webkit-backdrop-filter:blur(28px) saturate(1.7);
    box-shadow:0 18px 44px rgba(0,0,0,.2),inset 0 0 0 1px rgba(255,255,255,.14);transform-origin:50% 0;touch-action:none;
    opacity:0;visibility:hidden;transform:translateY(-24px) scale(.36,.28);
    transition:transform .36s cubic-bezier(.4,0,.2,1),opacity .24s ease .08s,visibility 0s .36s}
  .chat-note.show{opacity:1;visibility:visible;transform:none;transition:transform .62s cubic-bezier(.22,1.28,.36,1),opacity .18s ease,visibility 0s}
  .chat-note>*{opacity:0;transform:translateY(-6px);transition:opacity .15s,transform .15s}
  .chat-note.show>*{opacity:1;transform:none;transition:opacity .3s ease .16s,transform .45s cubic-bezier(.22,1,.36,1) .16s}
  .chat-head{display:flex;gap:12px;align-items:flex-start}
  .chat-ico{flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:var(--accent);color:#fff}
  .chat-ico svg{width:23px;height:23px}
  .chat-note.show .chat-ico{animation:chatRing .9s ease-out .35s 2}
  @keyframes chatRing{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--accent) 60%,transparent)}100%{box-shadow:0 0 0 11px transparent}}
  .chat-body{flex:1;min-width:0}
  .chat-body b{display:block;font-size:15px}
  .chat-body p{margin:2px 0 0;font-size:14px;line-height:1.4;color:var(--label-2);overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .chat-actions{display:flex;gap:8px;margin-top:12px}
  .chat-note .chat-actions button{flex:1;width:auto;height:40px;min-height:0;margin:0;padding:0;border-radius:20px;box-shadow:none;font-size:14px}
  .chat-note .chat-actions button:not(.btn-primary){background:var(--well);color:var(--label)}
  .chat-grab{width:36px;height:4px;margin:9px auto 0;border-radius:2px;background:var(--label-3)}
  @media (prefers-reduced-motion:reduce){.chat-note,.chat-note.show{transform:none;transition:opacity .2s,visibility 0s}.chat-note>*{transform:none}.chat-note.show .chat-ico{animation:none}}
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
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const spring = (el, frames, duration) => {
    if (el.animate && !calm.matches) el.animate(frames, { duration, easing: 'cubic-bezier(.22,1,.36,1)' });
  };
  // Sentuhan halus untuk tombol & input di seluruh aplikasi (tanpa mengubah gaya aslinya)
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('button, input, textarea, select');
    if (el && !el.disabled && !el.classList.contains('has-new') && !el.classList.contains('chat-pulse'))
      spring(el, [{ scale: 1 }, { scale: .95, offset: .3 }, { scale: 1 }], 380);
  }, { passive: true });
  const badge = (btn, n) => {
    const el = btn.querySelector('.chat-badge');
    const text = n > 9 ? '9+' : String(n), changed = n && el.textContent !== text;
    el.textContent = text; el.style.display = n ? 'block' : 'none';
    btn.classList.toggle('has-new', !!n);
    if (changed) spring(el, [{ scale: 0 }, { scale: 1.25 }, { scale: 1 }], 420);
  };
  // Chat digabung ke tombol menu aplikasi; angka notifikasi muncul di tombol itu
  const fab = $('appMenuBtn');
  fab.classList.add('chat-btn');
  fab.insertAdjacentHTML('beforeend', '<span class="chat-badge"></span>');
  const picker = app.openAppPicker.bind(app);
  app.openAppPicker = () => {
    picker();
    const list = app.dom.sheetBody.querySelector('.app-picker-options');
    if (!list) return;
    const n = ownerOn() ? ownerCount() : unreadCount();
    const item = document.createElement('button');
    item.className = 'app-picker-btn' + (n ? ' chat-pulse' : '');
    item.innerHTML = '<span class="app-picker-icon" style="background:var(--accent);color:#fff">' + BELL + '</span><span class="app-picker-text"><span class="app-picker-title">' + (ownerOn() ? 'Inbox Developer' : 'Chat Developer') + '</span>'
      + '<span class="app-picker-desc">' + (!n ? 'Buka percakapan' : ownerOn() ? [[chats.filter(unread).length, 'chat'], [newFails().length, 'outspec'], [newChanges().length, 'standar']].filter(x => x[0]).map(x => x[0] + ' ' + x[1]).join(', ') : n + ' pesan baru') + '</span></span>';
    item.addEventListener('click', () => ownerOn() ? openInbox() : openDevice());
    list.prepend(item);
  };
  const note = document.createElement('div');
  note.className = 'chat-note'; note.setAttribute('role', 'alert');
  note.innerHTML = '<div class="chat-head"><span class="chat-ico">' + BELL + '</span><div class="chat-body"><b></b><p></p></div></div>'
    + '<div class="chat-actions"><button class="btn">Tutup</button><button class="btn btn-primary">Balas</button></div><div class="chat-grab"></div>';
  note.querySelector('.chat-badge').remove();
  document.body.appendChild(note);
  const devBtn = makeBtn('icon-btn', 'Pesan device', () => openInbox());
  document.querySelector('.dev-header-actions').prepend(devBtn);

  const time = t => new Date(t).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
  const docs = snap => snap.docs.map(d => ({ ...d.data(), id: d.id }));
  const fail = err => { console.error('Chat:', err); app.showToast('Pesan gagal. Cek koneksi & Firestore Rules.'); };

  function notify(text, toast) {
    if (toast) app.showToast(text, 'ok'); else if (navigator.vibrate) navigator.vibrate(15);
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
  // Tanda dibaca: tiap sisi menyimpan waktu pesan lawan yang terakhir dilihat
  let readAt = 0;
  const marked = {};
  const receipt = id => db.collection('receipts').doc(id);
  function markRead(id, side, list) {
    const at = Math.max(0, ...list.filter(m => m.from !== side && !m.all).map(m => m.at));
    const key = id + side;
    if (!at || document.hidden || marked[key] >= at) return;
    marked[key] = at;
    receipt(id).set({ [side + 'Read']: at }, { merge: true }).catch(err => { delete marked[key]; console.error('Receipt:', err); });
  }
  const bubbles = (list, mineFrom) => {
    let day = '';
    return list.map(m => {
      const d = new Date(m.at), label = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
      const sep = label === day ? '' : '<div class="chat-day">' + label + '</div>';
      day = label;
      return sep + '<div class="chat-msg' + (m.from === mineFrom ? ' mine' : '') + (m.deleted ? ' gone' : '') + '"'
        + (m.from === mineFrom && m.id && !m.deleted && !m.all ? ' data-id="' + esc(m.id) + '"' : '') + '>' + (m.deleted ? 'Pesan ditarik' : esc(m.text))
        + '<small>' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        + (m.from === mineFrom && !m.all && !m.deleted ? (m.at <= readAt ? ' · ✓✓ Dibaca' : ' · ✓ Terkirim') : '') + '</small></div>';
    }).join('') || '<div class="empty-state"><p>Belum ada pesan.</p></div>';
  };
  let shown = [];
  // Tekan dua kali: tombol pertama meminta konfirmasi
  const sure = btn => {
    if (btn.dataset.armed) return true;
    const label = btn.textContent;
    btn.dataset.armed = '1'; btn.textContent = 'Yakin hapus?';
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = label; }, 3000);
    return false;
  };
  async function retract(msgId) {
    const deviceId = view === 'device' ? me : view, ref = db.collection('chats').doc(deviceId);
    const own = shown.filter(m => !m.all);
    const newest = own.length && own[own.length - 1].id === msgId;
    await ref.collection('messages').doc(msgId).set({ text: '', deleted: true }, { merge: true });
    if (newest) await ref.set({ lastText: 'Pesan ditarik' }, { merge: true });
  }
  function onLogClick(e) {
    const undo = e.target.closest('.chat-undo');
    if (undo) return retract(undo.dataset.id).catch(fail);
    const bubble = e.target.closest('.chat-msg[data-id]'), old = e.currentTarget.querySelector('.chat-undo');
    const same = old && bubble && old.dataset.id === bubble.dataset.id;
    if (old) old.remove();
    if (bubble && !same) bubble.insertAdjacentHTML('afterend', '<button class="chat-undo" data-id="' + esc(bubble.dataset.id) + '">Tarik pesan</button>');
  }
  async function wipeChat(id) {
    const ref = db.collection('chats').doc(id);
    const all = await ref.collection('messages').get();
    for (let i = 0; i < all.docs.length; i += 400) {
      const batch = db.batch();
      all.docs.slice(i, i + 400).forEach(d => batch.delete(ref.collection('messages').doc(d.id)));
      await batch.commit();
    }
    await ref.delete();
    await receipt(id).delete();
  }
  const paint = (list, mineFrom) => {
    const log = $('chatLog'); if (!log) return;
    shown = list;
    const before = log.querySelectorAll('.chat-msg').length;
    log.innerHTML = bubbles(list, mineFrom);
    if (before) [...log.querySelectorAll('.chat-msg')].slice(before).forEach(m =>
      spring(m, [{ opacity: 0, translate: '0 14px', scale: .92 }, { opacity: 1, translate: '0 0', scale: 1 }], 420));
    log.scrollTo({ top: log.scrollHeight, behavior: before && !calm.matches ? 'smooth' : 'auto' });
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
      body.querySelector('#chatLog').addEventListener('click', onLogClick);
      body.querySelector('#chatSend').addEventListener('click', submit);
      input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
    });
    app.dom.sheet.classList.add('show'); // agar pesan pertama langsung tergambar
  }

  /* ---------- sisi device ---------- */
  let mine = [], all = [], current = null, myRead = 0;
  const seen = () => Number(localStorage.getItem('ds_chat_seen') || 0);
  const closed = () => JSON.parse(localStorage.getItem('ds_chat_closed') || '[]');
  const active = () => all.filter(b => b.expiresAt > Date.now());
  const sorted = () => mine.slice().sort((a, b) => a.at - b.at);
  const popped = () => Number(localStorage.getItem('ds_chat_popup') || 0);
  const newDev = () => sorted().filter(m => m.from === 'dev' && !m.deleted && m.at > seen());
  // Pengumuman yang sudah ditutup tetap dihitung belum dibaca sampai chat dibuka
  const unreadCount = () => newDev().length + all.filter(b => closed().includes(b.id) && b.at > seen()).length;
  const thread = () => mine.concat(all.filter(b => b.expiresAt > Date.now() || closed().includes(b.id))
    .map(b => ({ from: 'dev', at: b.at, all: true, text: 'Pengumuman: ' + b.text }))).sort((a, b) => a.at - b.at);
  const close = id => { if (!closed().includes(id)) localStorage.setItem('ds_chat_closed', JSON.stringify(closed().concat(id).slice(-50))); };
  function refreshDevice() {
    if (isOpen() && view === 'device') {
      const list = thread();
      paint(list, 'device');
      markRead(me, 'device', mine);
      active().forEach(b => close(b.id));
      localStorage.setItem('ds_chat_seen', String(Math.max(Date.now(), ...list.map(m => m.at))));
    }
    badge(fab, ownerOn() ? ownerCount() : unreadCount());
    // Pesan pribadi didahulukan, lalu pengumuman yang masih berlaku
    const fresh = newDev().filter(m => m.at > popped());
    const b = active().find(x => !closed().includes(x.id));
    current = (ownerOn() && ownerAlert) || (fresh.length ? { text: fresh[fresh.length - 1].text, at: fresh[fresh.length - 1].at } : b || null);
    note.classList.toggle('show', !!current);
    if (!current) return;
    replyBtn.textContent = current.owner ? 'Buka' : 'Balas';
    note.querySelector('b').textContent = current.owner ? current.title : current.id ? 'Pengumuman developer' : 'Pesan dari developer';
    note.querySelector('p').textContent = current.text;
  }
  // Menutup popup tidak menandai pesan sebagai dibaca
  function dismiss(n) {
    if (n.owner) ownerAlert = null;
    else if (n.id) close(n.id);
    else localStorage.setItem('ds_chat_popup', String(n.at));
    refreshDevice();
  }
  function openDevice(announcement) {
    askPermission(); view = 'device'; readAt = myRead;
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
  const [closeBtn, replyBtn] = note.querySelectorAll('button');
  // Geser ke atas untuk menutup
  let startY = null, moved = 0;
  const release = () => {
    if (startY === null) return;
    startY = null; note.style.transform = note.style.transition = '';
    if (moved < -45 && current) dismiss(current);
  };
  note.addEventListener('pointerdown', e => { if (!e.target.closest('button')) { startY = e.clientY; moved = 0; note.setPointerCapture(e.pointerId); } });
  note.addEventListener('pointermove', e => {
    if (startY === null) return;
    moved = Math.min(0, e.clientY - startY);
    note.style.transition = 'none'; note.style.transform = 'translateY(' + moved + 'px)';
  });
  note.addEventListener('pointerup', release);
  note.addEventListener('pointercancel', release);
  replyBtn.addEventListener('click', () => {
    const n = current; dismiss(n); if (n.owner) return openInbox(n.tab); openDevice(n.id ? n.text : null);
  });
  closeBtn.addEventListener('click', () => dismiss(current));
  receipt(me).onSnapshot(d => { if (view === 'device') readAt = (d.data() || {}).devRead || 0; myRead = (d.data() || {}).devRead || 0; refreshDevice(); }, err => console.error('Receipt:', err));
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

  const hidden = () => JSON.parse(localStorage.getItem('ds_hidden_logs') || '[]');
  // Outspec hanya disembunyikan (data log asli tetap ada); catatan standar benar-benar dihapus
  function removeNotes(items) {
    if (tab === 'outspec') {
      localStorage.setItem('ds_hidden_logs', JSON.stringify(hidden().concat(items.map(l => l.id)).slice(-300)));
      fails = fails.filter(l => !items.includes(l));
    } else {
      items.forEach(c => db.collection('standard_changes').doc(c.id).delete().catch(fail));
      changes = changes.filter(c => !items.includes(c));
    }
    paintInbox();
  }
  const noteRows = (items, render) => items.map((x, i) => '<div class="chat-item">' + render(x, i)
    + '<button class="chat-del" data-del="' + i + '">Hapus</button></div>').join('')
    + '<button class="chat-wipe" data-del="all">Hapus semua</button>';
  const ownerCount = () => chats.filter(unread).length + newFails().length + newChanges().length;
  const alertOwner = (where, title, text) => {
    ownerAlert = { owner: true, tab: where, title, text }; refreshDevice(); notify(title + ': ' + text);
  };
  const logName = l => (app._devNick || {})[l.deviceId] || l.deviceLabel || l.deviceId;
  const empty = text => '<div class="empty-state"><p>' + text + '</p></div>';

  function markSeen() {
    const items = tab === 'outspec' ? fails.map(l => l.timestamp) : tab === 'standar' ? changes.map(c => c.at) : null;
    if (items) localStorage.setItem('ds_seen_' + tab, String(Math.max(Date.now(), ...items)));
    if (ownerAlert && ownerAlert.tab === tab) ownerAlert = null;
  }
  function paintInbox() {
    const list = view === 'inbox' && isOpen() ? $('chatInbox') : null;
    if (list) markSeen();
    const counts = [chats.filter(unread).length, newFails().length, newChanges().length];
    badge(devBtn, counts[0] + counts[1] + counts[2]);
    if (isOwner) refreshDevice();
    if (!list) return;
    $('chatTabs').innerHTML = [['chat', 'Chat'], ['outspec', 'Outspec'], ['standar', 'Standar']].map(([id, label], i) =>
      '<button data-tab="' + id + '" class="' + (tab === id ? 'on' : '') + '">' + label + (counts[i] ? '<i>' + counts[i] + '</i>' : '') + '</button>').join('');
    if (tab === 'outspec') {
      list.innerHTML = fails.length ? noteRows(fails, (l, i) => row(i, logName(l), (l.profileName || 'Double Seam') + ' (' + time(l.timestamp) + ')')) : empty('Belum ada outspec.');
    } else if (tab === 'standar') {
      list.innerHTML = changes.length ? noteRows(changes, (c, i) => row(i, logName(c) + ': ' + c.profileName, c.summary + ' (' + time(c.at) + ')')) : empty('Belum ada perubahan standar.');
    } else {
      list.innerHTML = row('*', 'Notifikasi semua device', 'Dengan batas waktu')
        + row('+', 'Pesan ke device tertentu', 'Pilih dari daftar device')
        + chats.map(c => row(c.deviceId, name(c), (c.lastFrom === 'dev' ? 'Anda: ' : '') + c.lastText + ' (' + time(c.lastAt) + ')', unread(c) ? 'unread' : '')).join('')
        + (ownerOn() ? row('logout', 'Keluar akun developer', 'Notifikasi developer di HP ini berhenti') : '');
    }
  }
  function openList(title, onPick) {
    app.openSheet(title, '<div id="chatRoot"><div class="chat-tabs" id="chatTabs"></div><div class="chat-list" id="chatInbox"></div></div>', body => {
      body.querySelector('#chatInbox').addEventListener('click', e => {
        const del = e.target.closest('[data-del]');
        if (del) {
          const items = tab === 'outspec' ? fails : changes, i = del.dataset.del;
          if (i !== 'all' || sure(del)) removeNotes(i === 'all' ? items.slice() : [items[i]]);
          return;
        }
        const b = e.target.closest('.chat-row'); if (b) onPick(b.dataset.id);
      });
      body.querySelector('#chatTabs').addEventListener('click', e => {
        const b = e.target.closest('button'); if (b) { tab = b.dataset.tab; paintInbox(); }
      });
    });
    app.dom.sheet.classList.add('show');
  }
  function pick(id) {
    if (tab === 'outspec') {
      const l = fails[id];
      return openDevThread(l.deviceId, 'Hasil ' + (l.profileName || 'Double Seam') + ' (' + time(l.timestamp) + ') di luar standar. Mohon dicek.', logName(l));
    }
    if (tab === 'standar') {
      const c = changes[id];
      return openDevThread(c.deviceId, ('Standar "' + c.profileName + '" diubah: ' + c.summary + '. Mohon konfirmasi alasannya.').slice(0, 500), logName(c));
    }
    if (id === 'logout') { app.closeSheet(); return auth.signOut().then(() => app.applyAppLock()); }
    return id === '*' ? openBroadcast() : id === '+' ? openPicker() : openDevThread(id);
  }
  function openInbox(where) {
    askPermission(); view = 'inbox'; tab = typeof where === 'string' ? where : 'chat';
    openList('Inbox Developer', pick);
    paintInbox();
  }
  async function openPicker() {
    view = 'picker';
    try {
      const list = docs(await db.collection('devices').get()).sort((a, b) => b.lastSeen - a.lastSeen);
      openList('Pilih Device', id => openDevThread(id));
      $('chatTabs').remove();
      tab = 'chat';
      $('chatInbox').innerHTML = list.map(d => row(d.deviceId, d.nickname || d.deviceLabel || d.deviceId, 'Aktif ' + time(d.lastSeen))).join('');
    } catch (e) { fail(e); }
  }
  function openDevThread(id, draft, title) {
    if (stopThread) stopThread();
    view = id;
    const ref = db.collection('chats').doc(id);
    openThread(title || name(chats.find(c => c.deviceId === id) || { deviceId: id }), text => send(id, 'dev', text), draft);
    $('chatLog').insertAdjacentHTML('beforebegin', '<button class="chat-wipe" id="chatWipe">Hapus percakapan</button>');
    $('chatWipe').addEventListener('click', e => {
      if (!sure(e.currentTarget)) return;
      wipeChat(id).then(() => { app.showToast('Percakapan dihapus', 'ok'); openInbox(); }).catch(fail);
    });
    let list = [];
    readAt = 0;
    const show = () => {
      if (!isOpen() || view !== id) return;
      paint(list, 'dev');
      markRead(id, 'dev', list);
      const c = chats.find(x => x.deviceId === id);
      if (c && unread(c)) ref.set({ devReadAt: Date.now() }, { merge: true }).catch(fail);
    };
    const stopMessages = ref.collection('messages').orderBy('at', 'desc').limit(100)
      .onSnapshot(s2 => { list = docs(s2).reverse(); show(); }, fail);
    const stopReceipt = receipt(id).onSnapshot(d => {
      if (view !== id) return;
      readAt = (d.data() || {}).deviceRead || 0; show();
    }, err => console.error('Receipt:', err));
    stopThread = () => { stopMessages(); stopReceipt(); };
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

  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDevice(); });

  auth.onAuthStateChanged(user => {
    stops.concat(stopThread || []).forEach(stop => stop());
    stops = []; stopThread = null; chats = []; fails = []; changes = []; ownerAlert = null; signedIn = !!user; paintInbox();
    if (!user) return;
    ['outspec', 'standar'].forEach(k => { if (!seenAt(k)) localStorage.setItem('ds_seen_' + k, String(Date.now())); });
    stops.push(watch(db.collection('chats').orderBy('lastAt', 'desc').limit(100),
      l => { chats = l; paintInbox(); },
      c => {
        if (!unread(c)) return;
        if (isOwner) alertOwner('chat', 'Pesan dari ' + name(c), c.lastText);
        else notify('Balasan dari ' + name(c), true);
      }));
    stops.push(watch(db.collection('activity_logs').orderBy('timestamp', 'desc').limit(50),
      l => { fails = l.filter(x => x.overallStatus === 'fail' && x.deviceId !== me && !hidden().includes(x.id)); paintInbox(); },
      l => { if (isOwner && l.overallStatus === 'fail' && l.deviceId !== me) alertOwner('outspec', 'Outspec dari ' + logName(l), l.profileName || 'Cek hasil Double Seam'); }));
    stops.push(watch(db.collection('standard_changes').orderBy('at', 'desc').limit(30),
      l => { changes = l.filter(x => x.deviceId !== me); paintInbox(); },
      c => { if (isOwner && c.deviceId !== me) alertOwner('standar', 'Standar diubah oleh ' + logName(c), c.profileName + ': ' + c.summary); }));
  });

  /* ---------- catat perubahan standar dari device ---------- */
  async function logChange(profileName, summary) {
    try {
      const deviceLabel = (await app.getDeviceInfo()).label;
      await db.collection('standard_changes').add({ deviceId: me, deviceLabel, profileName: String(profileName).slice(0, 80), summary: summary.slice(0, 400), at: Date.now() });
    } catch (e) { console.error('Gagal mencatat perubahan standar:', e); }
  }
  const store = app.storage;
  const update = store.updateStandards.bind(store);
  store.updateStandards = (id, next) => {
    const profile = store.data.profiles[id];
    const before = profile ? JSON.parse(JSON.stringify(profile.standards)) : null;
    update(id, next);
    if (!before) return;
    const val = v => v == null || Number.isNaN(v) ? '-' : v;
    const range = r => val(r && r.min) + ' s/d ' + val(r && r.max);
    const diff = Object.keys(next).filter(k => range(before[k]) !== range(next[k]))
      .map(k => k + ' ' + range(before[k]) + ' jadi ' + range(next[k]));
    if (diff.length) logChange(profile.name, diff.join('; '));
  };
  const add = store.addProfile.bind(store);
  store.addProfile = n => { const id = add(n); logChange(n, 'Profile baru dibuat'); return id; };
  const remove = store.deleteProfile.bind(store);
  store.deleteProfile = id => {
    const profile = id !== 'default' && store.data.profiles[id];
    remove(id);
    if (profile) logChange(profile.name, 'Profile dihapus');
  };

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
