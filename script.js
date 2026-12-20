(function(){
'use strict';

/* ============ ICONS ============ */
const ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>';
const ICON_TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m2 0v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6h12z"/></svg>';
const ICON_INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';
const ICON_RESET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>';
const ICON_MINUS_CIRCLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>';

/* ============ STORAGE ============ */
class StorageManager {
  constructor(key){ this.storageKey = key || 'dscalc_ios_v1'; this.memory = null; this.globalProfiles = {}; this.data = this.load(); }
  getInitialData(){
    return { activeProfileId:'default', profiles:{ default:{ name:'Default Standard', standards:this.getDefaultStandards() } }, history:[], config:{ theme:'light' } };
  }
  load(){
    try{
      if(typeof window==='undefined' || !window.localStorage) return this.getInitialData();
      const raw = localStorage.getItem(this.storageKey);
      if(raw) return JSON.parse(raw);
      const d = this.getInitialData(); this.save(d); return d;
    }catch(e){ return this.memory || this.getInitialData(); }
  }
  save(d){ this.data = d || this.data; try{ if(typeof window!=='undefined' && window.localStorage){ localStorage.setItem(this.storageKey, JSON.stringify(this.data)); } else { this.memory = this.data; } }catch(e){ this.memory = this.data; } }
  getHistory(){ return [...this.data.history].sort((a,b)=>b.timestamp-a.timestamp); }
  addHistory(r){ const MAX=27; this.data.history.push(r); this.data.history.sort((a,b)=>b.timestamp-a.timestamp); if(this.data.history.length>MAX) this.data.history=this.data.history.slice(0,MAX); this.save(); }
  deleteHistoryAt(timestamp){ this.data.history = this.data.history.filter(h=>h.timestamp!==timestamp); this.save(); }
  clearHistory(){ this.data.history=[]; this.save(); }
  /* Profile global = profile tambahan dari developer (Firestore app_config/doubleseam), read-only di device. */
  getProfiles(){ return Object.assign({}, this.data.profiles, this.globalProfiles); }
  getProfile(id){ return this.data.profiles[id] || this.globalProfiles[id]; }
  addProfile(name){ const id='profile_'+Date.now(); this.data.profiles[id]={name, standards:this.getDefaultStandards()}; this.data.activeProfileId=id; this.save(); return id; }
  deleteProfile(id){ if(id==='default'||!this.data.profiles[id]) return; delete this.data.profiles[id]; if(this.data.activeProfileId===id) this.data.activeProfileId='default'; this.save(); }
  updateStandards(id, s){ if(this.data.profiles[id]){ this.data.profiles[id].standards=s; this.save(); } }
  setActiveProfile(id){ if(this.getProfile(id)){ this.data.activeProfileId=id; this.save(); } }
  getActiveProfileId(){ const id = this.data.activeProfileId; return this.getProfile(id) ? id : 'default'; }
  getActiveProfile(){ return this.getProfile(this.getActiveProfileId()); }
  getTheme(){ return this.data.config.theme; }
  setTheme(t){ this.data.config.theme=t; this.save(); }
  getDefaultStandards(){
    return {
      'Seam Thickness':{min:1.15,max:1.35}, 'Seam Length':{min:2.50,max:2.80},
      'Body Hook':{min:1.70,max:2.10}, 'Cover Hook':{min:1.50,max:1.90},
      'Actual Overlap':{min:1.00,max:null}, '% Overlap':{min:0,max:null},
      '%BHB':{min:75,max:null}, 'Freespace':{min:0,max:null}
    };
  }
}

/* ============ CALCULATOR (logic unchanged from source) ============ */
class Calculator {
  calculate(inputs, standards){
    const { bodyThickness, eoeThickness, measurements, mode } = inputs;
    const cols = mode==='1' ? 1 : 3;
    const avg = {};
    Object.keys(measurements).forEach(p=>{ avg[p] = measurements[p].reduce((a,b)=>a+b,0)/cols; });

    const denomAvg = avg['Seam Length'] - (2*eoeThickness + bodyThickness);
    const avgActualOverlap = (avg['Cover Hook'] + avg['Body Hook'] + eoeThickness) - avg['Seam Length'];
    const avgPercentOverlap = denomAvg>0 ? (avgActualOverlap/denomAvg)*100 : 0;
    const bhb = denomAvg>0 ? (((avg['Body Hook']-bodyThickness)/denomAvg)*100) : 0;
    const freeSpace = avg['Seam Thickness'] - ((3*eoeThickness)+(2*bodyThickness));

    const overlapPoints = Array.from({length:cols},(_,i)=>{
      const sl=measurements['Seam Length'][i], bh=measurements['Body Hook'][i], ch=measurements['Cover Hook'][i];
      const actual=(ch+bh+eoeThickness)-sl;
      const denomPoint = sl-(2*eoeThickness+bodyThickness);
      const percent = denomPoint>0 ? (actual/denomPoint)*100 : 0;
      return { label:String.fromCharCode(65+i), actual, percent };
    });

    const results = {
      'Seam Thickness':avg['Seam Thickness'], 'Seam Length':avg['Seam Length'],
      'Body Hook':avg['Body Hook'], 'Cover Hook':avg['Cover Hook'],
      '%BHB':bhb, 'Freespace':freeSpace, 'Actual Overlap':avgActualOverlap, '% Overlap':avgPercentOverlap
    };

    const checks = {}; let overallStatus='pass';
    for(const key in results){ checks[key]=this.checkStandard(results[key], standards[key]); if(checks[key]==='fail') overallStatus='fail'; }
    overlapPoints.forEach((p,i)=>{
      checks['actual_overlap_'+i]=this.checkStandard(p.actual, standards['Actual Overlap']);
      checks['percent_overlap_'+i]=this.checkStandard(p.percent, standards['% Overlap']);
      if(checks['actual_overlap_'+i]==='fail' || checks['percent_overlap_'+i]==='fail') overallStatus='fail';
    });

    return { timestamp:Date.now(), overallStatus, inputs, results, checks, overlapPoints };
  }
  checkStandard(value, standard){
    if(!standard) return 'pass';
    const { min, max } = standard;
    if((min!==null && value<min) || (max!==null && value>max)) return 'fail';
    return 'pass';
  }
}

/* ============ HELPERS ============ */
function animateValue(el, end, decimals, suffix, delay){
  suffix = suffix || ''; delay = delay || 0;
  const start = 0;
  setTimeout(()=>{
    const t0 = performance.now(), dur=650;
    function tick(now){
      const p = Math.min((now-t0)/dur,1);
      const eased = 1-Math.pow(1-p,3);
      const val = start + (end-start)*eased;
      el.textContent = val.toFixed(decimals)+suffix;
      if(p<1) requestAnimationFrame(tick); else el.textContent = end.toFixed(decimals)+suffix;
    }
    requestAnimationFrame(tick);
  }, delay);
}
function fmt(n,d){ return Number(n).toFixed(d===undefined?2:d); }
const ICO_MAP = {'Seam Thickness':['ST','#FF8A00'],'Seam Length':['SL','#0A84FF'],'Body Hook':['BH','#34C759'],'Cover Hook':['CH','#AF52DE'],'%BHB':['%B','#FF375F'],'Freespace':['FS','#00B8D4'],'Actual Overlap':['AO','#FF9F0A'],'% Overlap':['%O','#5E5CE6']};
function esc(v){ return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* Haptic: semua pemanggilan diperkuat (x2, minimal 10 ms, maks 45 ms) supaya
   terasa tegas & premium. Pola array: indeks genap = getar, ganjil = jeda. */
function vibrate(ms){
  try{
    if(!navigator.vibrate) return;
    const f = v => Math.min(45, Math.max(10, Math.round(v*2)));
    navigator.vibrate(Array.isArray(ms) ? ms.map((v,i)=> i%2===0 ? f(v) : v) : f(ms));
  }catch(e){}
}

/* ============ APP ============ */
class App{
  constructor(){
    this.storage = new StorageManager();
    this.calculator = new Calculator();
    this.currentResult = null;
    this.activeView = 'calculator';
    this.sheetOnClose = null;
    this.cacheDom();
    this.init();
  }

  cacheDom(){
    const $ = id => document.getElementById(id);
    this.dom = {
      navbar:$('navbar'), navCompactTitle:$('navCompactTitle'), themeToggle:$('themeToggle'),
      scrollArea:$('scrollArea'), largeTitle:$('largeTitle'), largeTitleSub:$('largeTitleSub'),
      clearHistoryBtn:$('clearHistoryBtn'),
      tabSegmented:$('tabSegmented'), tabIndicator:$('tabIndicator'),
      rowProfile:$('rowProfile'), profileValue:$('profileValue'),
      modeSegmented:$('modeSegmented'), modeIndicator:$('modeIndicator'),
      headNoInput:$('headNoInput'),
      rowBody:$('rowBody'), bodyValue:$('bodyValue'),
      rowEoe:$('rowEoe'), eoeValue:$('eoeValue'),
      measureHead:$('measureHead'), measureBody:$('measureBody'),
      generateBtn:$('generateBtn'), calcInlineBtn:$('calcInlineBtn'), clearBtn:$('clearBtn'), resultContainer:$('resultContainer'),
      historyListContainer:$('historyListContainer'),
      profileListContainer:$('profileListContainer'), newProfileName:$('newProfileName'), addProfileBtn:$('addProfileBtn'),
      editingProfileName:$('editingProfileName'), settingsSegmented:$('settingsSegmented'), settingsIndicator:$('settingsIndicator'),
      panelGeneral:$('panel-general'), panelOverlap:$('panel-overlap'),
      saveSettingsBtn:$('saveSettingsBtn'), saveIcon:$('saveIcon'), saveLabel:$('saveLabel'), resetStandardsBtn:$('resetStandardsBtn'),
      toast:$('toast'), toastText:$('toastText'),
      sheetBackdrop:$('sheetBackdrop'), sheet:$('sheet'), sheetTitle:$('sheetTitle'), sheetBody:$('sheetBody'), sheetClose:$('sheetClose'), sheetHandleZone:$('sheetHandleZone'),
      alertBackdrop:$('alertBackdrop'), alertBox:$('alertBox'), alertTitle:$('alertTitle'), alertMessage:$('alertMessage'), alertActions:$('alertActions'),
      brandBadge:$('brandBadge'), appLock:$('appLock'), appLockName:$('appLockName'), appLockMsg:$('appLockMsg'), appLockIcon:$('appLockIcon'), appLockMenuBtn:$('appLockMenuBtn'), keypad:$('keypad'), keypadHandle:$('keypadHandle'),
      consentGate:$('consentGate'), consentAgreeBtn:$('consentAgreeBtn'), consentDeclineBtn:$('consentDeclineBtn'),
      blockedGate:$('blockedGate'), reconsiderBtn:$('reconsiderBtn'),
      devPanel:$('devPanel'), devRefreshBtn:$('devRefreshBtn'), devClearAllBtn:$('devClearAllBtn'), devLogoutBtn:$('devLogoutBtn'),
      devSearchInput:$('devSearchInput'), devStatusSegmented:$('devStatusSegmented'), devStatusIndicator:$('devStatusIndicator'),
      devDailySummary:$('devDailySummary'), devLogListArea:$('devLogListArea'),
      devTabSegmented:$('devTabSegmented'), devTabIndicator:$('devTabIndicator'), devSeamSection:$('devSeamSection'), devAccessSection:$('devAccessSection'),
      devAppSegmented:$('devAppSegmented'), devAppIndicator:$('devAppIndicator'), devAccessSearch:$('devAccessSearch'), devAccessListArea:$('devAccessListArea'),
      devBlockedListBtn:$('devBlockedListBtn'),
      deviceBlockedScreen:$('deviceBlockedScreen'), deviceBlockedReason:$('deviceBlockedReason'),
      offlineBanner:$('offlineBanner'),
      appMenuBtn:$('appMenuBtn'),
      doubleSeamApp:$('doubleSeamApp'), timingOutputApp:$('timingOutputApp'), spcSeamerApp:$('spcSeamerApp'),
      timingStart:$('timingStart'), timingEnd:$('timingEnd'),
      timingPoints:$('timingPoints'), timingMin:$('timingMin'), timingMax:$('timingMax'),
      timingBreakStart:$('timingBreakStart'), timingBreakEnd:$('timingBreakEnd'),
      timingStopList:$('timingStopList'), timingAddStopBtn:$('timingAddStopBtn'),
      timingGenerateBtn:$('timingGenerateBtn'), timingResetBtn:$('timingResetBtn'),
      timingGapMapWrap:$('timingGapMapWrap'), timingGapMap:$('timingGapMap'),
      timingResultList:$('timingResultList'),
      spcSeamerParamSegmented:$('spcSeamerParamSegmented'), spcSeamerParamIndicator:$('spcSeamerParamIndicator'),
      spcSeamerInputTitle:$('spcSeamerInputTitle'), spcSeamerInstruction:$('spcSeamerInstruction'),
      spcSeamerInputTableWrap:$('spcSeamerInputTableWrap'),
      spcSeamerResetBtn:$('spcSeamerResetBtn'), spcSeamerGenerateBtn:$('spcSeamerGenerateBtn'), spcSeamerPdfBtn:$('spcSeamerPdfBtn'),
      spcSeamerOutputWrap:$('spcSeamerOutputWrap'), spcSeamerOutputTitle:$('spcSeamerOutputTitle'),
      spcSeamerOutputTableWrap:$('spcSeamerOutputTableWrap'), spcSeamerChartsWrap:$('spcSeamerChartsWrap'),
      spcSlitterApp:$('spcSlitterApp'),
      spcSlitterParamSegmented:$('spcSlitterParamSegmented'), spcSlitterParamIndicator:$('spcSlitterParamIndicator'),
      spcSlitterInputTitle:$('spcSlitterInputTitle'), spcSlitterInstruction:$('spcSlitterInstruction'),
      spcSlitterLajur9Wrapper:$('spcSlitterLajur9Wrapper'), spcSlitterLajur9Toggle:$('spcSlitterLajur9Toggle'),
      spcSlitterInputTableWrap:$('spcSlitterInputTableWrap'),
      spcSlitterResetBtn:$('spcSlitterResetBtn'), spcSlitterGenerateBtn:$('spcSlitterGenerateBtn'), spcSlitterPdfBtn:$('spcSlitterPdfBtn'),
      spcSlitterOutputWrap:$('spcSlitterOutputWrap'), spcSlitterOutputTitle:$('spcSlitterOutputTitle'),
      spcSlitterOutputTableWrap:$('spcSlitterOutputTableWrap'), spcSlitterChartsWrap:$('spcSlitterChartsWrap')
    };
    this.state = { mode:'3', body:0.16, eoe:0.22 };
    this.bodyOptions = ['0.15','0.16','0.17'];
    this.eoeOptions = ['0.16','0.17','0.18','0.19','0.20','0.21','0.22','0.23','0.24'];
    this.extraBodyOptions = [];   // tambahan dari developer (global)
    this.extraEoeOptions = [];
    this.activeApp = 'doubleseam';
    this.timingScheduleData = [];
    this.spcSeamerParam = 'thickness';
    this.spcSeamerCharts = {};
    this.spcSeamerLastResult = null;
    this.spcSlitterParam = 'height';
    this.spcSlitterCharts = {};
    this.spcSlitterLastResult = null;
  }

  init(){
    this.initDeviceBlockCheck();
    this.initTheme();
    this.initNav();
    this.initSegmented(this.dom.tabSegmented, this.dom.tabIndicator, (view)=>this.switchView(view), 'data-view');
    this.initSegmented(this.dom.settingsSegmented, this.dom.settingsIndicator, (p)=>this.switchSettingsPanel(p), 'data-panel');
    this.initModeSegmented();
    this.initScrollBehavior();
    this.initFieldFocusFX();
    this.initKeypad();
    this.initFX();
    window.addEventListener('load', ()=>this.layoutAllIndicators());
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(()=>this.layoutAllIndicators());
    this.loadGlobalCfgCache();
    this.bindStaticEvents();
    this.buildMeasureTable();
    this.renderAll();
    this.initGates();
    this.initDevAccess();
    this.initAppSwitcher();
    this.initTimingOutput();
    this.initSpcSeamer();
    this.initSpcSlitter();
    this.initOfflineIndicator();
    this.flushPendingLogs();
    this.touchDevice();
    this.fetchAppLocks();
    setInterval(()=>this.fetchAppLocks(), 60000);
    document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) this.fetchAppLocks(); });
    requestAnimationFrame(()=>{ this.layoutIndicator(this.dom.tabSegmented, this.dom.tabIndicator); this.layoutIndicator(this.dom.settingsSegmented, this.dom.settingsIndicator); this.layoutIndicator(this.dom.spcSeamerParamSegmented, this.dom.spcSeamerParamIndicator); this.layoutIndicator(this.dom.spcSlitterParamSegmented, this.dom.spcSlitterParamIndicator); });
    window.addEventListener('resize', ()=>{ this.layoutIndicator(this.dom.tabSegmented, this.dom.tabIndicator); this.layoutIndicator(this.dom.settingsSegmented, this.dom.settingsIndicator); this.layoutIndicator(this.dom.spcSeamerParamSegmented, this.dom.spcSeamerParamIndicator); this.layoutIndicator(this.dom.spcSlitterParamSegmented, this.dom.spcSlitterParamIndicator); });
    window.addEventListener('online', ()=>this.flushPendingLogs());
  }

  /* ---------- theme ---------- */
  initTheme(){
    const theme = this.storage.getTheme();
    document.documentElement.setAttribute('data-theme', theme);
  }
  toggleTheme(){
    const cur = document.documentElement.getAttribute('data-theme');
    const next = cur==='dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    this.storage.setTheme(next);
    vibrate(8);
  }

  /* ---------- nav / scroll ---------- */
  initNav(){
    this.dom.themeToggle.addEventListener('click', ()=>this.toggleTheme());
  }
  initScrollBehavior(){
    this.dom.scrollArea.addEventListener('scroll', ()=>{
      const y = this.dom.scrollArea.scrollTop;
      this.dom.navbar.classList.toggle('scrolled', y>8);
      this.dom.scrollArea.style.setProperty('--p', Math.min(1, y/80).toFixed(3));
    }, {passive:true});
  }
  switchView(view){
    if(view===this.activeView) return;
    this.activeView = view;
    document.querySelectorAll('.view-panel').forEach(p=>p.classList.remove('active'));
    const target = document.getElementById('view-'+view);
    target.classList.add('active');
    const titles = { calculator:'Kalkulator', history:'Riwayat', settings:'Atur Standar' };
    this.dom.largeTitle.textContent = titles[view];
    this.dom.navCompactTitle.textContent = titles[view];
    this.dom.largeTitleSub.textContent = view==='calculator' ? 'DS.CALC · DEVELOPED BY FATHUR' : (view==='history' ? 'LOG PENGUKURAN TERSIMPAN' : 'PROFILE & TOLERANSI');
    this.dom.clearHistoryBtn.classList.toggle('visible', view==='history');
    this.dom.scrollArea.scrollTo({top:0, behavior:'auto'});
    this._kpSavedTop = null;
    if(view==='history') this.renderHistoryList();
    if(view==='settings') this.renderSettingsForms();
    this.layoutAllIndicators();
    this.syncKeypadContext();
    vibrate(6);
  }

  /* ---------- generic segmented ---------- */
  initSegmented(container, indicator, onChange, attr){
    if(!container) return;
    const opts = container.querySelectorAll('.segmented-opt');
    opts.forEach(opt=>{
      opt.addEventListener('click', ()=>{
        opts.forEach(o=>o.classList.remove('active'));
        opt.classList.add('active');
        this.layoutIndicator(container, indicator);
        onChange(opt.getAttribute(attr));
        vibrate(6);
      });
    });
  }
  layoutAllIndicators(){
    requestAnimationFrame(()=>{
      const d = this.dom;
      this.layoutIndicator(d.tabSegmented, d.tabIndicator);
      this.layoutIndicator(d.settingsSegmented, d.settingsIndicator);
      this.layoutIndicator(d.spcSeamerParamSegmented, d.spcSeamerParamIndicator);
      this.layoutIndicator(d.spcSlitterParamSegmented, d.spcSlitterParamIndicator);
    });
  }
  layoutIndicator(container, indicator){
    if(!container || !indicator) return;
    const active = container.querySelector('.segmented-opt.active');
    if(!active) return;
    indicator.style.width = active.offsetWidth+'px';
    indicator.style.left = active.offsetLeft+'px';
  }
  switchSettingsPanel(panelId){
    this.dom.panelGeneral.classList.toggle('hidden', panelId!=='panel-general');
    this.dom.panelOverlap.classList.toggle('hidden', panelId!=='panel-overlap');
  }

  /* ---------- mode mini segmented ---------- */
  initModeSegmented(){
    const opts = this.dom.modeSegmented.querySelectorAll('.mini-seg-opt');
    opts.forEach(opt=>{
      opt.addEventListener('click', ()=>{
        opts.forEach(o=>o.classList.remove('active'));
        opt.classList.add('active');
        this.dom.modeIndicator.style.transform = opt.dataset.mode==='1' ? 'translateX(0)' : 'translateX(100%)';
        this.state.mode = opt.dataset.mode;
        this.buildMeasureTable();
        vibrate(6);
      });
    });
  }

  /* ---------- field focus fx (row lift not needed, just ring via CSS :focus) ---------- */
  initFieldFocusFX(){ /* handled purely via CSS focus states */ }

  bindStaticEvents(){
    this.dom.rowProfile.addEventListener('click', ()=>this.openProfilePicker());
    this.dom.rowBody.addEventListener('click', ()=>this.openBodyPicker());
    this.dom.rowEoe.addEventListener('click', ()=>this.openEoePicker());
    this.dom.clearBtn.addEventListener('click', ()=>this.clearCalculatorInputs());
    this.dom.calcInlineBtn.addEventListener('click', ()=>{ vibrate(16); this.handleCalculate(); });
    this.dom.addProfileBtn.addEventListener('click', ()=>this.handleAddProfile());
    this.dom.saveSettingsBtn.addEventListener('click', ()=>this.handleSaveSettings());
    this.dom.resetStandardsBtn.addEventListener('click', ()=>this.handleResetStandards());
    this.dom.clearHistoryBtn.addEventListener('click', ()=>this.handleClearHistory());
    this.dom.sheetClose.addEventListener('click', ()=>this.closeSheet());
    this.dom.sheetBackdrop.addEventListener('click', ()=>this.closeSheet());
    this.initSheetDrag();

    document.addEventListener('click', (e)=>{
      const help = e.target.closest('.help-dot');
      if(help){ e.stopPropagation(); this.handleHelpClick(help); return; }
      const historyCard = e.target.closest('.history-card');
      if(historyCard && !e.target.closest('.help-dot')){ this.toggleHistoryDetail(historyCard); }
    });
  }

  /* ---------- sheet ---------- */
  openSheet(title, bodyHTML, onMount){
    this.dom.sheetTitle.textContent = title;
    this.dom.sheetBody.innerHTML = bodyHTML;
    this.dom.sheetBackdrop.classList.add('show');
    requestAnimationFrame(()=>this.dom.sheet.classList.add('show'));
    if(onMount) onMount(this.dom.sheetBody);
  }
  closeSheet(){
    this._sheetMode = null;
    this.dom.sheet.classList.remove('show');
    this.dom.sheetBackdrop.classList.remove('show');
    this.dom.sheet.style.transform = '';
  }
  initSheetDrag(){
    let startY=0, curY=0, dragging=false;
    const zone = this.dom.sheetHandleZone;
    const onDown = (e)=>{
      dragging=true; startY = (e.touches?e.touches[0].clientY:e.clientY);
      this.dom.sheet.classList.add('dragging');
    };
    const onMove = (e)=>{
      if(!dragging) return;
      curY = (e.touches?e.touches[0].clientY:e.clientY);
      const dy = Math.max(0, curY-startY);
      this.dom.sheet.style.transform = 'translate(-50%,'+dy+'px)';
    };
    const onUp = ()=>{
      if(!dragging) return;
      dragging=false;
      this.dom.sheet.classList.remove('dragging');
      const dy = Math.max(0, curY-startY);
      if(dy>110){ this.closeSheet(); } else { this.dom.sheet.style.transform=''; }
    };
    zone.addEventListener('mousedown', onDown); zone.addEventListener('touchstart', onDown, {passive:true});
    window.addEventListener('mousemove', onMove); window.addEventListener('touchmove', onMove, {passive:true});
    window.addEventListener('mouseup', onUp); window.addEventListener('touchend', onUp);
  }

  /* ---------- alert ---------- */
  openAlert(title, message, buttons){
    this.dom.alertTitle.textContent = title;
    this.dom.alertMessage.textContent = message;
    this.dom.alertActions.innerHTML = '';
    buttons.forEach(btn=>{
      const b = document.createElement('button');
      b.className = 'alert-btn'+(btn.style?(' '+btn.style):'');
      b.textContent = btn.text;
      b.addEventListener('click', ()=>{ this.closeAlert(); if(btn.onClick) btn.onClick(); });
      this.dom.alertActions.appendChild(b);
    });
    this.dom.alertBackdrop.classList.add('show');
    this.dom.alertBox.classList.add('show');
  }
  closeAlert(){ this.dom.alertBackdrop.classList.remove('show'); this.dom.alertBox.classList.remove('show'); }

  /* ---------- toast ---------- */
  showToast(msg, type){
    this.dom.toastText.textContent = msg;
    this.dom.toast.classList.toggle('ok', type==='ok');
    this.dom.toast.classList.add('show');
    vibrate(15);
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(()=>this.dom.toast.classList.remove('show'), 2600);
  }

  /* =========================================================
     CONSENT GATE & BLOCKED GATE
     ========================================================= */
  /* ---------- offline indicator ---------- */
  initOfflineIndicator(){
    const update = ()=>{ this.dom.offlineBanner.classList.toggle('show', !navigator.onLine); };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
  }

  /* =========================================================
     DEVICE IDENTITY & INFO
     ========================================================= */
  getDeviceId(){
    let id = localStorage.getItem('ds_device_id');
    if(!id){
      id = 'dev_' + Math.random().toString(36).slice(2,10) + Date.now().toString(36);
      localStorage.setItem('ds_device_id', id);
    }
    return id;
  }

  /* =========================================================
     DEVICE BLOCK CHECK — dijalankan sedini mungkin saat app dibuka.
     Kalau device ini ada di koleksi Firestore "blocked_devices",
     layar full-screen "Akses Diblokir" langsung tampil dan menutupi
     seluruh app (termasuk consent gate), tanpa tombol tutup.
     Kalau device offline / Firestore tidak bisa diakses saat cek ini,
     app TETAP BOLEH DIPAKAI (fail-open) — konsisten dengan app yang
     memang didesain bisa dipakai offline dan sinkron belakangan.
     ========================================================= */
  async initDeviceBlockCheck(){
    if(!window.firebaseDb) return;
    try{
      const deviceId = this.getDeviceId();
      const doc = await window.firebaseDb.collection('blocked_devices').doc(deviceId).get({source:'server'});
      if(doc.exists) this.showDeviceBlockedScreen(doc.data());
    }catch(e){ /* offline / gagal cek — biarkan tetap bisa dipakai */ }
  }
  showDeviceBlockedScreen(data){
    if(data && data.reason){
      this.dom.deviceBlockedReason.textContent = 'Catatan: '+data.reason;
      this.dom.deviceBlockedReason.classList.remove('hidden');
    }
    this.dom.deviceBlockedScreen.classList.add('show');
    this.startBlockedRecheck();
  }
  /* Selama layar "Akses Diblokir" tampil, cek ulang ke server secara berkala
     (dan saat app kembali dibuka / online / tombol "Cek Lagi"). Begitu
     blokirnya dibuka developer, layar langsung hilang tanpa perlu reload. */
  startBlockedRecheck(){
    if(this._blockedTimer) return;
    this._blockedTimer = setInterval(()=>this.recheckBlocked(), 15000);
    if(!this._blockedHooks){
      this._blockedHooks = true;
      document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) this.recheckBlocked(); });
      window.addEventListener('online', ()=>this.recheckBlocked());
      document.getElementById('deviceBlockedRecheck').addEventListener('click', async ()=>{
        vibrate(8);
        const ok = await this.recheckBlocked();
        if(ok===false) this.showToast('Masih diblokir');
      });
    }
  }
  async recheckBlocked(){
    if(!window.firebaseDb || !this.dom.deviceBlockedScreen.classList.contains('show')) return null;
    try{
      const doc = await window.firebaseDb.collection('blocked_devices').doc(this.getDeviceId()).get({source:'server'});
      if(doc.exists){
        const d = doc.data();
        if(d && d.reason){ this.dom.deviceBlockedReason.textContent = 'Catatan: '+d.reason; this.dom.deviceBlockedReason.classList.remove('hidden'); }
        return false;
      }
      this.dom.deviceBlockedScreen.classList.remove('show');
      this.dom.deviceBlockedReason.classList.add('hidden');
      clearInterval(this._blockedTimer); this._blockedTimer = null;
      vibrate(12);
      this.showToast('Blokir dibuka — selamat datang kembali', 'ok');
      this.touchDevice();
      return true;
    }catch(e){ return null; }
  }

  /* Catat "terakhir akses" device ke koleksi "devices" (maks 1x / 10 menit). */
  /* Catat siapa yang membuka aplikasi lain (OTB / SPC Seamer / SPC Slitter)
     ke koleksi "app_access" — hanya identitas device & waktu, tanpa data
     hasil. Maks 1x per aplikasi per 10 menit per device. */
  APP_NAMES = { timing:'Finish Good OTB', 'spc-seamer':'SPC Seamer', 'spc-slitter':'SPC Slitter' };
  async logAppAccess(appId){
    if(!this.APP_NAMES[appId] || !window.firebaseDb) return;
    const key = 'ds_acc_'+appId;
    const last = parseInt(localStorage.getItem(key)||'0',10);
    if(Date.now()-last < 10*60*1000) return;
    try{
      const dev = await this.getDeviceInfo();
      await window.firebaseDb.collection('app_access').add({
        timestamp: Date.now(),
        app: appId,
        deviceId: this.getDeviceId(),
        deviceLabel: dev.label
      });
      localStorage.setItem(key, String(Date.now()));
    }catch(e){ /* offline / rules belum diupdate — abaikan */ }
  }

  async touchDevice(){
    if(!window.firebaseDb) return;
    const last = parseInt(localStorage.getItem('ds_last_touch')||'0',10);
    if(Date.now()-last < 10*60*1000) return;
    try{
      const dev = await this.getDeviceInfo();
      let first = parseInt(localStorage.getItem('ds_first_seen')||'0',10);
      if(!first){ first = Date.now(); localStorage.setItem('ds_first_seen', String(first)); }
      const id = this.getDeviceId();
      await window.firebaseDb.collection('devices').doc(id).set({ deviceId:id, deviceLabel:dev.label, lastSeen:Date.now(), firstSeen:first }, {merge:true});
      localStorage.setItem('ds_last_touch', String(Date.now()));
    }catch(e){ /* offline / rules belum diupdate — abaikan */ }
  }

  async getDeviceInfo(){
    const ua = navigator.userAgent || '';
    let os = 'Unknown OS';
    if(/Windows/i.test(ua)) os='Windows';
    else if(/Android/i.test(ua)) os='Android';
    else if(/iPhone|iPad|iPod/i.test(ua)) os='iOS';
    else if(/Mac OS X/i.test(ua)) os='macOS';
    else if(/Linux/i.test(ua)) os='Linux';
    let browser = 'Unknown Browser';
    if(/Edg\//i.test(ua)) browser='Edge';
    else if(/OPR\//i.test(ua)) browser='Opera';
    else if(/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser='Chrome';
    else if(/Firefox\//i.test(ua)) browser='Firefox';
    else if(/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser='Safari';

    let model = '';
    try{
      if(navigator.userAgentData && navigator.userAgentData.getHighEntropyValues){
        const hv = await navigator.userAgentData.getHighEntropyValues(['model']);
        if(hv && hv.model) model = hv.model;
      }
    }catch(e){ /* browser tidak dukung / ditolak — pakai fallback di bawah */ }
    if(!model){
      const m = ua.match(/Android[^;]*;\s*([^)]+)\)/i);
      if(m && m[1]) model = m[1].replace(/\s*Build.*/i,'').trim();
    }
    const label = model ? (os+' · '+model) : (os+' · '+browser);
    return { os, browser, model, label, ua };
  }

  /* =========================================================
     FIREBASE ACTIVITY LOGGING
     - Setiap kali user berhasil generate hasil, sebuah entri log
       dikirim ke koleksi Firestore "activity_logs".
     - Kalau device sedang offline / request gagal, entri disimpan
       dulu di antrian lokal (ds_pending_logs) dan otomatis dicoba
       kirim ulang saat online / saat app dibuka lagi.
     - Setiap log dikasih field "expireAtMillis" (7 hari dari
       sekarang). Saat dikirim ke Firestore, ini dikonversi jadi
       Firestore Timestamp bernama "expireAt" — field inilah yang
       dipakai TTL policy (lihat FIREBASE_SETUP.md) untuk otomatis
       menghapus log setelah 7 hari.
     ========================================================= */
  _queuePendingLog(payload){
    let pending = [];
    try{ pending = JSON.parse(localStorage.getItem('ds_pending_logs')||'[]'); }catch(e){ pending=[]; }
    pending.push(payload);
    if(pending.length>100) pending = pending.slice(-100);
    localStorage.setItem('ds_pending_logs', JSON.stringify(pending));
  }
  _toFirestorePayload(payload){
    const { expireAtMillis, ...rest } = payload;
    rest.expireAt = firebase.firestore.Timestamp.fromMillis(expireAtMillis || (Date.now()+7*24*60*60*1000));
    return rest;
  }
  async flushPendingLogs(){
    if(!window.firebaseDb) return;
    let pending = [];
    try{ pending = JSON.parse(localStorage.getItem('ds_pending_logs')||'[]'); }catch(e){ pending=[]; }
    if(!pending.length) return;
    const remaining = [];
    for(const entry of pending){
      try{
        entry.wasDelayed = true;
        await window.firebaseDb.collection('activity_logs').add(this._toFirestorePayload(entry));
      }catch(e){ remaining.push(entry); }
    }
    localStorage.setItem('ds_pending_logs', JSON.stringify(remaining));
  }
  async logActivityToFirebase(record){
    const device = await this.getDeviceInfo();
    const payload = {
      timestamp: Date.now(),
      expireAtMillis: Date.now() + (7*24*60*60*1000),
      deviceId: this.getDeviceId(),
      deviceLabel: device.label,
      userAgent: device.ua,
      profileName: record.inputs.profileName,
      headNo: record.inputs.headNo || null,
      mode: record.inputs.mode,
      measurements: record.inputs.measurements,
      results: record.results,
      overallStatus: record.overallStatus,
      wasDelayed: false
    };
    if(!window.firebaseDb){ this._queuePendingLog(payload); return; }
    try{
      await window.firebaseDb.collection('activity_logs').add(this._toFirestorePayload(payload));
      this.flushPendingLogs();
    }catch(err){
      console.error('Gagal menyimpan log ke Firebase:', err);
      this._queuePendingLog(payload);
    }
  }

  initGates(){
    const consentStatus = localStorage.getItem('ds_consent');
    if(consentStatus === 'declined'){
      this.dom.blockedGate.classList.add('show');
    } else if(consentStatus !== 'agreed'){
      this.dom.consentGate.classList.add('show');
    }
    this.dom.consentAgreeBtn.addEventListener('click', ()=>{
      localStorage.setItem('ds_consent', 'agreed');
      this.dom.consentGate.classList.remove('show');
      vibrate(10);
    });
    this.dom.consentDeclineBtn.addEventListener('click', ()=>{
      localStorage.setItem('ds_consent', 'declined');
      this.dom.consentGate.classList.remove('show');
      this.dom.blockedGate.classList.add('show');
      vibrate([10,30,10]);
    });
    this.dom.reconsiderBtn.addEventListener('click', ()=>{
      this.dom.blockedGate.classList.remove('show');
      this.dom.consentGate.classList.add('show');
    });
  }

  /* =========================================================
     APP SWITCHER — menu untuk pindah antar aplikasi (Double Seam,
     Setting Timing Output, SPC Slitter, SPC Seamer). Ditrigger dari
     ikon grid di navbar. SPC Slitter/Seamer masih "Segera Hadir"
     sampai kodenya diberikan.
     ========================================================= */
  APPS = [
    { id:'doubleseam', title:'Double Seam', desc:'Kalkulator inspeksi double seam', icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="10" rx="2.5"/><path d="M7 7v3M11 7v4M15 7v3M19 7v4"/></svg>', ready:true },
    { id:'timing', title:'Output Finish Good OTB', desc:'Jadwal output per shift', icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>', ready:true },
    { id:'spc-slitter', title:'SPC Slitter', desc:'Tren statistik bodyblank & unsquarness', icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3v18M10 3v18M15 3v18M20 3v18"/></svg>', ready:true },
    { id:'spc-seamer', title:'SPC Seamer', desc:'Tren statistik parameter seamer', icon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5-5 4 4 8-9"/><path d="M15 7h5v5"/></svg>', ready:true }
  ];

  initAppSwitcher(){
    this.dom.appMenuBtn.addEventListener('click', ()=>this.openAppPicker());
    this.applyDoubleSeamHeader();
  }

  openAppPicker(){
    const html = '<div class="app-picker-options">'+this.APPS.map(app=>{
      const isActive = app.id===this.activeApp;
      const cls = 'app-picker-btn'+(isActive?' active':'')+(!app.ready?' disabled':'');
      return '<button class="'+cls+'" data-app-id="'+app.id+'" data-ready="'+app.ready+'">'
        + '<span class="app-picker-icon">'+app.icon+'</span>'
        + '<span class="app-picker-text"><span class="app-picker-title-row"><span class="app-picker-title">'+app.title+'</span>'
        + (!app.ready?'<span class="app-picker-soon-tag">Segera Hadir</span>':'')+'</span>'
        + '<span class="app-picker-desc">'+app.desc+'</span></span>'
        + (isActive?ICON_CHECK.replace('<svg ','<svg class="app-picker-check" '):'')
        + '</button>';
    }).join('')+'</div>';
    this.openSheet('Pilih Aplikasi', html, (body)=>{
      body.querySelectorAll('.app-picker-btn').forEach(btn=>{
        btn.addEventListener('click', ()=>{
          if(btn.dataset.ready!=='true'){ this.showToast('Fitur ini segera hadir'); return; }
          this.switchApp(btn.dataset.appId);
        });
      });
    });
  }

  switchApp(appId){
    if(appId===this.activeApp){ this.closeSheet(); return; }
    this.activeApp = appId;
    this.logAppAccess(appId);
    this.dom.navbar.classList.toggle('has-tabs', appId==='doubleseam');
    this.dom.doubleSeamApp.classList.toggle('hidden', appId!=='doubleseam');
    this.dom.timingOutputApp.classList.toggle('hidden', appId!=='timing');
    this.dom.spcSeamerApp.classList.toggle('hidden', appId!=='spc-seamer');
    this.dom.spcSlitterApp.classList.toggle('hidden', appId!=='spc-slitter');
    if(appId==='doubleseam') this.applyDoubleSeamHeader();
    else if(appId==='timing'){
      this.dom.largeTitle.textContent = 'Output Finish Good OTB';
      this.dom.navCompactTitle.textContent = 'Finish Good OTB';
      this.dom.largeTitleSub.textContent = 'JADWAL OTB · DEVELOPED BY FATHUR';
      this.dom.clearHistoryBtn.classList.remove('visible');
    } else if(appId==='spc-seamer'){
      this.dom.largeTitle.textContent = 'SPC Seamer';
      this.dom.navCompactTitle.textContent = 'SPC Seamer';
      this.dom.largeTitleSub.textContent = 'TREN STATISTIK · DEVELOPED BY FATHUR';
      this.dom.clearHistoryBtn.classList.remove('visible');
    } else if(appId==='spc-slitter'){
      this.dom.largeTitle.textContent = 'SPC Slitter';
      this.dom.navCompactTitle.textContent = 'SPC Slitter';
      this.dom.largeTitleSub.textContent = 'TREN STATISTIK · DEVELOPED BY FATHUR';
      this.dom.clearHistoryBtn.classList.remove('visible');
    }
    this.closeSheet();
    this.dom.scrollArea.scrollTo({top:0, behavior:'auto'});
    this.layoutAllIndicators();
    this.applyAppLock();
    this.syncKeypadContext();
    vibrate(10);
  }

  applyDoubleSeamHeader(){
    const titles = { calculator:'Kalkulator', history:'Riwayat', settings:'Atur Standar' };
    this.dom.largeTitle.textContent = titles[this.activeView];
    this.dom.navCompactTitle.textContent = titles[this.activeView];
    this.dom.largeTitleSub.textContent = this.activeView==='calculator' ? 'DS.CALC · DEVELOPED BY FATHUR' : (this.activeView==='history' ? 'LOG PENGUKURAN TERSIMPAN' : 'PROFILE & TOLERANSI');
    this.dom.clearHistoryBtn.classList.toggle('visible', this.activeView==='history');
  }

  /* =========================================================
     SETTING TIMING OUTPUT — port dari app standalone, logika
     perhitungan (parseTime, formatTime, distribusi slack, dst)
     TIDAK diubah, hanya dipasangkan ke komponen UI app utama.
     ========================================================= */
  initTimingOutput(){
    this.dom.timingGenerateBtn.addEventListener('click', ()=>this.timingCalculate());
    this.dom.timingResetBtn.addEventListener('click', ()=>this.timingReset());
    this.dom.timingAddStopBtn.addEventListener('click', ()=>this.timingAddStopRow());
    this.timingStopIdCounter = 0;
    this.dom.timingStopList.addEventListener('click', (e)=>{
      const btn = e.target.closest('.timing-stop-remove');
      if(btn) btn.closest('.timing-stop-row').remove();
    });
  }

  /* Time Stop: blok waktu tambahan yang opsional & jumlahnya bebas —
     bekerja seperti Jam Istirahat (dikecualikan dari jadwal cek),
     tapi user bisa menambah beberapa sekaligus (mis. ada 2-3 stop
     mesin terjadwal dalam 1 shift). Baris kosong (belum diisi)
     otomatis diabaikan saat Generate. */
  timingAddStopRow(){
    this.timingStopIdCounter++;
    const id = this.timingStopIdCounter;
    const row = document.createElement('div');
    row.className = 'timing-stop-row';
    row.dataset.stopId = id;
    row.innerHTML = '<div class="timing-stop-field"><label>Dari</label><input type="text" class="timing-stop-start" placeholder="HH:MM" inputmode="none" autocomplete="off" data-kp="time" maxlength="5"></div>'
      + '<div class="timing-stop-field"><label>Sampai</label><input type="text" class="timing-stop-end" placeholder="HH:MM" inputmode="none" autocomplete="off" data-kp="time" maxlength="5"></div>'
      + '<button type="button" class="timing-stop-remove" aria-label="Hapus Time Stop"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button>';
    this.dom.timingStopList.appendChild(row);
    vibrate(8);
  }

  timingParseTime(str){
    if(!str) return 0;
    const normalized = str.toString().replace('.', ':');
    const [h, m] = normalized.split(':').map(v => parseInt(v) || 0);
    return (h * 60) + m;
  }

  timingFormatTime(min){
    let val = min % 1440;
    if (val < 0) val += 1440;
    return String(Math.floor(val/60)).padStart(2,'0')+':'+String(val%60).padStart(2,'0');
  }

  /* Menormalkan satu window Dari/Sampai ke skala menit relatif terhadap
     start shift, dengan penanganan lewat-tengah-malam yang sama persis
     seperti window Jam Istirahat aslinya. */
  timingNormalizeWindow(s, e, start, end){
    const sRel = (s < start && s + 1440 < end) ? s + 1440 : s;
    const eRel = (e <= sRel) ? e + 1440 : e;
    return [sRel, eRel];
  }

  timingCalculate(){
    const start = this.timingParseTime(this.dom.timingStart.value);
    let end = this.timingParseTime(this.dom.timingEnd.value);
    const count = parseInt(this.dom.timingPoints.value);
    const minGap = parseInt(this.dom.timingMin.value);
    const maxGap = parseInt(this.dom.timingMax.value);
    let bS = this.timingParseTime(this.dom.timingBreakStart.value);
    let bE = this.timingParseTime(this.dom.timingBreakEnd.value);

    // MIDNIGHT LOGIC - handle shift yang lewat tengah malam
    if (end <= start) end += 1440;

    // Kumpulkan semua blok waktu yang dikecualikan: Jam Istirahat (selalu ada)
    // + Time Stop opsional (baris yang Dari/Sampai-nya kosong diabaikan).
    let blockedWindows = [ this.timingNormalizeWindow(bS, bE, start, end) ];
    this.dom.timingStopList.querySelectorAll('.timing-stop-row').forEach(row=>{
      const sVal = row.querySelector('.timing-stop-start').value.trim();
      const eVal = row.querySelector('.timing-stop-end').value.trim();
      if(!sVal || !eVal) return;
      const s = this.timingParseTime(sVal), e = this.timingParseTime(eVal);
      blockedWindows.push(this.timingNormalizeWindow(s, e, start, end));
    });
    // Urutkan & gabungkan window yang saling tumpang tindih (mis. Time Stop
    // yang kepotong Jam Istirahat) supaya tidak dihitung dobel.
    blockedWindows.sort((a,b)=>a[0]-b[0]);
    const mergedWindows = [];
    blockedWindows.forEach(w=>{
      const last = mergedWindows[mergedWindows.length-1];
      if(last && w[0] <= last[1]) last[1] = Math.max(last[1], w[1]);
      else mergedWindows.push([w[0], w[1]]);
    });

    const targetEnd = end - Math.floor(Math.random() * 8);
    let blockedOverlap = 0;
    mergedWindows.forEach(([s,e])=>{
      if(s < targetEnd && e > start) blockedOverlap += (Math.min(targetEnd, e) - Math.max(start, s));
    });

    let netDur = (targetEnd - start) - blockedOverlap;
    let numGaps = count - 1;

    if (isNaN(count) || count < 2) {
      this.openAlert('Data Kurang', 'Minimal harus 2 titik cek ya, Fathur!', [{text:'Oke', style:'cancel'}]);
      return;
    }
    if (numGaps * minGap > netDur) {
      this.openAlert('Waktu Gak Cukup', 'Butuh '+(numGaps*minGap)+'m bersih, cuma ada '+Math.floor(netDur)+'m.', [{text:'Oke', style:'cancel'}]);
      return;
    }

    // SLACK DISTRIBUTION
    let gaps = Array(numGaps).fill(minGap);
    let slack = netDur - (numGaps * minGap);
    let safety = 0;
    while (slack > 0 && safety < 5000) {
      let i = Math.floor(Math.random() * numGaps);
      if (gaps[i] < maxGap) { gaps[i]++; slack--; }
      safety++;
    }

    // BUILD SCHEDULE — lompati setiap blok (Jam Istirahat / Time Stop) yang
    // terlewati dalam satu langkah gap, sama seperti logika aslinya, cuma
    // sekarang diterapkan untuk semua window bukan cuma satu.
    let schedule = [start];
    let curr = start;
    for (let g of gaps) {
      const oldCurr = curr;
      let next = curr + g;
      mergedWindows.forEach(([s,e])=>{
        if (next >= s && oldCurr < e) next += (e - s);
      });
      curr = next;
      schedule.push(curr);
    }

    this.timingScheduleData = schedule.map((m, i) => ({
      tag: i === 0 ? 'START' : (i === schedule.length - 1 ? 'FINISH' : ('CEK '+(i+1))),
      val: this.timingFormatTime(m),
      gap: i > 0 ? gaps[i-1] : 0,
      raw: m
    }));

    this.timingRenderResults(schedule, start, end);
    vibrate(10);
  }

  timingRenderResults(schedule, start, end){
    this.dom.timingGapMapWrap.classList.remove('hidden');
    this.dom.timingGapMap.innerHTML = '';

    const totalW = end - start;
    schedule.forEach(m=>{
      const pos = ((m - start) / totalW) * 100;
      const dot = document.createElement('div');
      dot.className = 'timing-gap-dot';
      dot.style.left = pos+'%';
      this.dom.timingGapMap.appendChild(dot);
    });

    this.dom.timingResultList.innerHTML = '<div class="card">'+this.timingScheduleData.map(item=>
      '<div class="timing-result-row" style="animation-delay:'+(0.04*Math.min(this.timingScheduleData.indexOf(item),12))+'s"><div class="timing-result-meta"><span class="timing-result-tag">'+item.tag+'</span>'
      + '<span class="timing-result-time">'+item.val+'</span></div>'
      + (item.gap>0 ? '<span class="timing-gap-badge">'+item.gap+' min</span>' : '')
      + '</div>'
    ).join('')+'</div>';

    setTimeout(()=>{ this.dom.timingResultList.scrollIntoView({behavior:'smooth', block:'start'}); }, 60);
  }

  timingReset(){
    this.timingScheduleData = [];
    this.dom.timingResultList.innerHTML = '';
    this.dom.timingGapMapWrap.classList.add('hidden');
    this.dom.timingGapMap.innerHTML = '';
    vibrate(10);
  }

  /* =========================================================
     SPC SEAMER — port dari app standalone. Algoritma simulasi
     tren (mean-reversion random walk di spcSeamerGenerateStableValue)
     dan seluruh rumus parsing nilai TIDAK diubah, hanya dipasangkan
     ke komponen UI app utama + tema warna ikut light/dark mode.
     ========================================================= */
  SPC_SEAMER_PARAM_SPECS = {
    thickness: { title:'Seam Thickness', basePrefix:1, prefixStr:'1.', minLimit:1.15, maxLimit:1.35, stepSize:0.02, maxStep:0.018, fallbackValues:[1.27,1.25,1.29] },
    length: { title:'Seam Length', basePrefix:2, prefixStr:'2.', minLimit:2.50, maxLimit:2.80, stepSize:0.03, maxStep:0.025, fallbackValues:[2.65,2.62,2.68] },
    countersink: { title:'Countersink', basePrefix:5, prefixStr:'5.', minLimit:5.13, maxLimit:5.48, stepSize:0.03, maxStep:0.025, fallbackValues:[5.30,5.27,5.33] }
  };
  SPC_SEAMER_ROW_LABELS = ['A1','B1','C1','A2','B2','C2','A3','B3','C3','A4','B4','C4'];

  initSpcSeamer(){
    this.initSegmented(this.dom.spcSeamerParamSegmented, this.dom.spcSeamerParamIndicator, (p)=>this.spcSeamerSwitchParam(p), 'data-param');
    this.dom.spcSeamerResetBtn.addEventListener('click', ()=>this.spcSeamerReset());
    this.dom.spcSeamerGenerateBtn.addEventListener('click', ()=>this.spcSeamerGenerate());
    this.dom.spcSeamerPdfBtn.addEventListener('click', ()=>this.openSpcExportForm('seamer'));
    this.spcSeamerRenderInputTable();
  }

  spcSeamerGetCssVar(name){
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  spcSeamerSwitchParam(paramKey){
    this.spcSeamerParam = paramKey;
    const spec = this.SPC_SEAMER_PARAM_SPECS[paramKey];
    this.dom.spcSeamerInputTitle.textContent = 'Input Pengukuran ('+spec.title+')';
    this.dom.spcSeamerOutputTitle.textContent = 'Master Preview ('+spec.title+')';
    this.dom.spcSeamerInstruction.textContent = 'Ketik 2 angka di belakang koma (contoh: 27 untuk '+spec.prefixStr+'27)';
    this.spcSeamerReset();
    this.spcSeamerRenderInputTable();
  }

  /* Proteksi input hanya angka & pindah fokus otomatis: turun A->B->C lalu ke head berikutnya */
  spcSeamerHandleAutoTab(e){
    e.target.value = e.target.value.replace(/[^0-9]/g,'');
    if(e.target.value.length===2){
      const row = e.target.dataset.row, col = parseInt(e.target.dataset.col,10);
      let nextRow = '', nextCol = col;
      if(row==='A') nextRow='B';
      else if(row==='B') nextRow='C';
      else if(row==='C'){ if(col<8){ nextRow='A'; nextCol=col+1; } }
      if(nextRow!==''){
        const nextInput = this.dom.spcSeamerInputTableWrap.querySelector('input[data-row="'+nextRow+'"][data-col="'+nextCol+'"]');
        if(nextInput){ nextInput.focus(); nextInput.select(); } else { e.target.blur(); }
      } else { e.target.blur(); }
    }
  }

  spcSeamerRenderInputTable(){
    const spec = this.SPC_SEAMER_PARAM_SPECS[this.spcSeamerParam];
    let html = '<table class="spc-table"><thead><tr><th>Titik</th>';
    for(let i=1;i<=8;i++) html += '<th>H'+i+'</th>';
    html += '</tr></thead><tbody>';
    ['A','B','C'].forEach(point=>{
      const dotClass = point==='A' ? 'spc-dot-a' : (point==='B' ? 'spc-dot-b' : 'spc-dot-c');
      html += '<tr><td class="spc-row-label"><span class="spc-dot '+dotClass+'"></span>'+point+'</td>';
      for(let i=1;i<=8;i++){
        html += '<td><div class="spc-cell-wrap"><span class="spc-cell-prefix">'+spec.prefixStr+'</span>'
          + '<input type="text" class="spc-cell-input spc-seamer-input" data-row="'+point+'" data-col="'+i+'" placeholder="00" inputmode="none" autocomplete="off" maxlength="2"></div></td>';
      }
      html += '</tr>';
    });
    html += '</tbody></table>';
    this.dom.spcSeamerInputTableWrap.innerHTML = html;
    this.dom.spcSeamerInputTableWrap.querySelectorAll('.spc-seamer-input').forEach(inp=>{
      inp.addEventListener('input', (e)=>this.spcSeamerHandleAutoTab(e));
    });
  }

  /* Algoritma penyeimbang (mean reversion) — nilai berikutnya "ditarik" balik
     ke arah nilai anchor (titik awal) supaya tren tetap stabil di sekitar
     spesifikasi, bukan random murni. */
  spcSeamerGenerateStableValue(currentValue, anchor, maxDelta, minSpec, maxSpec){
    const reversionStrength = 0.55;
    const randomNoise = (Math.random() * (maxDelta * 2)) - maxDelta;
    const pullBack = (anchor - currentValue) * reversionStrength;
    let nextVal = currentValue + randomNoise + pullBack;
    if(nextVal < minSpec) nextVal = minSpec + (Math.random() * (maxDelta * 0.4));
    if(nextVal > maxSpec) nextVal = maxSpec - (Math.random() * (maxDelta * 0.4));
    return parseFloat(nextVal.toFixed(3));
  }

  spcSeamerGetParsedValue(row, col){
    const el = this.dom.spcSeamerInputTableWrap.querySelector('input[data-row="'+row+'"][data-col="'+col+'"]');
    if(!el || el.value==='') return null;
    const spec = this.SPC_SEAMER_PARAM_SPECS[this.spcSeamerParam];
    const rawVal = parseFloat(el.value);
    return spec.basePrefix + (rawVal/100);
  }

  spcSeamerGenerate(){
    const spec = this.SPC_SEAMER_PARAM_SPECS[this.spcSeamerParam];
    const inputs = this.dom.spcSeamerInputTableWrap.querySelectorAll('.spc-seamer-input');
    const hasData = Array.from(inputs).some(inp=>inp.value!=='');
    if(!hasData){ this.openAlert('Data Kosong', 'Isi data pengukurannya dulu ya, Bos!', [{text:'Oke', style:'cancel'}]); return; }

    this.dom.spcSeamerOutputWrap.classList.remove('hidden');
    this.dom.spcSeamerChartsWrap.innerHTML = '';
    Object.keys(this.spcSeamerCharts).forEach(key=>{ this.spcSeamerCharts[key].destroy(); delete this.spcSeamerCharts[key]; });

    const compiledData = {};
    let tableHtml = '<table class="spc-table spc-out-table"><thead><tr><th>Titik</th>';
    for(let i=1;i<=8;i++) tableHtml += '<th>H'+i+'</th>';
    tableHtml += '</tr></thead><tbody>';

    for(let i=1;i<=8;i++){
      const a1 = this.spcSeamerGetParsedValue('A',i) ?? spec.fallbackValues[0];
      const b1 = this.spcSeamerGetParsedValue('B',i) ?? spec.fallbackValues[1];
      const c1 = this.spcSeamerGetParsedValue('C',i) ?? spec.fallbackValues[2];

      const a2 = this.spcSeamerGenerateStableValue(a1, a1, spec.maxStep, spec.minLimit, spec.maxLimit);
      const a3 = this.spcSeamerGenerateStableValue(a2, a1, spec.maxStep, spec.minLimit, spec.maxLimit);
      const a4 = this.spcSeamerGenerateStableValue(a3, a1, spec.maxStep, spec.minLimit, spec.maxLimit);

      const b2 = this.spcSeamerGenerateStableValue(b1, b1, spec.maxStep, spec.minLimit, spec.maxLimit);
      const b3 = this.spcSeamerGenerateStableValue(b2, b1, spec.maxStep, spec.minLimit, spec.maxLimit);
      const b4 = this.spcSeamerGenerateStableValue(b3, b1, spec.maxStep, spec.minLimit, spec.maxLimit);

      const c2 = this.spcSeamerGenerateStableValue(c1, c1, spec.maxStep, spec.minLimit, spec.maxLimit);
      const c3 = this.spcSeamerGenerateStableValue(c2, c1, spec.maxStep, spec.minLimit, spec.maxLimit);
      const c4 = this.spcSeamerGenerateStableValue(c3, c1, spec.maxStep, spec.minLimit, spec.maxLimit);

      compiledData[i] = [a1,b1,c1,a2,b2,c2,a3,b3,c3,a4,b4,c4];

      this.dom.spcSeamerChartsWrap.insertAdjacentHTML('beforeend',
        '<div class="spc-charts-wrap-item">'
        + '<div class="spc-chart-title">HEAD '+i+' TREN</div>'
        + '<div class="card spc-chart-card"><div class="spc-chart-canvas-wrap"><canvas id="spcSeamerChart'+i+'"></canvas></div></div>'
        + '</div>'
      );
    }

    // Render tabel: lewati A1/B1/C1 (baris input asli), tampilkan titik hasil generate saja
    this.SPC_SEAMER_ROW_LABELS.forEach((lbl, rIdx)=>{
      if(rIdx<3) return;
      tableHtml += '<tr><td class="spc-out-row-label">'+lbl+'</td>';
      for(let i=1;i<=8;i++) tableHtml += '<td>'+compiledData[i][rIdx].toFixed(2)+'</td>';
      tableHtml += '</tr>';
      if(lbl.includes('C') && rIdx<this.SPC_SEAMER_ROW_LABELS.length-1){
        tableHtml += '<tr class="spc-empty-divider"><td colspan="9"></td></tr>';
      }
    });
    tableHtml += '</tbody></table>';
    this.dom.spcSeamerOutputTableWrap.innerHTML = tableHtml;

    for(let i=1;i<=8;i++){
      this.spcSeamerCreateChart('spcSeamerChart'+i, this.SPC_SEAMER_ROW_LABELS, compiledData[i], 'Head '+i, spec);
    }

    this.spcSeamerLastResult = { param: this.spcSeamerParam, compiledData };
    vibrate(10);
    setTimeout(()=>{ this.dom.spcSeamerOutputWrap.scrollIntoView({behavior:'smooth', block:'start'}); }, 60);
  }

  spcSeamerCreateChart(canvasId, labels, data, label, spec){
    const canvas = document.getElementById(canvasId);
    if(!canvas || typeof Chart==='undefined') return;
    const accent = this.spcSeamerGetCssVar('--accent') || '#FF8F1F';
    const labelColor = this.spcSeamerGetCssVar('--label-2') || '#6C6C70';
    const gridColor = this.spcSeamerGetCssVar('--separator') || 'rgba(60,60,67,.22)';
    const ctx = canvas.getContext('2d');
    this.spcSeamerCharts[canvasId] = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets: [{
        label, data,
        borderColor: accent, borderWidth: 3, tension: 0.1, fill: false,
        pointBackgroundColor: this.spcSeamerGetCssVar('--bg-elev') || '#fff',
        pointBorderColor: accent, pointBorderWidth: 2, pointRadius: 4, pointHoverRadius: 6
      }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          y: {
            min: spec.minLimit, max: spec.maxLimit,
            title: { display:true, text: spec.title.toUpperCase()+' (mm)', color: labelColor, font: { weight:'700', size:9 } },
            ticks: { stepSize: spec.stepSize, autoSkip:false, color: labelColor, font:{ size:9 }, callback: val=>val.toFixed(2) },
            grid: { color: gridColor, drawBorder:false }
          },
          x: { ticks: { color: labelColor, font:{ weight:'700', size:9 } }, grid: { display:false } }
        },
        plugins: {
          legend: { display:false },
          tooltip: { backgroundColor:'rgba(26,32,44,0.9)', padding:8, borderRadius:8, callbacks:{ label: ctx=>' '+ctx.dataset.label+': '+ctx.parsed.y.toFixed(2)+' mm' } }
        }
      }
    });
  }

  spcSeamerReset(){
    this.dom.spcSeamerInputTableWrap.querySelectorAll('.spc-seamer-input').forEach(inp=>inp.value='');
    this.dom.spcSeamerOutputWrap.classList.add('hidden');
    this.dom.spcSeamerOutputTableWrap.innerHTML = '';
    this.dom.spcSeamerChartsWrap.innerHTML = '';
    Object.keys(this.spcSeamerCharts).forEach(key=>this.spcSeamerCharts[key].destroy());
    this.spcSeamerCharts = {};
    this.spcSeamerLastResult = null;
    vibrate(10);
  }

  /* =========================================================
     SPC SLITTER — port dari app standalone. Tiga parameter beda
     struktur (BB Height/Length pakai toggle Lajur 9; Unsquarness
     pakai layout Kanan/Kiri A/B per pocket). Algoritma simulasi
     tren, pewarnaan status titik (getStatusColor), dan plugin
     garis pembatas pocket di grafik gabungan TIDAK diubah.
     ========================================================= */
  SPC_SLITTER_PARAM_SPECS = {
    height: { title:'Bodyblank Height', basePrefix:107, prefixStr:'107.', minLimit:107.65, maxLimit:107.75, stepSize:0.01, maxStep:0.007, fallbackVal:70 },
    length: { title:'Bodyblank Length', basePrefix:165, prefixStr:'165.', minLimit:165.15, maxLimit:165.25, stepSize:0.01, maxStep:0.007, fallbackVal:20 },
    unsquarness: { title:'Unsquarness', basePrefix:0, prefixStr:'', minLimit:-0.08, maxLimit:0.08, stepSize:0.01, maxStep:0.015, fallbackVal:0 }
  };

  initSpcSlitter(){
    this.initSegmented(this.dom.spcSlitterParamSegmented, this.dom.spcSlitterParamIndicator, (p)=>this.spcSlitterSwitchParam(p), 'data-param');
    this.dom.spcSlitterResetBtn.addEventListener('click', ()=>this.spcSlitterReset());
    this.dom.spcSlitterGenerateBtn.addEventListener('click', ()=>this.spcSlitterGenerate());
    this.dom.spcSlitterPdfBtn.addEventListener('click', ()=>this.openSpcExportForm('slitter'));
    this.dom.spcSlitterLajur9Toggle.addEventListener('change', ()=>{ vibrate(10); this.spcSlitterRenderInputTable(); });
    this.spcSlitterRegisterPocketDividerPlugin();
    this.spcSlitterRenderInputTable();
  }

  /* Plugin Chart.js kustom: gambar garis putus-putus pembatas antar pocket
     + label "POCKET N" di grafik gabungan Unsquarness (48 titik data).
     Didaftarkan sekali saja secara global ke Chart.js. */
  spcSlitterRegisterPocketDividerPlugin(){
    if(this._pocketDividerRegistered || typeof Chart==='undefined') return;
    this._pocketDividerRegistered = true;
    const self = this;
    Chart.register({
      id: 'pocketDivider',
      afterDraw: (chart)=>{
        if(chart.data.labels.length !== 48) return;
        const { ctx, chartArea: { top, bottom }, scales: { x } } = chart;
        ctx.save();
        ctx.strokeStyle = self.spcSeamerGetCssVar('--label-3') || '#a0aec0';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5,5]);
        for(let i=1;i<=5;i++){
          const xPos = (x.getPixelForTick(i*8-1) + x.getPixelForTick(i*8)) / 2;
          ctx.beginPath(); ctx.moveTo(xPos, top); ctx.lineTo(xPos, bottom); ctx.stroke();
        }
        ctx.fillStyle = self.spcSeamerGetCssVar('--label') || '#4a5568';
        ctx.font = 'bold 11px system-ui';
        ctx.textAlign = 'center';
        for(let i=0;i<6;i++){
          const tickMid = i*8+3;
          const xPos = x.getPixelForTick(tickMid) + (x.getPixelForTick(tickMid+1)-x.getPixelForTick(tickMid))/2;
          ctx.fillText('POCKET '+(i+1), xPos, top+15);
        }
        ctx.restore();
      }
    });
  }

  spcSlitterSwitchParam(paramKey){
    this.spcSlitterParam = paramKey;
    const spec = this.SPC_SLITTER_PARAM_SPECS[paramKey];
    this.dom.spcSlitterInputTitle.textContent = 'Input ('+spec.title+')';
    this.dom.spcSlitterOutputTitle.textContent = 'Master Preview ('+spec.title+')';
    if(paramKey==='unsquarness'){
      this.dom.spcSlitterLajur9Wrapper.classList.add('hidden');
      this.dom.spcSlitterInstruction.textContent = 'Ketik nilai (contoh: 5 untuk 0.05, -8 untuk -0.08)';
    } else if(paramKey==='length'){
      // Body Blank Length cuma punya 6 titik (beda dari Height yang 8/9) — toggle Lajur 9 tidak relevan.
      this.dom.spcSlitterLajur9Wrapper.classList.add('hidden');
      this.dom.spcSlitterInstruction.textContent = 'Ketik 2 digit belakang koma (contoh: 68 untuk '+spec.prefixStr+'68)';
    } else {
      this.dom.spcSlitterLajur9Wrapper.classList.remove('hidden');
      this.dom.spcSlitterInstruction.textContent = 'Ketik 2 digit belakang koma (contoh: 68 untuk '+spec.prefixStr+'68)';
    }
    this.spcSlitterReset();
    this.spcSlitterRenderInputTable();
  }

  /* Body Blank Height pakai toggle Lajur 9 (8 atau 9 kolom). Body Blank
     Length SELALU 6 kolom saja — tidak ada varian 8/9 untuk parameter ini. */
  spcSlitterGetTotalCols(){
    if(this.spcSlitterParam==='height') return this.dom.spcSlitterLajur9Toggle.checked ? 9 : 8;
    if(this.spcSlitterParam==='length') return 6;
    return 8;
  }

  /* Proteksi input & pindah fokus otomatis — beda alur per parameter:
     Height/Length turun A->B->C lalu ke lajur berikutnya (menghormati
     toggle Lajur 9); Unsquarness muter KananA->KananB->KiriA->KiriB
     lalu ke pocket berikutnya, dan boleh pakai tanda minus. */
  spcSlitterHandleAutoTab(e){
    if(this.spcSlitterParam==='unsquarness'){
      e.target.value = e.target.value.replace(/[^0-9-]/g,'').replace(/(?!^)-/g,'');
    } else {
      e.target.value = e.target.value.replace(/[^0-9]/g,'');
    }
    const val = e.target.value;
    const targetLength = (this.spcSlitterParam==='unsquarness' && val.includes('-')) ? 3 : 2;
    if(val.length===targetLength){
      const row = e.target.dataset.row, col = parseInt(e.target.dataset.col,10);
      let nextRow='', nextCol=col;
      if(this.spcSlitterParam==='height' || this.spcSlitterParam==='length'){
        const maxCol = this.spcSlitterGetTotalCols();
        if(row==='A') nextRow='B';
        else if(row==='B') nextRow='C';
        else if(row==='C'){ if(col<maxCol){ nextRow='A'; nextCol=col+1; } }
      } else if(this.spcSlitterParam==='unsquarness'){
        const maxCol = 6;
        if(row==='KananA') nextRow='KananB';
        else if(row==='KananB') nextRow='KiriA';
        else if(row==='KiriA') nextRow='KiriB';
        else if(row==='KiriB'){ if(col<maxCol){ nextRow='KananA'; nextCol=col+1; } }
      }
      if(nextRow!==''){
        const nextInput = this.dom.spcSlitterInputTableWrap.querySelector('input[data-row="'+nextRow+'"][data-col="'+nextCol+'"]');
        if(nextInput){ nextInput.focus(); nextInput.select(); } else { e.target.blur(); }
      } else { e.target.blur(); }
    }
  }

  spcSlitterRenderInputTable(){
    const spec = this.SPC_SLITTER_PARAM_SPECS[this.spcSlitterParam];
    let html = '<table class="spc-table"><thead><tr><th>Titik</th>';
    if(this.spcSlitterParam==='height' || this.spcSlitterParam==='length'){
      const totalCols = this.spcSlitterGetTotalCols();
      for(let i=1;i<=totalCols;i++) html += '<th>L'+i+'</th>';
      html += '</tr></thead><tbody>';
      ['A','B','C'].forEach(point=>{
        const dotClass = point==='A' ? 'spc-slitter-dot-a' : (point==='B' ? 'spc-slitter-dot-b' : 'spc-slitter-dot-c');
        html += '<tr><td class="spc-row-label"><span class="spc-dot '+dotClass+'"></span>'+point+'</td>';
        for(let i=1;i<=totalCols;i++){
          html += '<td><div class="spc-cell-wrap"><span class="spc-cell-prefix">'+spec.prefixStr+'</span>'
            + '<input type="text" class="spc-cell-input spc-slitter-input" data-row="'+point+'" data-col="'+i+'" placeholder="00" inputmode="none" autocomplete="off"></div></td>';
        }
        html += '</tr>';
      });
    } else {
      for(let i=1;i<=6;i++) html += '<th>P'+i+'</th>';
      html += '</tr></thead><tbody>';
      const rows = [{id:'KananA',label:'Kn A'},{id:'KananB',label:'Kn B'},{id:'KiriA',label:'Kr A'},{id:'KiriB',label:'Kr B'}];
      rows.forEach(r=>{
        const dotClass = r.id.includes('A') ? 'spc-slitter-dot-a' : 'spc-slitter-dot-b';
        html += '<tr><td class="spc-row-label"><span class="spc-dot '+dotClass+'"></span>'+r.label+'</td>';
        for(let i=1;i<=6;i++){
          html += '<td><div class="spc-cell-wrap"><input type="text" class="spc-cell-input spc-cell-input-center spc-slitter-input" data-row="'+r.id+'" data-col="'+i+'" placeholder="0" inputmode="none" autocomplete="off" data-kp="neg"></div></td>';
        }
        html += '</tr>';
      });
    }
    html += '</tbody></table>';
    this.dom.spcSlitterInputTableWrap.innerHTML = html;
    this.dom.spcSlitterInputTableWrap.querySelectorAll('.spc-slitter-input').forEach(inp=>{
      inp.addEventListener('input', (e)=>this.spcSlitterHandleAutoTab(e));
    });
  }

  spcSlitterGetParsedValue(row, col){
    const el = this.dom.spcSlitterInputTableWrap.querySelector('input[data-row="'+row+'"][data-col="'+col+'"]');
    if(!el || el.value==='') return null;
    const spec = this.SPC_SLITTER_PARAM_SPECS[this.spcSlitterParam];
    const rawVal = parseFloat(el.value);
    return this.spcSlitterParam==='unsquarness' ? rawVal/100 : spec.basePrefix + (rawVal/100);
  }

  /* Sama seperti algoritma Seamer, bedanya di sini presisi dibulatkan
     2 desimal (bukan 3) — persis seperti kode aslinya. */
  spcSlitterGenerateStableValue(currentValue, anchor, maxDelta, minSpec, maxSpec){
    const reversionStrength = 0.55;
    const randomNoise = (Math.random() * (maxDelta * 2)) - maxDelta;
    const pullBack = (anchor - currentValue) * reversionStrength;
    let nextVal = currentValue + randomNoise + pullBack;
    if(nextVal < minSpec) nextVal = minSpec + (Math.random() * (maxDelta * 0.4));
    if(nextVal > maxSpec) nextVal = maxSpec - (Math.random() * (maxDelta * 0.4));
    return parseFloat(nextVal.toFixed(2));
  }

  /* Warna status titik di grafik — kuning kalau dekat batas toleransi,
     hijau kalau aman. Ambang batas literal sesuai spesifikasi asli. */
  spcSlitterGetStatusColor(val, param){
    if(val===null || val===undefined) return 'transparent';
    const v = parseFloat(val.toFixed(2));
    if(param==='height'){ if(v<=107.66 || v>=107.74) return '#f1c40f'; return '#2ecc71'; }
    if(param==='length'){ if(v<=165.16 || v>=165.24) return '#f1c40f'; return '#2ecc71'; }
    if(param==='unsquarness'){ if((v>=-0.08 && v<=-0.05) || (v>=0.05 && v<=0.08)) return '#f1c40f'; return '#2ecc71'; }
    return '#2ecc71';
  }

  spcSlitterGenerate(){
    const spec = this.SPC_SLITTER_PARAM_SPECS[this.spcSlitterParam];
    const inputs = this.dom.spcSlitterInputTableWrap.querySelectorAll('.spc-slitter-input');
    const hasData = Array.from(inputs).some(inp=>inp.value!=='');
    if(!hasData){ this.openAlert('Data Kosong', 'Isi data pengukurannya dulu ya, Bos!', [{text:'Oke', style:'cancel'}]); return; }

    this.dom.spcSlitterOutputWrap.classList.remove('hidden');
    this.dom.spcSlitterChartsWrap.innerHTML = '';
    Object.keys(this.spcSlitterCharts).forEach(key=>{ this.spcSlitterCharts[key].destroy(); delete this.spcSlitterCharts[key]; });

    const tableContainer = this.dom.spcSlitterOutputTableWrap;
    const graphContainer = this.dom.spcSlitterChartsWrap;
    const accent = this.spcSeamerGetCssVar('--accent') || '#FF8F1F';

    if(this.spcSlitterParam==='height' || this.spcSlitterParam==='length'){
      const useLajur9 = this.spcSlitterParam==='height' ? this.dom.spcSlitterLajur9Toggle.checked : false;
      const totalCols = this.spcSlitterGetTotalCols();
      const labels = ['A1','B1','C1','A2','B2','C2','A3','B3','C3','A4','B4','C4'];
      const compiledData = {};

      let tableHtml = '<table class="spc-table spc-out-table"><thead><tr><th>Titik</th>';
      for(let i=1;i<=totalCols;i++) tableHtml += '<th>L'+i+'</th>';
      tableHtml += '</tr></thead><tbody>';

      for(let i=1;i<=totalCols;i++){
        const fallback = spec.basePrefix + (spec.fallbackVal/100);
        const a1 = this.spcSlitterGetParsedValue('A',i) ?? fallback;
        const b1 = this.spcSlitterGetParsedValue('B',i) ?? fallback;
        const c1 = this.spcSlitterGetParsedValue('C',i) ?? fallback;

        const a2 = this.spcSlitterGenerateStableValue(a1,a1,spec.maxStep,spec.minLimit,spec.maxLimit);
        const a3 = this.spcSlitterGenerateStableValue(a2,a1,spec.maxStep,spec.minLimit,spec.maxLimit);
        const a4 = this.spcSlitterGenerateStableValue(a3,a1,spec.maxStep,spec.minLimit,spec.maxLimit);

        const b2 = this.spcSlitterGenerateStableValue(b1,b1,spec.maxStep,spec.minLimit,spec.maxLimit);
        const b3 = this.spcSlitterGenerateStableValue(b2,b1,spec.maxStep,spec.minLimit,spec.maxLimit);
        const b4 = this.spcSlitterGenerateStableValue(b3,b1,spec.maxStep,spec.minLimit,spec.maxLimit);

        const c2 = this.spcSlitterGenerateStableValue(c1,c1,spec.maxStep,spec.minLimit,spec.maxLimit);
        const c3 = this.spcSlitterGenerateStableValue(c2,c1,spec.maxStep,spec.minLimit,spec.maxLimit);
        const c4 = this.spcSlitterGenerateStableValue(c3,c1,spec.maxStep,spec.minLimit,spec.maxLimit);

        compiledData[i] = [a1,b1,c1,a2,b2,c2,a3,b3,c3,a4,b4,c4];

        graphContainer.insertAdjacentHTML('beforeend',
          '<div class="spc-charts-wrap-item">'
          + '<div class="spc-chart-title">LAJUR '+i+' TREN</div>'
          + '<div class="card spc-chart-card"><div class="spc-chart-canvas-wrap"><canvas id="spcSlitterChart'+i+'"></canvas></div></div>'
          + '</div>'
        );
      }

      labels.forEach((lbl, rIdx)=>{
        if(rIdx<3) return;
        tableHtml += '<tr><td class="spc-out-row-label">'+lbl+'</td>';
        for(let i=1;i<=totalCols;i++) tableHtml += '<td>'+compiledData[i][rIdx].toFixed(2)+'</td>';
        tableHtml += '</tr>';
        if(lbl.includes('C') && rIdx<labels.length-1){
          tableHtml += '<tr class="spc-empty-divider"><td colspan="'+(totalCols+1)+'"></td></tr>';
        }
      });
      tableHtml += '</tbody></table>';
      tableContainer.innerHTML = tableHtml;

      for(let i=1;i<=totalCols;i++){
        this.spcSlitterCreateChart('spcSlitterChart'+i, labels, [{label:'Lajur '+i, data:compiledData[i], color:accent}], spec, false);
      }
      this.spcSlitterLastResult = { param: this.spcSlitterParam, compiledData, useLajur9 };
    } else {
      const compiledData = { KananA:[], KananB:[], KiriA:[], KiriB:[] };
      ['Kanan','Kiri'].forEach(sisi=>{
        for(let i=1;i<=6;i++){
          const a1 = this.spcSlitterGetParsedValue(sisi+'A', i) ?? (spec.fallbackVal/100);
          const b1 = this.spcSlitterGetParsedValue(sisi+'B', i) ?? (spec.fallbackVal/100);
          const aData=[a1], bData=[b1];
          for(let step=0; step<3; step++){
            aData.push(this.spcSlitterGenerateStableValue(aData[step], a1, spec.maxStep, spec.minLimit, spec.maxLimit));
            bData.push(this.spcSlitterGenerateStableValue(bData[step], b1, spec.maxStep, spec.minLimit, spec.maxLimit));
          }
          compiledData[sisi+'A'][i] = aData;
          compiledData[sisi+'B'][i] = bData;
        }
      });

      let tableHtml = '<table class="spc-table spc-out-table"><thead><tr>'
        + '<th>Pocket (Sisi)</th>'
        + '<th>A2</th><th class="spc-block-divider">B2</th>'
        + '<th>A3</th><th class="spc-block-divider">B3</th>'
        + '<th>A4</th><th>B4</th>'
        + '</tr></thead><tbody>';

      for(let p=1;p<=6;p++){
        ['Kanan','Kiri'].forEach(sisi=>{
          const lblName = 'Pocket '+p+' ('+(sisi==='Kanan'?'Kn':'Kr')+')';
          const dataA = compiledData[sisi+'A'][p];
          const dataB = compiledData[sisi+'B'][p];
          tableHtml += '<tr><td class="spc-out-row-label">'+lblName+'</td>';
          for(let step=1; step<4; step++){
            const divClass = step<3 ? ' class="spc-block-divider"' : '';
            tableHtml += '<td>'+dataA[step].toFixed(2)+'</td>';
            tableHtml += '<td'+divClass+'>'+dataB[step].toFixed(2)+'</td>';
          }
          tableHtml += '</tr>';
        });
        if(p<6) tableHtml += '<tr class="spc-empty-divider"><td colspan="7"></td></tr>';
      }
      tableHtml += '</tbody></table>';
      tableContainer.innerHTML = tableHtml;

      ['Kanan','Kiri'].forEach(sisi=>{
        const uLabels=[], chartDataA=[], chartDataB=[];
        for(let i=1;i<=6;i++){
          const rawA = compiledData[sisi+'A'][i];
          const rawB = compiledData[sisi+'B'][i];
          for(let j=0;j<4;j++){
            uLabels.push('A'+(j+1)); chartDataA.push(rawA[j]); chartDataB.push(null);
            uLabels.push('B'+(j+1)); chartDataA.push(null); chartDataB.push(rawB[j]);
          }
        }
        const cId = 'spcSlitterChart_'+sisi+'_merged';
        graphContainer.insertAdjacentHTML('beforeend',
          '<div class="spc-charts-wrap-item">'
          + '<div class="spc-chart-title">GRAFIK GABUNGAN 6 POCKET ('+sisi.toUpperCase()+')</div>'
          + '<div class="card spc-chart-card"><div class="spc-chart-scroll"><div class="spc-chart-canvas-wrap-wide"><canvas id="'+cId+'"></canvas></div></div></div>'
          + '</div>'
        );
        const datasets = [
          { label:'Sisi A', data:chartDataA, color:accent },
          { label:'Sisi B', data:chartDataB, color:'#9b59b6' }
        ];
        setTimeout(()=>{ this.spcSlitterCreateChart(cId, uLabels, datasets, spec, true); }, 50);
      });
      this.spcSlitterLastResult = { param: this.spcSlitterParam, compiledData };
    }

    vibrate(10);
    setTimeout(()=>{ this.dom.spcSlitterOutputWrap.scrollIntoView({behavior:'smooth', block:'start'}); }, 60);
  }

  spcSlitterCreateChart(canvasId, labels, datasetsData, spec, isWideMode){
    const canvas = document.getElementById(canvasId);
    if(!canvas || typeof Chart==='undefined') return;
    const labelColor = this.spcSeamerGetCssVar('--label-2') || '#718096';
    const gridColor = this.spcSeamerGetCssVar('--separator') || 'rgba(203,213,224,.5)';
    const legendColor = this.spcSeamerGetCssVar('--label') || '#4a5568';
    const ctx = canvas.getContext('2d');
    const datasets = datasetsData.map(d=>{
      const pointColors = d.data.map(val=>this.spcSlitterGetStatusColor(val, this.spcSlitterParam));
      return {
        label: d.label, data: d.data, borderColor: d.color, borderWidth: 2.5, tension: 0.1, fill: false,
        pointBackgroundColor: pointColors, pointBorderColor: '#ffffff', pointBorderWidth: 1.5,
        pointRadius: 5, pointHoverRadius: 7, spanGaps: isWideMode,
        segment: isWideMode ? {
          borderColor: (segCtx)=>{
            if(Math.floor(segCtx.p0DataIndex/8) !== Math.floor(segCtx.p1DataIndex/8)) return 'transparent';
            return d.color;
          }
        } : undefined
      };
    });
    this.spcSlitterCharts[canvasId] = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        scales: {
          y: {
            min: spec.minLimit, max: spec.maxLimit,
            title: { display:true, text: spec.title.toUpperCase()+' (mm)', color:labelColor, font:{weight:'700',size:9} },
            ticks: { stepSize: spec.stepSize, autoSkip:false, color:labelColor, font:{size:9}, callback: val=>val.toFixed(2) },
            grid: { color: gridColor, drawBorder:false }
          },
          x: { ticks: { color:labelColor, font:{weight:'700',size:9} }, grid: { display:false } }
        },
        plugins: {
          legend: { display:true, labels:{ color:legendColor, font:{size:10,weight:'600'}, usePointStyle:true } },
          tooltip: { backgroundColor:'rgba(26,32,44,0.9)', padding:8, borderRadius:8, callbacks:{ label: tctx=>' '+tctx.dataset.label+': '+tctx.parsed.y.toFixed(2) } }
        }
      }
    });
  }

  spcSlitterReset(){
    this.dom.spcSlitterInputTableWrap.querySelectorAll('.spc-slitter-input').forEach(inp=>inp.value='');
    this.dom.spcSlitterOutputWrap.classList.add('hidden');
    this.dom.spcSlitterOutputTableWrap.innerHTML = '';
    this.dom.spcSlitterChartsWrap.innerHTML = '';
    Object.keys(this.spcSlitterCharts).forEach(key=>this.spcSlitterCharts[key].destroy());
    this.spcSlitterCharts = {};
    this.spcSlitterLastResult = null;
    vibrate(10);
  }

  /* =========================================================
     SPC SHEET EXPORT — Seamer & Slitter
     Menulis hasil "Generate Tren" ke spreadsheet SPC_OTB_BARU
     (sheet "SEAMER 52 Warna" / "SLITTER 52 KURMA 107.70") lewat
     Apps Script, lalu generate & download PDF dari sheet itu.
     Export berjalan PER-PARAMETER (sesuai tab aktif saat Generate
     terakhir dijalankan) — cuma kolom parameter itu yang ditulis;
     parameter lain & baris Pengukuran yang tidak dicentang di
     checklist TIDAK disentuh/dihapus.
     ========================================================= */
  openSpcExportForm(appKind){
    const lastResult = appKind==='seamer' ? this.spcSeamerLastResult : this.spcSlitterLastResult;
    if(!lastResult){ this.showToast('Generate Tren dulu sebelum export'); return; }
    const todayStr = new Date().toLocaleDateString('id-ID', {day:'2-digit', month:'2-digit', year:'numeric'});
    const h = (appKind==='seamer' ? this._spcSeamerHeaderData : this._spcSlitterHeaderData) || {};
    const checklistHtml = [1,2,3,4].map(k=>
      '<label class="spc-check-row"><input type="checkbox" class="spc-check-input" data-check="'+k+'" checked><span>Pengukuran ke-'+k+'</span></label>'
    ).join('');
    const html = '<div class="dev-login-form">'
      + '<div class="dev-login-field"><label>Tanggal</label><input type="text" id="spcExpTanggal" value="'+todayStr+'"></div>'
      + '<div class="dev-login-field"><label>Design</label><input type="text" id="spcExpDesign" value="'+(h.design||'').replace(/"/g,'&quot;')+'"></div>'
      + '<div class="dev-login-field"><label>Line</label><input type="text" id="spcExpLine" value="'+(h.line||'').replace(/"/g,'&quot;')+'"></div>'
      + '<div class="dev-login-field"><label>Size</label><input type="text" id="spcExpSize" value="'+(h.size||'').replace(/"/g,'&quot;')+'"></div>'
      + '<div class="dev-login-field"><label>Tulis Data Pengukuran Ke-</label><div class="spc-check-list">'+checklistHtml+'</div></div>'
      + '<div class="dev-login-error" id="spcExpError"></div>'
      + '<button class="btn btn-primary" id="spcExpSubmitBtn">Export</button>'
      + '</div>';
    this.openSheet('Export ke Sheet', html, ()=>{
      document.getElementById('spcExpSubmitBtn').addEventListener('click', ()=>this.handleSpcExportSubmit(appKind));
    });
  }

  async handleSpcExportSubmit(appKind){
    const val = id=>document.getElementById(id).value.trim();
    const errEl = document.getElementById('spcExpError');
    errEl.textContent = '';
    const header = { tanggal: val('spcExpTanggal'), design: val('spcExpDesign'), line: val('spcExpLine'), size: val('spcExpSize') };
    const checks = Array.from(document.querySelectorAll('.spc-check-input')).filter(c=>c.checked).map(c=>parseInt(c.dataset.check,10));
    if(checks.length===0){ errEl.textContent = 'Pilih minimal 1 pengukuran.'; return; }
    if(appKind==='seamer') this._spcSeamerHeaderData = header; else this._spcSlitterHeaderData = header;

    if(!window.SPC_SHEETS_WEBAPP_URL || window.SPC_SHEETS_WEBAPP_URL.indexOf('GANTI_')===0){
      errEl.textContent = 'URL Apps Script belum diisi di spc-sheets-config.js (lihat SPC_SHEETS_SETUP.md).';
      return;
    }

    const btn = document.getElementById('spcExpSubmitBtn');
    const originalHTML = btn.innerHTML;
    btn.innerHTML = '<span class="spinner"></span><span>Menulis data ke Sheet…</span>';
    btn.setAttribute('disabled','');

    // Buka tab kosong SEKARANG juga (masih di dalam event klik user) supaya
    // tidak kena popup-blocker browser. URL PDF-nya baru diisi belakangan,
    // setelah server konfirmasi data berhasil ditulis.
    const pdfWindow = window.open('', '_blank');

    try{
      const payload = appKind==='seamer' ? this.buildSpcSeamerPayload(header, checks) : this.buildSpcSlitterPayload(header, checks);
      const res = await fetch(window.SPC_SHEETS_WEBAPP_URL, {
        method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify(payload)
      });
      const data = await res.json();
      if(!data || !data.success || !data.exportUrl) throw new Error(data && data.error ? data.error : 'Respons server tidak valid');

      if(pdfWindow && !pdfWindow.closed){
        pdfWindow.location.href = data.exportUrl;
      } else {
        // Fallback kalau tab sempat diblokir: buka lagi langsung.
        window.open(data.exportUrl, '_blank');
      }

      this.closeSheet();
      this.showToast(data.cellsWritten+' sel tertulis ke Sheet — PDF dibuka di tab baru', 'ok');
      vibrate(12);
    }catch(err){
      console.error(err);
      if(pdfWindow && !pdfWindow.closed) pdfWindow.close();
      const isNetworkErr = /failed to fetch/i.test(err.message||'');
      errEl.textContent = isNetworkErr
        ? 'Gagal terhubung ke Apps Script. Kemungkinan besar: (1) deployment belum dibuat lewat "Deploy → New deployment" (klik Save saja tidak cukup), atau (2) izin akses deployment bukan "Anyone". Cek SPC_SHEETS_SETUP.md bagian Troubleshooting.'
        : 'Gagal: '+(err.message||'periksa koneksi & URL Apps Script');
      btn.innerHTML = originalHTML;
      btn.removeAttribute('disabled');
    }
  }

  buildSpcSeamerPayload(header, checks){
    const { param, compiledData } = this.spcSeamerLastResult;
    const pockets = {};
    for(let i=1;i<=8;i++) pockets[i] = compiledData[i];
    return { target:'seamer52warna', parameter: param, header, selectedChecks: checks, pockets };
  }

  buildSpcSlitterPayload(header, checks){
    const { param, compiledData, useLajur9 } = this.spcSlitterLastResult;
    if(param==='height' || param==='length'){
      const pockets = {};
      const totalCols = param==='length' ? 6 : (useLajur9 ? 9 : 8);
      for(let i=1;i<=totalCols;i++) pockets[i] = compiledData[i];
      return { target:'slitter52kurma', parameter: param, header, selectedChecks: checks, useLajur9: !!useLajur9, pockets };
    }
    const squareness = { kiri:{}, kanan:{} };
    for(let i=1;i<=6;i++){
      squareness.kiri[i] = { a: compiledData['KiriA'][i], b: compiledData['KiriB'][i] };
      squareness.kanan[i] = { a: compiledData['KananA'][i], b: compiledData['KananB'][i] };
    }
    return { target:'slitter52kurma', parameter:'unsquarness', header, selectedChecks: checks, squareness };
  }

  /* =========================================================
     DEVELOPER MODE ACCESS
     - Ketuk logo aplikasi (brand badge) 5x berturut-turut dalam
       2.5 detik untuk memunculkan form login developer.
     - Login memakai Firebase Authentication (bukan sekadar cek
       string di JS) supaya akses BACA log log benar-benar dibatasi
       lewat Firestore Security Rules di sisi server.
     - Mapping: username "9Fathur_" -> email akun Firebase Auth
       "9fathur_@dscalc.local" (Firebase Auth butuh format email).
       Buat akun ini di Firebase Console > Authentication > Users.
     ========================================================= */
  initDevAccess(){
    let tapCount = 0, tapTimer = null;
    const onTap = ()=>{
      tapCount++;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(()=>{ tapCount = 0; }, 2500);
      if(tapCount>=5){ tapCount = 0; this.openDevLogin(); }
    };
    this.dom.brandBadge.addEventListener('click', onTap);
    this.dom.appLockIcon.addEventListener('click', onTap);
    this.dom.appLockMenuBtn.addEventListener('click', ()=>document.getElementById('appMenuBtn').click());
    document.getElementById('devLocksBtn').addEventListener('click', ()=>this.openAppLocksManager());
    document.getElementById('devStdBtn').addEventListener('click', ()=>this.openDsStandardsManager());
    document.getElementById('devUsageBtn').addEventListener('click', ()=>this.openUsageChart());
    const menu = document.getElementById('devMenu'), menuBtn = document.getElementById('devMenuBtn');
    const setMenu = (open)=>{ menu.classList.toggle('show', open); menuBtn.setAttribute('aria-expanded', String(open)); };
    menuBtn.addEventListener('click', (e)=>{ e.stopPropagation(); setMenu(!menu.classList.contains('show')); });
    menu.addEventListener('click', (e)=>{ if(e.target.closest('.dev-menu-item')) setMenu(false); });
    document.addEventListener('pointerdown', (e)=>{ if(menu.classList.contains('show') && !e.target.closest('.dev-menu-wrap')) setMenu(false); });
    this.dom.devRefreshBtn.addEventListener('click', ()=>{ vibrate(6); this.renderDevDashboard(); });
    this.dom.devBlockedListBtn.addEventListener('click', ()=>this.openBlockedDevicesManager());
    document.getElementById('devDevicesBtn').addEventListener('click', ()=>this.openDevicesManager());
    this.dom.devClearAllBtn.addEventListener('click', ()=>this.handleDevClearAll());
    this.dom.devLogoutBtn.addEventListener('click', ()=>this.closeDevPanel());
  }

  openDevLogin(){
    vibrate(10);
    const html = '<div class="dev-login-form">'
      + '<div class="dev-login-field"><label>Username</label><input type="text" id="devUsername" autocomplete="off" autocapitalize="off"></div>'
      + '<div class="dev-login-field"><label>Password</label><input type="password" id="devPassword" autocomplete="off"></div>'
      + '<div class="dev-login-error" id="devLoginError"></div>'
      + '<button class="btn btn-primary" id="devLoginSubmit">Masuk</button>'
      + '</div>';
    this.openSheet('Developer Access', html, (body)=>{
      body.querySelector('#devLoginSubmit').addEventListener('click', ()=>this.handleDevLogin());
      body.querySelector('#devPassword').addEventListener('keydown', (e)=>{ if(e.key==='Enter') this.handleDevLogin(); });
      body.querySelector('#devUsername').focus();
    });
  }

  async handleDevLogin(){
    const userEl = document.getElementById('devUsername');
    const passEl = document.getElementById('devPassword');
    const errEl = document.getElementById('devLoginError');
    if(!userEl || !passEl) return;
    const user = userEl.value.trim();
    const pass = passEl.value;
    errEl.textContent = '';
    if(!user || !pass){ errEl.textContent = 'Isi username & password.'; return; }
    if(!window.firebaseAuth){ errEl.textContent = 'Firebase belum dikonfigurasi (lihat firebase-config.js).'; return; }
    const email = user.toLowerCase() + '@dscalc.local';
    try{
      await window.firebaseAuth.signInWithEmailAndPassword(email, pass);
      this.closeSheet();
      vibrate(12);
      this.applyAppLock();
      this.openDevPanel();
    }catch(err){
      errEl.textContent = 'Username atau password salah.';
      vibrate([10,30,10]);
    }
  }

  openDevPanel(){
    this.dom.devPanel.classList.add('show');
    this.initDevToolbar();
    this.renderDevDashboard();
  }
  closeDevPanel(){
    this.dom.devPanel.classList.remove('show');
    if(window.firebaseAuth) window.firebaseAuth.signOut().catch(()=>{}).then(()=>this.applyAppLock());
    vibrate(8);
  }

  /* Batas tampilan: 300 log terbaru sekaligus. Ini jauh di bawah kuota baca
     gratis Firestore (50rb/hari), dan volume total akan otomatis terjaga
     oleh TTL 7 hari (lihat FIREBASE_SETUP.md) jadi jarang akan mepet. */
  DEV_LOG_LIMIT = 300;

  initDevToolbar(){
    if(this._devToolbarReady) return;
    this._devToolbarReady = true;
    this._devStatusFilter = 'all';
    this.dom.devSearchInput.addEventListener('input', ()=>this.renderDevLogList());
    this.initSegmented(this.dom.devStatusSegmented, this.dom.devStatusIndicator, (status)=>{
      this._devStatusFilter = status;
      this.renderDevLogList();
    }, 'data-status');
    this._devAppFilter = 'all';
    this.initSegmented(this.dom.devTabSegmented, this.dom.devTabIndicator, (tab)=>{
      this.dom.devSeamSection.classList.toggle('hidden', tab!=='seam');
      this.dom.devAccessSection.classList.toggle('hidden', tab!=='access');
      requestAnimationFrame(()=>{ this.layoutIndicator(this.dom.devStatusSegmented, this.dom.devStatusIndicator); this.layoutIndicator(this.dom.devAppSegmented, this.dom.devAppIndicator); });
    }, 'data-tab');
    this.initSegmented(this.dom.devAppSegmented, this.dom.devAppIndicator, (app)=>{ this._devAppFilter = app; this.renderDevAccessList(); }, 'data-app');
    this.dom.devAccessSearch.addEventListener('input', ()=>this.renderDevAccessList());
    this.dom.devAccessListArea.addEventListener('click', (e)=>{
      const del = e.target.closest('.dac-del');
      if(del){
        const docId = del.dataset.docId;
        this.openAlert('Hapus Catatan Akses Ini?', 'Satu catatan akses ini akan dihapus permanen dari database.', [
          {text:'Batal', style:'cancel'},
          {text:'Hapus', style:'destructive', onClick:()=>this.handleDevDeleteAccess(docId)}
        ]);
        return;
      }
      const head = e.target.closest('.dac-head'); if(!head) return;
      const card = head.closest('.dac-card'), id = card.dataset.id;
      this._devAccessOpen = this._devAccessOpen || new Set();
      const open = card.classList.toggle('open');
      if(open) this._devAccessOpen.add(id); else this._devAccessOpen.delete(id);
      vibrate(6);
    });
    requestAnimationFrame(()=>{ this.layoutIndicator(this.dom.devStatusSegmented, this.dom.devStatusIndicator); this.layoutIndicator(this.dom.devTabSegmented, this.dom.devTabIndicator); });
  }

  async renderDevDashboard(){
    this.dom.devDailySummary.innerHTML = '';
    this.dom.devLogListArea.innerHTML = '<div class="empty-state"><p>Memuat data…</p></div>';
    if(!window.firebaseDb){
      this.dom.devLogListArea.innerHTML = '<div class="empty-state"><h4>Firebase belum siap</h4><p>Lengkapi firebase-config.js terlebih dahulu.</p></div>';
      return;
    }
    try{
      const snap = await window.firebaseDb.collection('activity_logs').orderBy('timestamp','desc').limit(this.DEV_LOG_LIMIT).get();
      this._devLogsCache = snap.docs.map(doc=>Object.assign({_id:doc.id}, doc.data()));
      await this.loadDeviceNicknames();
      this.loadDevAccess();
      this.renderDevDailySummary();
      this.renderDevLogList();
    }catch(err){
      console.error(err);
      this.dom.devLogListArea.innerHTML = '<div class="empty-state"><h4>Gagal memuat</h4><p>'+(err.message||'Periksa koneksi & Firestore Rules.')+'</p></div>';
    }
  }

  async loadDevAccess(){
    this.dom.devAccessListArea.innerHTML = '<div class="empty-state"><p>Memuat data…</p></div>';
    try{
      const snap = await window.firebaseDb.collection('app_access').orderBy('timestamp','desc').limit(1000).get();
      this._devAccessCache = snap.docs.map(doc=>Object.assign({_id:doc.id}, doc.data()));
      this.renderDevAccessList();
    }catch(err){
      console.error(err);
      this._devAccessCache = null;
      this.dom.devAccessListArea.innerHTML = '<div class="empty-state"><h4>Gagal memuat</h4><p>'+esc(err.message||'Periksa koneksi & Firestore Rules.')+'</p><p>Kalau soal "permission", tambahkan Rules untuk koleksi "app_access".</p></div>';
    }
  }

  async handleDevDeleteAccess(docId){
    if(!window.firebaseAuth || !window.firebaseAuth.currentUser){
      this.openAlert('Sesi Login Habis', 'Login developer-mu sudah tidak aktif. Tutup panel ini dan login ulang, lalu coba lagi.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    try{
      await window.firebaseDb.collection('app_access').doc(docId).delete();
      this._devAccessCache = (this._devAccessCache||[]).filter(d=>d._id!==docId);
      vibrate(10);
      this.renderDevAccessList();
    }catch(err){
      console.error(err);
      this.openAlert('Gagal Menghapus', (err.message||'Periksa koneksi.') + '\n\nKalau soal "permission", cek Firestore Rules koleksi "app_access".', [{text:'Oke', style:'cancel'}]);
    }
  }

  renderDevAccessList(){
    const all = this._devAccessCache;
    if(!all) return;
    const nick = this._devNick || {};
    const term = this.dom.devAccessSearch.value.trim().toLowerCase();
    const f = this._devAppFilter || 'all';
    if(!all.length){
      this.dom.devAccessListArea.innerHTML = '<div class="empty-state"><h4>Belum ada data</h4><p>Riwayat akses OTB, SPC Seamer & SPC Slitter akan muncul di sini.</p></div>';
      return;
    }
    // kelompokkan per device (data sudah urut terbaru -> terlama)
    const groups = new Map();
    all.forEach(d=>{
      if(!d.deviceId) return;
      if(f!=='all' && d.app!==f) return;
      if(!groups.has(d.deviceId)) groups.set(d.deviceId, { id:d.deviceId, label:d.deviceLabel||d.deviceId, items:[] });
      groups.get(d.deviceId).items.push(d);
    });
    const list = Array.from(groups.values()).filter(g=>{
      if(!term) return true;
      return [g.label, nick[g.id]||'', g.id].join(' ').toLowerCase().indexOf(term)!==-1;
    });
    if(!list.length){
      this.dom.devAccessListArea.innerHTML = '<div class="empty-state"><h4>Tidak ketemu</h4><p>Coba ubah kata kunci atau filter aplikasi.</p></div>';
      return;
    }
    this._devAccessOpen = this._devAccessOpen || new Set();
    const chev = '<svg class="dac-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
    this.dom.devAccessListArea.innerHTML = '<div class="dev-log-count">'+list.length+' device · '+list.reduce((n,g)=>n+g.items.length,0)+' akses</div>'
      + list.map(g=>{
        const last = g.items[0];
        const name = nick[g.id] || g.label;
        const open = this._devAccessOpen.has(g.id);
        return '<div class="dac-card'+(open?' open':'')+'" data-id="'+esc(g.id)+'">'
          + '<button class="dac-head">'
          +   '<div class="dac-main"><span class="dev-access-who">'+esc(name)+'</span>'
          +   (nick[g.id] ? '<span class="dac-sub">'+esc(g.label)+'</span>' : '')
          +   '<span class="dev-access-time">Terakhir: '+this.relTime(last.timestamp)+' · '+g.items.length+' akses</span></div>'
          +   '<span class="dev-log-status delayed">'+esc(this.APP_NAMES[last.app]||last.app)+'</span>'+chev
          + '</button>'
          + '<div class="dac-body"><div class="dac-inner"><div class="dac-track">'
          + g.items.map(d=>'<div class="dac-item"><span class="dac-dot"></span><div class="dac-item-main"><b>'+esc(this.APP_NAMES[d.app]||d.app)+'</b><span>'+this.fmtDateTime(d.timestamp)+' · '+this.relTime(d.timestamp)+'</span></div><button class="dac-del" data-doc-id="'+esc(d._id)+'" aria-label="Hapus akses ini">'+ICON_TRASH+'</button></div>').join('')
          + '</div></div></div></div>';
      }).join('');
  }

  renderDevDailySummary(){
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);
    const todayStartMs = todayStart.getTime();
    let pass=0, fail=0;
    (this._devLogsCache||[]).forEach(d=>{
      if(d.timestamp>=todayStartMs){ if(d.overallStatus==='pass') pass++; else fail++; }
    });
    const total = pass+fail;
    this.dom.devDailySummary.innerHTML = '<div class="dev-summary">'
      + '<div class="dev-summary-chip"><span class="l">Hari Ini</span><span class="v">'+total+'</span></div>'
      + '<div class="dev-summary-chip"><span class="l">Lolos</span><span class="v pass">'+pass+'</span></div>'
      + '<div class="dev-summary-chip"><span class="l">Gagal</span><span class="v fail">'+fail+'</span></div>'
      + '</div>';
  }

  renderDevLogList(){
    const all = this._devLogsCache || [];
    const term = this.dom.devSearchInput.value.trim().toLowerCase();
    const statusFilter = this._devStatusFilter || 'all';
    const filtered = all.filter(d=>{
      if(statusFilter!=='all' && d.overallStatus!==statusFilter) return false;
      if(!term) return true;
      const haystack = [(d.profileName||''), (d.deviceLabel||''), ((this._devNick||{})[d.deviceId]||''), (d.deviceId||''), (d.headNo!=null?String(d.headNo):'')].join(' ').toLowerCase();
      return haystack.indexOf(term)!==-1;
    });

    if(all.length===0){
      this.dom.devLogListArea.innerHTML = '<div class="empty-state"><h4>Belum ada data</h4><p>Log aktivitas user akan muncul di sini setelah mereka melakukan perhitungan.</p></div>';
      return;
    }
    if(filtered.length===0){
      this.dom.devLogListArea.innerHTML = '<div class="empty-state"><h4>Tidak ketemu</h4><p>Coba ubah kata kunci atau filter status.</p></div>';
      return;
    }

    this.dom.devLogListArea.innerHTML = '<div class="dev-log-count">Menampilkan '+filtered.length+' dari '+all.length+' log'+(all.length>=this.DEV_LOG_LIMIT?' (mungkin ada lebih banyak)':'')+'</div>'
      + filtered.map(d=>{
      const date = new Date(d.timestamp).toLocaleString('id-ID', {dateStyle:'medium', timeStyle:'short'});
      const inputSummary = Object.entries(d.measurements||{}).map(([k,v])=>k+': '+(Array.isArray(v)?v.join(', '):v)).join(' · ');
      const resultSummary = Object.entries(d.results||{}).map(([k,v])=>k+': '+(typeof v==='number'?v.toFixed(2):v)).join(' · ');
      const statusLabel = d.overallStatus==='pass' ? 'SESUAI STANDAR' : 'DI LUAR STANDAR';
      return '<div class="dev-log-card" data-doc-id="'+d._id+'">'
        + '<button class="dev-log-delete" data-doc-id="'+d._id+'" aria-label="Hapus log ini">'+ICON_TRASH+'</button>'
        + (d.deviceId ? '<button class="dev-log-block" data-device-id="'+d.deviceId+'" data-device-label="'+(d.deviceLabel||'')+'" aria-label="Blokir device ini"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M5.5 5.5l13 13"/></svg></button>' : '')
        + '<div class="dev-log-top">'
        +   '<span class="dev-log-time">'+date+'</span>'
        +   '<span class="dev-log-device">'+esc(((this._devNick||{})[d.deviceId] ? (this._devNick[d.deviceId]+' · ') : '')+(d.deviceLabel||'—'))+'</span>'
        +   '<span class="dev-log-status '+d.overallStatus+'">'+statusLabel+'</span>'
        +   (d.wasDelayed ? '<span class="dev-log-status delayed">SEMPAT TERTUNDA</span>' : '')
        + '</div>'
        + '<div class="dev-log-row"><span class="k">Profile</span><span class="v">'+(d.profileName||'—')+(d.headNo?(' · H#'+d.headNo):'')+'</span></div>'
        + '<div class="dev-log-row"><span class="k">Data Input</span><span class="v">'+inputSummary+'</span></div>'
        + '<div class="dev-log-row"><span class="k">Hasil Generate</span><span class="v">'+resultSummary+'</span></div>'
        + '<div class="dev-log-row"><span class="k">Device ID</span><span class="v">'+(d.deviceId||'—')+'</span></div>'
        + '</div>';
    }).join('');

    this.dom.devLogListArea.querySelectorAll('.dev-log-delete').forEach(btn=>{
      btn.addEventListener('click', (e)=>{
        e.stopPropagation();
        const docId = btn.dataset.docId;
        this.openAlert('Hapus Log Ini?', 'Data log pengukuran ini akan dihapus permanen dari database.', [
          {text:'Batal', style:'cancel'},
          {text:'Hapus', style:'destructive', onClick:()=>this.handleDevDeleteLog(docId)}
        ]);
      });
    });
    this.dom.devLogListArea.querySelectorAll('.dev-log-block').forEach(btn=>{
      btn.addEventListener('click', (e)=>{
        e.stopPropagation();
        const deviceId = btn.dataset.deviceId;
        const deviceLabel = btn.dataset.deviceLabel || deviceId;
        this.openAlert('Blokir Device Ini?', 'Device "'+deviceLabel+'" tidak akan bisa membuka app ini lagi sampai kamu buka blokirnya dari sini. Lanjut?', [
          {text:'Batal', style:'cancel'},
          {text:'Blokir', style:'destructive', onClick:()=>this.handleBlockDevice(deviceId, deviceLabel)}
        ]);
      });
    });
  }

  async handleDevDeleteLog(docId){
    if(!window.firebaseAuth || !window.firebaseAuth.currentUser){
      this.openAlert('Sesi Login Habis', 'Login developer-mu sudah tidak aktif. Tutup panel ini dan login ulang, lalu coba hapus lagi.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    try{
      await window.firebaseDb.collection('activity_logs').doc(docId).delete();
      vibrate(10);
      this.renderDevDashboard();
    }catch(err){
      console.error(err);
      this.openAlert('Gagal Menghapus Log', (err.message||'Periksa koneksi.') + '\n\nKalau pesannya soal "permission" / "insufficient permissions", berarti Firestore Rules di Firebase Console belum diupdate untuk mengizinkan hapus — cek ulang FIREBASE_SETUP.md bagian Rules, pastikan sudah di-Publish.', [{text:'Oke', style:'cancel'}]);
    }
  }

  /* =========================================================
     BLOCK / UNBLOCK DEVICE
     Device yang diblokir dicatat di koleksi Firestore terpisah
     "blocked_devices" (bukan di dalam activity_logs), dok ID-nya
     persis deviceId supaya initDeviceBlockCheck() bisa lookup
     langsung tanpa query. Blokir/buka-blokir cuma bisa dilakukan
     dari sesi Developer Mode yang sedang login (lihat Firestore
     Rules di FIREBASE_SETUP.md).
     ========================================================= */
  async handleBlockDevice(deviceId, deviceLabel){
    if(deviceId===this.getDeviceId()){
      this.openAlert('Ini Device Kamu', 'Device ini sedang kamu pakai sendiri. Kalau diblokir, kamu tidak bisa masuk lagi ke Developer Mode dari sini.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    if(!window.firebaseAuth || !window.firebaseAuth.currentUser){
      this.openAlert('Sesi Login Habis', 'Login developer-mu sudah tidak aktif. Tutup panel ini dan login ulang, lalu coba blokir lagi.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    try{
      await window.firebaseDb.collection('blocked_devices').doc(deviceId).set({
        deviceLabel: deviceLabel || deviceId,
        blockedAt: Date.now()
      });
      vibrate([12,30,12]);
      this.showToast('Device berhasil diblokir', 'ok');
      if(this._sheetMode==='devices') this.openDevicesManager();
    }catch(err){
      console.error(err);
      this.openAlert('Gagal Memblokir', (err.message||'Periksa koneksi.') + '\n\nKalau pesannya soal "permission", Firestore Rules untuk koleksi "blocked_devices" belum ditambahkan — cek FIREBASE_SETUP.md.', [{text:'Oke', style:'cancel'}]);
    }
  }

  async handleUnblockDevice(deviceId){
    if(!window.firebaseAuth || !window.firebaseAuth.currentUser){
      this.openAlert('Sesi Login Habis', 'Login developer-mu sudah tidak aktif. Tutup panel ini dan login ulang, lalu coba lagi.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    try{
      await window.firebaseDb.collection('blocked_devices').doc(deviceId).delete();
      vibrate(10);
      this.showToast('Blokir dibuka', 'ok');
      if(this._sheetMode==='devices') this.openDevicesManager(); else this.openBlockedDevicesManager();
    }catch(err){
      console.error(err);
      this.openAlert('Gagal Membuka Blokir', err.message||'Periksa koneksi.', [{text:'Oke', style:'cancel'}]);
    }
  }

  relTime(ms){
    if(!ms) return '—';
    const diff = Date.now()-ms, m = Math.floor(diff/60000);
    if(m<1) return 'baru saja';
    if(m<60) return m+' menit lalu';
    const h = Math.floor(m/60); if(h<24) return h+' jam lalu';
    const d = Math.floor(h/24); return d+' hari lalu';
  }
  fmtDateTime(ms){ return ms ? new Date(ms).toLocaleString('id-ID',{dateStyle:'medium', timeStyle:'short'}) : '—'; }

  async loadDeviceNicknames(){
    this._devNick = this._devNick || {};
    try{
      const snap = await window.firebaseDb.collection('devices').get();
      snap.docs.forEach(doc=>{ const n = (doc.data().nickname||'').trim(); if(n) this._devNick[doc.id]=n; else delete this._devNick[doc.id]; });
    }catch(e){ /* koleksi devices belum bisa dibaca (rules) — lewati */ }
  }

  /* Daftar device: gabungan koleksi "devices" (akses terakhir) + riwayat
     log perhitungan, lengkap dengan nickname yang bisa diedit. */
  async openDevicesManager(){
    if(!window.firebaseDb){
      this.openAlert('Firebase Belum Siap', 'Lengkapi firebase-config.js terlebih dahulu.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    this._sheetMode = 'devices';
    this.openSheet('Daftar Device', '<div class="empty-state"><p>Memuat…</p></div>');
    const db = window.firebaseDb;
    const [dSnap, bSnap, lSnap] = await Promise.all([
      db.collection('devices').get().catch(()=>null),
      db.collection('blocked_devices').get().catch(()=>null),
      db.collection('activity_logs').orderBy('timestamp','desc').limit(300).get().catch(()=>null)
    ]);
    if(!dSnap && !lSnap){
      this.dom.sheetBody.innerHTML = '<div class="empty-state"><h4>Gagal Memuat</h4><p>Periksa koneksi & Firestore Rules.</p></div>';
      return;
    }
    const map = {};
    this._devNick = {};
    if(dSnap) dSnap.docs.forEach(doc=>{
      const d = doc.data();
      map[doc.id] = { id:doc.id, label:d.deviceLabel||doc.id, nickname:(d.nickname||'').trim(), lastSeen:d.lastSeen||0, firstSeen:d.firstSeen||0, lastCalc:0 };
      if(map[doc.id].nickname) this._devNick[doc.id] = map[doc.id].nickname;
    });
    if(lSnap) lSnap.docs.forEach(doc=>{
      const d = doc.data(); if(!d.deviceId) return;
      const m = map[d.deviceId] || (map[d.deviceId] = { id:d.deviceId, label:d.deviceLabel||d.deviceId, nickname:'', lastSeen:0, firstSeen:0, lastCalc:0 });
      const t = d.timestamp||0;
      if(t>m.lastCalc) m.lastCalc = t;
      if(t>m.lastSeen) m.lastSeen = t;
      if(!m.firstSeen || t<m.firstSeen) m.firstSeen = t;
    });
    const blocked = new Set(bSnap ? bSnap.docs.map(d=>d.id) : []);
    this._devicesBlocked = blocked;
    const list = Object.values(map).sort((a,b)=>b.lastSeen-a.lastSeen);
    const me = this.getDeviceId();
    if(!list.length){
      this.dom.sheetBody.innerHTML = '<div class="empty-state"><h4>Belum Ada Device</h4><p>Device akan muncul di sini setelah membuka app atau melakukan perhitungan.</p></div>';
      return;
    }
    const note = dSnap ? '' : '<div class="dv-note">Koleksi "devices" belum bisa dibaca — daftar ini hanya dari log perhitungan. Update Firestore Rules agar akses terakhir &amp; nickname tersimpan.</div>';
    this.dom.sheetBody.innerHTML = note + list.map(m=>{
      const isBlocked = blocked.has(m.id), isMe = m.id===me;
      return '<div class="dv-row" data-id="'+esc(m.id)+'" data-label="'+esc(m.label)+'">'
        + '<div class="dv-top"><div class="dv-name-wrap"><span class="dv-name">'+esc(m.nickname||m.label)+'</span>'
        + (m.nickname ? '<span class="dv-label">'+esc(m.label)+'</span>' : '')+'</div>'
        + (isMe ? '<span class="dv-badge me">DEVICE INI</span>' : '')
        + (isBlocked ? '<span class="dv-badge">DIBLOKIR</span>' : '')+'</div>'
        + '<div class="dv-meta"><span>Terakhir akses: <b>'+this.relTime(m.lastSeen)+'</b> · '+this.fmtDateTime(m.lastSeen)+'</span>'
        + '<span>Pertama terlihat: '+this.fmtDateTime(m.firstSeen)+'</span>'
        + (m.lastCalc ? '<span>Terakhir hitung: '+this.fmtDateTime(m.lastCalc)+'</span>' : '')
        + '<span>ID: '+esc(m.id)+'</span></div>'
        + '<div class="dv-actions"><button class="btn btn-secondary dv-nick" data-id="'+esc(m.id)+'">'+(m.nickname?'Ubah':'Beri')+' Nickname</button>'
        + (isMe ? '' : (isBlocked
            ? '<button class="btn btn-secondary dv-unblock" data-id="'+esc(m.id)+'">Buka Blokir</button>'
            : '<button class="btn btn-secondary dv-block" data-id="'+esc(m.id)+'" style="color:var(--danger)">Blokir</button>'))
        + '</div></div>';
    }).join('');
    this.dom.sheetBody.onclick = (e)=>{
      const row = e.target.closest('.dv-row'); if(!row) return;
      const id = row.dataset.id, label = row.dataset.label;
      if(e.target.closest('.dv-nick')){
        const cur = (this._devNick||{})[id] || '';
        const wrap = row.querySelector('.dv-top .dv-name-wrap');
        wrap.innerHTML = '<div class="dv-edit-row"><input type="text" maxlength="30" placeholder="Nickname (mis. HP Operator A)" value="'+esc(cur)+'"><button class="btn btn-primary dv-save">Simpan</button></div>';
        const inp = wrap.querySelector('input'); inp.focus();
        inp.addEventListener('keydown', ev=>{ if(ev.key==='Enter') wrap.querySelector('.dv-save').click(); });
      } else if(e.target.closest('.dv-save')){
        this.saveDeviceNickname(id, label, row.querySelector('.dv-edit-row input').value.trim());
      } else if(e.target.closest('.dv-block')){
        this.openAlert('Blokir Device Ini?', 'Device "'+((this._devNick||{})[id]||label)+'" tidak akan bisa membuka app ini lagi sampai blokirnya dibuka. Lanjut?', [
          {text:'Batal', style:'cancel'},
          {text:'Blokir', style:'destructive', onClick:()=>this.handleBlockDevice(id, label)}
        ]);
      } else if(e.target.closest('.dv-unblock')){
        this.handleUnblockDevice(id);
      }
    };
  }

  async saveDeviceNickname(id, label, nickname){
    if(!window.firebaseAuth || !window.firebaseAuth.currentUser){
      this.openAlert('Sesi Login Habis', 'Login developer-mu sudah tidak aktif. Tutup panel ini dan login ulang, lalu coba lagi.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    try{
      await window.firebaseDb.collection('devices').doc(id).set({ deviceId:id, deviceLabel:label, nickname }, {merge:true});
      vibrate(10);
      this.showToast('Nickname tersimpan', 'ok');
      this.openDevicesManager();
    }catch(err){
      console.error(err);
      this.openAlert('Gagal Menyimpan Nickname', (err.message||'Periksa koneksi.') + '\n\nKalau pesannya soal "permission", Firestore Rules untuk koleksi "devices" belum ditambahkan.', [{text:'Oke', style:'cancel'}]);
    }
  }

  /* =========================================================
     KUNCI APLIKASI (nonaktifkan app untuk semua / device tertentu)
     Disimpan di koleksi "app_locks", dokumen ID = id aplikasi:
     { global:bool, deviceIds:[...], message:string }.
     Developer yang sedang login tidak ikut terkunci.
     ========================================================= */
  LOCK_APPS = [['doubleseam','Double Seam'],['timing','Finish Good OTB'],['spc-seamer','SPC Seamer'],['spc-slitter','SPC Slitter']];
  async fetchAppLocks(){
    this.fetchGlobalCfg();
    if(!window.firebaseDb) return;
    try{
      const snap = await window.firebaseDb.collection('app_locks').get();
      const m = {}; snap.docs.forEach(d=>{ m[d.id] = d.data(); });
      this.appLocks = m;
    }catch(e){ /* offline / rules belum diupdate — fail-open */ }
    this.applyAppLock();
  }
  getAppLock(appId){
    if(window.firebaseAuth && window.firebaseAuth.currentUser) return null;
    const lock = (this.appLocks||{})[appId];
    if(!lock) return null;
    if(lock.global || (lock.deviceIds||[]).includes(this.getDeviceId())) return lock;
    return null;
  }
  applyAppLock(){
    const lock = this.getAppLock(this.activeApp);
    this._appLocked = !!lock;
    if(lock){
      const name = (this.LOCK_APPS.find(a=>a[0]===this.activeApp)||[])[1] || '';
      this.dom.appLockName.textContent = name;
      this.dom.appLockMsg.textContent = lock.message || 'Aplikasi ini sedang dinonaktifkan oleh developer. Silakan gunakan aplikasi lain atau coba lagi nanti.';
      if(document.activeElement && document.activeElement.blur) document.activeElement.blur();
    }
    this.dom.appLock.classList.toggle('show', !!lock);
    this.syncKeypadContext();
  }

  async openAppLocksManager(){
    if(!window.firebaseDb){
      this.openAlert('Firebase Belum Siap', 'Lengkapi firebase-config.js terlebih dahulu.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    this._sheetMode = 'locks';
    this.openSheet('Kunci Aplikasi', '<div class="empty-state"><p>Memuat…</p></div>');
    const db = window.firebaseDb;
    try{
      const [lSnap, dSnap, aSnap] = await Promise.all([
        db.collection('app_locks').get(),
        db.collection('devices').get().catch(()=>null),
        db.collection('activity_logs').orderBy('timestamp','desc').limit(300).get().catch(()=>null)
      ]);
      this._lockEdit = {};
      this.LOCK_APPS.forEach(([id])=>{ this._lockEdit[id] = { global:false, deviceIds:[], message:'' }; });
      lSnap.docs.forEach(d=>{ const v = d.data(); this._lockEdit[d.id] = { global:!!v.global, deviceIds:(v.deviceIds||[]).slice(), message:v.message||'' }; });
      const map = {};
      if(dSnap) dSnap.docs.forEach(d=>{ const v=d.data(); map[d.id] = { id:d.id, label:v.deviceLabel||d.id, nickname:(v.nickname||'').trim() }; });
      if(aSnap) aSnap.docs.forEach(d=>{ const v=d.data(); if(v.deviceId && !map[v.deviceId]) map[v.deviceId] = { id:v.deviceId, label:v.deviceLabel||v.deviceId, nickname:'' }; });
      this._lockDevices = map;
      this.renderAppLocks();
      this.dom.sheetBody.onclick = (e)=>this.onLocksClick(e);
      this.dom.sheetBody.onchange = (e)=>{
        const cb = e.target.closest('.lk-global-cb'); if(!cb) return;
        this.saveAppLock(cb.closest('.lk-card').dataset.app, { global: cb.checked });
      };
    }catch(err){
      console.error(err);
      this.dom.sheetBody.innerHTML = '<div class="empty-state"><h4>Gagal Memuat</h4><p>'+esc(err.message||'Periksa koneksi & Firestore Rules.')+'</p><p>Kalau soal "permission", tambahkan Rules untuk koleksi "app_locks".</p></div>';
    }
  }

  lockDeviceName(id){
    const m = (this._lockDevices||{})[id];
    return m ? (m.nickname ? m.nickname+' · '+m.label : m.label) : id;
  }

  renderAppLocks(){
    const keep = this.dom.sheetBody.scrollTop;
    this.dom.sheetBody.innerHTML = '<div class="dv-note">Aplikasi yang dikunci akan menampilkan layar "Dinonaktifkan" di device terkait (maksimal ~1 menit setelah diubah). Kamu sebagai developer yang sedang login tidak ikut terkunci.</div>'
      + this.LOCK_APPS.map(([id,name])=>{
        const st = this._lockEdit[id];
        const n = st.deviceIds.length;
        const status = st.global ? 'NONAKTIF — SEMUA' : (n ? 'NONAKTIF — '+n+' DEVICE' : 'AKTIF');
        const off = st.global || n;
        const opts = Object.values(this._lockDevices||{}).filter(d=>!st.deviceIds.includes(d.id))
          .map(d=>'<option value="'+esc(d.id)+'">'+esc(d.nickname?d.nickname+' · '+d.label:d.label)+'</option>').join('');
        return '<div class="lk-card" data-app="'+id+'">'
          + '<div class="lk-head"><b>'+esc(name)+'</b><span class="dv-badge'+(off?'':' me')+'">'+status+'</span></div>'
          + '<label class="ios-switch-wrap lk-global"><span class="ios-switch-label">Nonaktifkan untuk semua device</span><span class="ios-switch"><input type="checkbox" class="lk-global-cb"'+(st.global?' checked':'')+'><span class="ios-switch-slider"></span></span></label>'
          + (n ? '<div class="lk-devs">'+st.deviceIds.map(d=>'<div class="lk-dev"><span>'+esc(this.lockDeviceName(d))+'</span><button class="lk-rm" data-id="'+esc(d)+'" aria-label="Buka kunci">✕</button></div>').join('')+'</div>' : '')
          + '<div class="dv-edit-row"><select class="lk-sel"><option value="">Kunci device tertentu…</option>'+opts+'</select><button class="btn btn-secondary lk-add">Kunci</button></div>'
          + '<div class="dv-edit-row"><input class="lk-msg" maxlength="120" placeholder="Pesan untuk user (opsional)" value="'+esc(st.message)+'"><button class="btn btn-secondary lk-savemsg">Simpan</button></div>'
          + '</div>';
      }).join('');
    this.dom.sheetBody.scrollTop = keep;
  }

  onLocksClick(e){
    const card = e.target.closest('.lk-card'); if(!card) return;
    const app = card.dataset.app, st = this._lockEdit[app];
    if(e.target.closest('.lk-rm')){
      const id = e.target.closest('.lk-rm').dataset.id;
      this.saveAppLock(app, { deviceIds: st.deviceIds.filter(x=>x!==id) });
    } else if(e.target.closest('.lk-add')){
      const v = card.querySelector('.lk-sel').value;
      if(v && !st.deviceIds.includes(v)) this.saveAppLock(app, { deviceIds: st.deviceIds.concat([v]) });
    } else if(e.target.closest('.lk-savemsg')){
      this.saveAppLock(app, { message: card.querySelector('.lk-msg').value.trim() });
    }
  }

  async saveAppLock(appId, patch){
    if(!window.firebaseAuth || !window.firebaseAuth.currentUser){
      this.openAlert('Sesi Login Habis', 'Login developer-mu sudah tidak aktif. Tutup panel ini dan login ulang, lalu coba lagi.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    const next = Object.assign({}, this._lockEdit[appId], patch);
    try{
      await window.firebaseDb.collection('app_locks').doc(appId).set({ global:!!next.global, deviceIds:next.deviceIds, message:next.message||'', updatedAt:Date.now() });
      this._lockEdit[appId] = next;
      this.appLocks = this.appLocks || {};
      this.appLocks[appId] = { global:!!next.global, deviceIds:next.deviceIds, message:next.message||'' };
      vibrate(10);
      this.renderAppLocks();
    }catch(err){
      console.error(err);
      this.renderAppLocks();
      this.openAlert('Gagal Menyimpan', (err.message||'Periksa koneksi.') + '\n\nKalau pesannya soal "permission", Firestore Rules untuk koleksi "app_locks" belum ditambahkan.', [{text:'Oke', style:'cancel'}]);
    }
  }

  /* =========================================================
     STANDAR DOUBLE SEAM GLOBAL (diatur developer, berlaku untuk semua device)
     Disimpan di Firestore: app_config/doubleseam
       { profiles:{ g_xxx:{ name, standards:{...}, createdAt, updatedAt } },
         extraBodyOptions:[0.18,...], extraEoeOptions:[0.25,...], updatedAt }
     - Device lain membaca config ini (di-cache ke localStorage, jadi tetap
       jalan saat offline) dan menampilkannya sebagai profile bertanda "Dev"
       yang read-only, serta menambah opsi tebal Body / EOE di picker.
     - Profile "Default Standard" bawaan tidak ikut berubah.
     ========================================================= */
  STD_KEYS = ['Seam Thickness','Seam Length','Body Hook','Cover Hook','%BHB','Freespace','Actual Overlap','% Overlap'];

  cleanThickList(arr){
    const out = [];
    (Array.isArray(arr)?arr:[]).forEach(v=>{ const n = Math.round(parseFloat(v)*100)/100; if(isFinite(n) && n>0 && n<=1 && !out.includes(n)) out.push(n); });
    return out.sort((a,b)=>a-b);
  }
  mergeThickOptions(base, extra){
    const set = new Set(base.map(v=>(+v).toFixed(2)));
    (extra||[]).forEach(v=>set.add((+v).toFixed(2)));
    return Array.from(set).sort((a,b)=>a-b);
  }
  getBodyOptions(){ return this.mergeThickOptions(this.bodyOptions, this.extraBodyOptions); }
  getEoeOptions(){ return this.mergeThickOptions(this.eoeOptions, this.extraEoeOptions); }

  normalizeStdCfg(d){
    d = d || {};
    const profiles = {};
    Object.entries(d.profiles||{}).forEach(([id,p])=>{
      if(!p || !p.name) return;
      const std = this.storage.getDefaultStandards();
      this.STD_KEYS.forEach(k=>{
        const s = p.standards && p.standards[k];
        if(s) std[k] = { min:(s.min===undefined?null:s.min), max:(s.max===undefined?null:s.max) };
      });
      profiles[id] = { name:String(p.name), standards:std, createdAt:p.createdAt||0, updatedAt:p.updatedAt||0 };
    });
    return { profiles, extraBodyOptions:this.cleanThickList(d.extraBodyOptions), extraEoeOptions:this.cleanThickList(d.extraEoeOptions) };
  }

  loadGlobalCfgCache(){
    try{ const raw = localStorage.getItem('ds_global_cfg'); if(raw) this.applyGlobalCfg(JSON.parse(raw), true); }catch(e){}
  }
  async fetchGlobalCfg(){
    if(!window.firebaseDb) return;
    try{
      const doc = await window.firebaseDb.collection('app_config').doc('doubleseam').get();
      const cfg = doc.exists ? doc.data() : {};
      try{ localStorage.setItem('ds_global_cfg', JSON.stringify(cfg)); }catch(e){}
      this.applyGlobalCfg(cfg);
    }catch(e){ /* offline / rules belum ditambahkan — pakai cache terakhir */ }
  }
  applyGlobalCfg(cfg, silent){
    const sig = JSON.stringify(cfg||{});
    if(sig === this._globalSig) return;
    this._globalSig = sig;
    const n = this.normalizeStdCfg(cfg);
    const profiles = {};
    Object.entries(n.profiles).sort((a,b)=>a[1].createdAt-b[1].createdAt).forEach(([id,p])=>{
      profiles[id] = { name:p.name, standards:p.standards, global:true };
    });
    this.storage.globalProfiles = profiles;
    this.extraBodyOptions = n.extraBodyOptions;
    this.extraEoeOptions = n.extraEoeOptions;
    if(!silent) this.refreshAfterGlobalChange();
  }
  refreshAfterGlobalChange(){
    const active = this.storage.getActiveProfile();
    this.dom.profileValue.textContent = active.name;
    this.renderProfileList();
    const ae = document.activeElement;
    const editing = ae && ae.matches && ae.matches('input') && ae.closest('#view-settings');
    if(!editing) this.renderSettingsForms();
  }

  async openDsStandardsManager(){
    if(!window.firebaseDb){
      this.openAlert('Firebase Belum Siap', 'Lengkapi firebase-config.js terlebih dahulu.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    this._sheetMode = 'dsstd';
    this._stdView = 'list';
    this.dom.sheetBody.onchange = null;
    this.openSheet('Standar Double Seam', '<div class="empty-state"><p>Memuat…</p></div>');
    try{
      const doc = await window.firebaseDb.collection('app_config').doc('doubleseam').get({source:'server'});
      this._stdCfg = this.normalizeStdCfg(doc.exists ? doc.data() : {});
      this.renderStdManager();
      this.dom.sheetBody.onclick = (e)=>this.onStdClick(e);
    }catch(err){
      console.error(err);
      this.dom.sheetBody.innerHTML = '<div class="empty-state"><h4>Gagal Memuat</h4><p>'+esc(err.message||'Periksa koneksi & Firestore Rules.')+'</p><p>Kalau soal "permission", tambahkan Rules untuk koleksi "app_config".</p></div>';
    }
  }

  renderStdManager(){
    if(this._stdView==='edit') return this.renderStdEditor();
    const c = this._stdCfg, keep = this.dom.sheetBody.scrollTop;
    this.dom.sheetTitle.textContent = 'Standar Double Seam';
    const profs = Object.entries(c.profiles).sort((a,b)=>a[1].createdAt-b[1].createdAt);
    const optCard = (title, kind, base, extra)=>{
      const all = this.mergeThickOptions(base, extra), baseSet = new Set(base.map(v=>(+v).toFixed(2)));
      const chips = all.map(v=> baseSet.has(v)
        ? '<span class="std-chip">'+v+'</span>'
        : '<span class="std-chip extra">'+v+'<button data-std-act="rmopt" data-kind="'+kind+'" data-v="'+v+'" aria-label="Hapus '+v+'">✕</button></span>').join('');
      return '<div class="lk-card"><div class="lk-head"><b>'+title+'</b></div>'
        + '<div class="std-chips">'+chips+'</div>'
        + '<div class="dv-edit-row"><input class="std-opt-in" inputmode="decimal" autocomplete="off" maxlength="5" placeholder="mis. 0.18"><button class="btn btn-secondary" data-std-act="addopt" data-kind="'+kind+'">Tambah</button></div></div>';
    };
    this.dom.sheetBody.innerHTML = '<div class="dv-note">Profile & tebal yang ditambahkan di sini otomatis muncul di semua device (maksimal ~1 menit setelah disimpan). Profile "Default Standard" bawaan tidak berubah.</div>'
      + '<div class="lk-card"><div class="lk-head"><b>Profile Standar Tambahan</b><span class="dv-badge me">'+profs.length+'</span></div>'
      + (profs.length
          ? '<div class="lk-devs">'+profs.map(([id,p])=>'<div class="lk-dev"><span>'+esc(p.name)+'</span><div class="std-actions"><button class="std-edit" data-std-act="edit" data-id="'+esc(id)+'">Ubah</button><button class="lk-rm" data-std-act="del" data-id="'+esc(id)+'" aria-label="Hapus">✕</button></div></div>').join('')+'</div>'
          : '<div class="dv-note" style="padding:0">Belum ada profile tambahan.</div>')
      + '<button class="btn btn-secondary std-add" data-std-act="new">+ Tambah Profile Standar</button></div>'
      + optCard('Tebal Body (mm)', 'body', this.bodyOptions, c.extraBodyOptions)
      + optCard('Tebal EOE (mm)', 'eoe', this.eoeOptions, c.extraEoeOptions);
    this.dom.sheetBody.scrollTop = keep;
  }

  renderStdEditor(){
    const e = this._stdEdit;
    this.dom.sheetTitle.textContent = e.id ? 'Ubah Profile Standar' : 'Profile Standar Baru';
    const row = (key)=>{
      const s = e.standards[key] || {min:null,max:null};
      const ico = ICO_MAP[key] || ['•','#8E8E93'];
      return '<div class="setting-item"><span class="set-ico" style="background:color-mix(in srgb,'+ico[1]+' 16%, transparent);color:'+ico[1]+'">'+ico[0]+'</span><label>'+key+'</label><div class="setting-inputs">'
        + '<input type="text" inputmode="decimal" autocomplete="off" class="mini-field std-in" placeholder="Min" data-std-key="'+key+'" data-std-type="min" value="'+(s.min ?? '')+'">'
        + '<span class="field-dash">–</span>'
        + '<input type="text" inputmode="decimal" autocomplete="off" class="mini-field std-in" placeholder="Max" data-std-key="'+key+'" data-std-type="max" value="'+(s.max ?? '')+'">'
        + '</div></div>';
    };
    this.dom.sheetBody.innerHTML = '<div class="dv-edit-row" style="margin-bottom:12px"><input id="stdName" maxlength="30" autocomplete="off" placeholder="Nama profile (mis. Can 307)" value="'+esc(e.name)+'"></div>'
      + '<div class="dv-note">Kosongkan Min/Max kalau tidak ada batasnya. Angka desimal pakai titik atau koma.</div>'
      + '<div class="card std-form">'+this.STD_KEYS.map(row).join('')+'</div>'
      + '<div class="btn-row" style="margin-top:14px"><button class="btn btn-secondary" data-std-act="back">Batal</button><button class="btn btn-primary" data-std-act="save">Simpan</button></div>';
    this.dom.sheetBody.scrollTop = 0;
  }

  onStdClick(e){
    const el = e.target.closest('[data-std-act]'); if(!el) return;
    const act = el.dataset.stdAct, c = this._stdCfg;
    const clone = ()=>JSON.parse(JSON.stringify(c));
    if(act==='new'){
      this._stdEdit = { id:null, name:'', standards:this.storage.getDefaultStandards() };
      this._stdView = 'edit'; this.renderStdManager();
    } else if(act==='edit'){
      const p = c.profiles[el.dataset.id]; if(!p) return;
      this._stdEdit = { id:el.dataset.id, name:p.name, standards:JSON.parse(JSON.stringify(p.standards)) };
      this._stdView = 'edit'; this.renderStdManager();
    } else if(act==='back'){
      this._stdView = 'list'; this.renderStdManager();
    } else if(act==='save'){
      this.saveStdProfile();
    } else if(act==='del'){
      const id = el.dataset.id, p = c.profiles[id]; if(!p) return;
      this.openAlert('Hapus Profile "'+p.name+'"?', 'Profile ini akan hilang dari semua device. Riwayat pengukuran yang sudah tersimpan tidak terpengaruh.', [
        {text:'Batal', style:'cancel'},
        {text:'Hapus', style:'destructive', onClick:async ()=>{ const n = clone(); delete n.profiles[id]; if(await this.saveStdCfg(n)) this.renderStdManager(); }}
      ]);
    } else if(act==='addopt'){
      const kind = el.dataset.kind, inp = el.closest('.lk-card').querySelector('.std-opt-in');
      const raw = inp.value.trim().replace(',', '.');
      const v = Math.round(parseFloat(raw)*100)/100;
      if(!/^\d*\.?\d{1,2}$/.test(raw) || !isFinite(v) || v<0.05 || v>1){
        this.openAlert('Nilai Tidak Valid', 'Masukkan tebal dalam mm, antara 0.05 sampai 1.00, maksimal 2 angka desimal (mis. 0.18).', [{text:'Oke', style:'cancel'}]);
        return;
      }
      const base = kind==='body' ? this.bodyOptions : this.eoeOptions;
      const key = kind==='body' ? 'extraBodyOptions' : 'extraEoeOptions';
      const exists = this.mergeThickOptions(base, c[key]).includes(v.toFixed(2));
      if(exists){ this.openAlert('Sudah Ada', 'Tebal '+v.toFixed(2)+' mm sudah ada di daftar.', [{text:'Oke', style:'cancel'}]); return; }
      const n = clone(); n[key] = this.cleanThickList((n[key]||[]).concat([v]));
      this.saveStdCfg(n).then(ok=>{ if(ok) this.renderStdManager(); });
    } else if(act==='rmopt'){
      const key = el.dataset.kind==='body' ? 'extraBodyOptions' : 'extraEoeOptions';
      const v = parseFloat(el.dataset.v);
      const n = clone(); n[key] = (n[key]||[]).filter(x=>x!==v);
      this.saveStdCfg(n).then(ok=>{ if(ok) this.renderStdManager(); });
    }
  }

  async saveStdProfile(){
    const e = this._stdEdit, body = this.dom.sheetBody;
    const name = (body.querySelector('#stdName').value||'').trim();
    const bad = (t,m)=>this.openAlert(t, m, [{text:'Oke', style:'cancel'}]);
    if(!name){ bad('Nama Kosong', 'Isi nama profile terlebih dahulu.'); return; }
    if(name.toLowerCase()==='default standard'){ bad('Nama Dipakai', 'Nama itu dipakai profile bawaan. Gunakan nama lain.'); return; }
    const dup = Object.entries(this._stdCfg.profiles).some(([id,p])=>id!==e.id && p.name.toLowerCase()===name.toLowerCase());
    if(dup){ bad('Nama Sudah Ada', 'Sudah ada profile tambahan dengan nama itu.'); return; }
    const std = {};
    for(const key of this.STD_KEYS){
      const get = (type)=>{
        const raw = (body.querySelector('[data-std-key="'+key+'"][data-std-type="'+type+'"]').value||'').trim().replace(',', '.');
        if(raw==='') return null;
        const n = Number(raw); return isFinite(n) ? n : NaN;
      };
      const min = get('min'), max = get('max');
      if(Number.isNaN(min) || Number.isNaN(max)){ bad('Nilai Tidak Valid', 'Angka pada "'+key+'" tidak valid.'); return; }
      if(min!==null && max!==null && min>max){ bad('Min Lebih Besar dari Max', 'Periksa batas pada "'+key+'".'); return; }
      std[key] = { min, max };
    }
    const n = JSON.parse(JSON.stringify(this._stdCfg));
    const id = e.id || ('g_'+Date.now());
    const prev = n.profiles[id];
    n.profiles[id] = { name, standards:std, createdAt:(prev&&prev.createdAt)||Date.now(), updatedAt:Date.now() };
    if(await this.saveStdCfg(n)){ this._stdView = 'list'; this.renderStdManager(); }
  }

  async saveStdCfg(next){
    if(!window.firebaseAuth || !window.firebaseAuth.currentUser){
      this.openAlert('Sesi Login Habis', 'Login developer-mu sudah tidak aktif. Tutup panel ini dan login ulang, lalu coba lagi.', [{text:'Oke', style:'cancel'}]);
      return false;
    }
    const payload = { profiles:next.profiles, extraBodyOptions:next.extraBodyOptions, extraEoeOptions:next.extraEoeOptions, updatedAt:Date.now() };
    try{
      await window.firebaseDb.collection('app_config').doc('doubleseam').set(payload);
      this._stdCfg = next;
      try{ localStorage.setItem('ds_global_cfg', JSON.stringify(payload)); }catch(e){}
      this.applyGlobalCfg(payload);
      vibrate(10);
      return true;
    }catch(err){
      console.error(err);
      this.openAlert('Gagal Menyimpan', (err.message||'Periksa koneksi.') + '\n\nKalau pesannya soal "permission", Firestore Rules untuk koleksi "app_config" belum ditambahkan.', [{text:'Oke', style:'cancel'}]);
      return false;
    }
  }

  /* Grafik pemakaian aplikasi (batang) — Double Seam dihitung dari log
     perhitungan, 3 aplikasi lain dari riwayat akses. */
  async openUsageChart(){
    if(!window.firebaseDb){
      this.openAlert('Firebase Belum Siap', 'Lengkapi firebase-config.js terlebih dahulu.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    this._sheetMode = 'usage';
    this.openSheet('Grafik Pemakaian', '<div class="empty-state"><p>Memuat…</p></div>');
    const db = window.firebaseDb;
    try{
      const [aSnap, lSnap] = await Promise.all([
        db.collection('app_access').orderBy('timestamp','desc').limit(1000).get().catch(()=>null),
        db.collection('activity_logs').orderBy('timestamp','desc').limit(1000).get().catch(()=>null)
      ]);
      if(!aSnap && !lSnap) throw new Error('Tidak bisa membaca data. Periksa koneksi & Firestore Rules.');
      const ev = [];
      if(lSnap) lSnap.docs.forEach(d=>{ const v=d.data(); ev.push({app:'doubleseam', t:v.timestamp||0, dev:v.deviceId}); });
      if(aSnap) aSnap.docs.forEach(d=>{ const v=d.data(); ev.push({app:v.app, t:v.timestamp||0, dev:v.deviceId}); });
      this._usageEvents = ev;
      this._usageRange = this._usageRange || 7;
      this.renderUsageChart();
      this.dom.sheetBody.onclick = (e)=>{
        const b = e.target.closest('.us-range'); if(!b) return;
        this._usageRange = parseInt(b.dataset.days,10); vibrate(6); this.renderUsageChart();
      };
    }catch(err){
      this.dom.sheetBody.innerHTML = '<div class="empty-state"><h4>Gagal Memuat</h4><p>'+esc(err.message||'')+'</p></div>';
    }
  }

  renderUsageChart(){
    const days = this._usageRange, since = days ? Date.now()-days*86400000 : 0;
    const names = { doubleseam:'Double Seam', timing:'Finish Good OTB', 'spc-seamer':'SPC Seamer', 'spc-slitter':'SPC Slitter' };
    const colors = { doubleseam:'#FF8A00', timing:'#2F6FEA', 'spc-seamer':'#7B52EE', 'spc-slitter':'#2DAE46' };
    const stat = {}; Object.keys(names).forEach(k=>stat[k]={n:0, devs:new Set()});
    this._usageEvents.forEach(e=>{ if(e.t>=since && stat[e.app]){ stat[e.app].n++; if(e.dev) stat[e.app].devs.add(e.dev); } });
    const rows = Object.keys(names).map(k=>({k, name:names[k], n:stat[k].n, devs:stat[k].devs.size})).sort((a,b)=>b.n-a.n);
    const max = Math.max(1, ...rows.map(r=>r.n)), total = rows.reduce((s,r)=>s+r.n,0);
    const rng = [[7,'7 Hari'],[30,'30 Hari'],[0,'Semua']];
    this.dom.sheetBody.innerHTML = '<div class="segmented size-sm us-seg" style="margin-bottom:16px;"><div class="us-ind" style="transform:translateX('+(rng.findIndex(r=>r[0]===days)*100)+'%)"></div>'
      + rng.map(r=>'<button class="us-range'+(r[0]===days?' active':'')+'" data-days="'+r[0]+'">'+r[1]+'</button>').join('')+'</div>'
      + (total ? rows.map((r,i)=>'<div class="us-row"><div class="us-top"><span class="us-name"><i style="background:'+colors[r.k]+'"></i>'+esc(r.name)+'</span><span class="us-val"><b>'+r.n+'</b> · '+Math.round(r.n/total*100)+'%</span></div>'
          + '<div class="us-bar"><div class="us-fill" style="width:'+(r.n/max*100)+'%;background:'+colors[r.k]+';animation-delay:'+(i*70)+'ms"></div></div>'
          + '<div class="us-sub">'+r.devs+' device</div></div>').join('')
        : '<div class="empty-state"><h4>Belum ada data</h4><p>Belum ada pemakaian pada rentang ini.</p></div>')
      + '<div class="dv-note" style="margin-top:6px;">Double Seam dihitung dari jumlah perhitungan (riwayatnya hanya tersimpan 7 hari). Aplikasi lain dihitung dari jumlah pembukaan, maksimal 1 kali per 10 menit per device.</div>';
  }

  async openBlockedDevicesManager(){
    if(!window.firebaseDb){
      this.openAlert('Firebase Belum Siap', 'Lengkapi firebase-config.js terlebih dahulu.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    this._sheetMode = 'blocked';
    this.openSheet('Device Diblokir', '<div class="empty-state"><p>Memuat…</p></div>');
    try{
      await this.loadDeviceNicknames();
      const snap = await window.firebaseDb.collection('blocked_devices').orderBy('blockedAt','desc').get();
      if(snap.empty){
        this.dom.sheetBody.innerHTML = '<div class="empty-state"><h4>Belum Ada yang Diblokir</h4><p>Device yang kamu blokir dari daftar log akan muncul di sini.</p></div>';
        return;
      }
      this.dom.sheetBody.innerHTML = snap.docs.map(doc=>{
        const d = doc.data();
        const date = new Date(d.blockedAt).toLocaleString('id-ID', {dateStyle:'medium', timeStyle:'short'});
        return '<div class="blocked-device-row">'
          + '<div class="blocked-device-info"><span class="blocked-device-label">'+esc(((this._devNick||{})[doc.id]?(this._devNick[doc.id]+' · '):'')+(d.deviceLabel||doc.id))+'</span>'
          + '<span class="blocked-device-date">Diblokir '+date+'</span></div>'
          + '<button class="btn btn-secondary blocked-device-unblock" data-device-id="'+doc.id+'">Buka Blokir</button>'
          + '</div>';
      }).join('');
      this.dom.sheetBody.querySelectorAll('.blocked-device-unblock').forEach(btn=>{
        btn.addEventListener('click', ()=>this.handleUnblockDevice(btn.dataset.deviceId));
      });
    }catch(err){
      console.error(err);
      this.dom.sheetBody.innerHTML = '<div class="empty-state"><h4>Gagal Memuat</h4><p>'+(err.message||'Periksa koneksi & Firestore Rules.')+'</p></div>';
    }
  }

  handleDevClearAll(){
    if(!window.firebaseAuth || !window.firebaseAuth.currentUser){
      this.openAlert('Sesi Login Habis', 'Login developer-mu sudah tidak aktif. Tutup panel ini dan login ulang, lalu coba lagi.', [{text:'Oke', style:'cancel'}]);
      return;
    }
    this.openAlert('Hapus SEMUA Riwayat Double Seam?', 'Seluruh riwayat perhitungan Double Seam di database akan dihapus permanen. Riwayat akses device & aplikasi TIDAK ikut terhapus. Yakin lanjut?', [
      {text:'Batal', style:'cancel'},
      {text:'Hapus Semua', style:'destructive', onClick:async ()=>{
        this.dom.devLogListArea.innerHTML = '<div class="empty-state"><p>Menghapus semua log…</p></div>';
        try{
          let totalDeleted = 0;
          // Hapus per-batch 500 dokumen (batas writeBatch Firestore), diulang
          // sampai koleksinya benar-benar kosong.
          while(true){
            const snap = await window.firebaseDb.collection('activity_logs').limit(500).get();
            if(snap.empty) break;
            const batch = window.firebaseDb.batch();
            snap.docs.forEach(doc=>batch.delete(doc.ref));
            await batch.commit();
            totalDeleted += snap.docs.length;
            if(snap.docs.length<500) break;
          }
          vibrate(12);
          this.showToast(totalDeleted+' log berhasil dihapus', 'ok');
          this.renderDevDashboard();
        }catch(err){
          console.error(err);
          this.dom.devLogListArea.innerHTML = '<div class="empty-state"><h4>Gagal menghapus</h4><p>'+(err.message||'Periksa koneksi & Firestore Rules.')+'</p></div>';
          this.openAlert('Gagal Menghapus', (err.message||'Periksa koneksi.') + '\n\nKalau pesannya soal "permission", Firestore Rules di Firebase Console belum diupdate untuk mengizinkan hapus.', [{text:'Oke', style:'cancel'}]);
        }
      }}
    ]);
  }

  /* ---------- pickers ---------- */
  openProfilePicker(){
    const profiles = this.storage.getProfiles();
    const activeId = this.storage.getActiveProfileId();
    const html = Object.entries(profiles).map(([id,p])=>
      '<div class="picker-opt" data-id="'+esc(id)+'"><span>'+esc(p.name)+(p.global?' <small style="color:var(--label-3);font-weight:600">· Dev</small>':'')+'</span>'+ICON_CHECK+'</div>'
    ).join('');
    this.openSheet('Pilih Profile', html, (body)=>{
      body.querySelectorAll('.picker-opt').forEach(row=>{
        row.classList.toggle('selected', row.dataset.id===activeId);
        row.addEventListener('click', ()=>{
          this.storage.setActiveProfile(row.dataset.id);
          this.renderAll();
          this.closeSheet();
          vibrate(8);
        });
      });
    });
  }
  openBodyPicker(){
    const html = this.getBodyOptions().map(v=>
      '<div class="picker-opt" data-v="'+v+'"><span>'+v+' mm</span>'+ICON_CHECK+'</div>'
    ).join('');
    this.openSheet('Tebal Body', html, (body)=>{
      body.querySelectorAll('.picker-opt').forEach(row=>{
        row.classList.toggle('selected', parseFloat(row.dataset.v)===this.state.body);
        row.addEventListener('click', ()=>{
          this.state.body = parseFloat(row.dataset.v);
          this.dom.bodyValue.textContent = row.dataset.v;
          this.closeSheet(); vibrate(8);
        });
      });
    });
  }
  openEoePicker(){
    const html = this.getEoeOptions().map(v=>
      '<div class="picker-opt" data-v="'+v+'"><span>'+v+' mm</span>'+ICON_CHECK+'</div>'
    ).join('');
    this.openSheet('Tebal EOE', html, (body)=>{
      body.querySelectorAll('.picker-opt').forEach(row=>{
        row.classList.toggle('selected', parseFloat(row.dataset.v)===this.state.eoe);
        row.addEventListener('click', ()=>{
          this.state.eoe = parseFloat(row.dataset.v);
          this.dom.eoeValue.textContent = row.dataset.v;
          this.closeSheet(); vibrate(8);
        });
      });
    });
  }

  /* ---------- measurement table ---------- */
  buildMeasureTable(){
    const points = this.state.mode==='1' ? 1 : 3;
    const params = ['Seam Thickness','Seam Length','Body Hook','Cover Hook'];
    this.dom.measureHead.innerHTML = '';
    let html = '<table class="measure-table"><thead><tr><th>Parameter</th>';
    if(points===1) html += '<th>Nilai</th>';
    else for(let i=0;i<points;i++) html += '<th>'+String.fromCharCode(65+i)+'</th>';
    html += '</tr></thead><tbody>';
    params.forEach(p=>{
      html += '<tr><th scope="row">'+p+'</th>';
      for(let i=0;i<points;i++)
        html += '<td><input type="text" inputmode="none" autocomplete="off" class="measure-input" data-param="'+p+'" data-idx="'+i+'" placeholder="0.00"></td>';
      html += '</tr>';
    });
    html += '</tbody></table>';
    this.dom.measureBody.innerHTML = html;
    this.activeInput = null;
    this.attachMeasureInputEvents();
  }
  attachMeasureInputEvents(){
    const inputs = Array.from(this.dom.measureBody.querySelectorAll('.measure-input'));
    inputs.forEach((input, idx)=>{
      input.addEventListener('input', ()=>{
        delete input.dataset.fresh;
        let val = input.value;
        if(val.includes(',')){ val = val.replace(',', '.'); input.value = val; }
        if(!/^[0-9.]*$/.test(val)){ input.value = val.replace(/[^0-9.]/g,''); val = input.value; }
        if((val.match(/\./g)||[]).length>1){ input.value = val.substring(0, val.lastIndexOf('.')); val = input.value; }
        if(val.includes('.')){
          const parts = val.split('.');
          if(parts[1].length>2){ val = parts[0]+'.'+parts[1].substring(0,2); input.value = val; }
          if(parts[1].length===2){ if(idx<inputs.length-1) inputs[idx+1].focus({preventScroll:true}); else input.blur(); }
        }
        this.validateInputLive(input);
      });
    });
  }
  validateInputLive(input){
    const wasFail = input.classList.contains('spec-fail');
    input.classList.remove('spec-fail');
    const standards = this.storage.getActiveProfile().standards;
    const key = input.dataset.param;
    const value = parseFloat(input.value);
    if(isNaN(value) || !standards[key]) return;
    const { min, max } = standards[key];
    if((min!==null && value<min) || (max!==null && value>max)){
      input.classList.add('spec-fail');
      if(!wasFail){ input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake'); }
    }
  }

  getCalculatorInputs(){
    const measurements = {}; let isEmpty = false;
    this.dom.measureBody.querySelectorAll('.measure-input').forEach(inp=>{
      const param = inp.dataset.param, idx = parseInt(inp.dataset.idx,10);
      if(!measurements[param]) measurements[param] = [];
      if(inp.value.trim()==='') isEmpty = true;
      measurements[param][idx] = parseFloat(inp.value) || 0;
    });
    if(isEmpty){ this.showToast('Lengkapi semua titik pengukuran'); return null; }
    const profileId = this.storage.getActiveProfileId();
    const profileName = this.storage.getProfile(profileId).name;
    return {
      profileId, profileName,
      headNo: this.dom.headNoInput.value.trim(),
      mode: this.state.mode,
      bodyThickness: this.state.body,
      eoeThickness: this.state.eoe,
      measurements
    };
  }

  /* ---------- keypad global (papan angka untuk semua layar) ---------- */
  isKpInput(el){ return !!(el && el.matches && el.matches('input[inputmode="none"]')); }
  kpMode(input){
    if(input.dataset.kp) return input.dataset.kp;
    if(input.classList.contains('measure-input') || input.classList.contains('mini-field')) return 'dec';
    return 'int';
  }
  kpContainer(){
    if(this.activeApp==='doubleseam') return document.getElementById('view-'+this.activeView);
    return ({timing:this.dom.timingOutputApp, 'spc-seamer':this.dom.spcSeamerApp, 'spc-slitter':this.dom.spcSlitterApp})[this.activeApp] || document;
  }
  kpVisibleInputs(root){
    return Array.from((root||this.kpContainer()).querySelectorAll('input[inputmode="none"]')).filter(i=>i.offsetParent!==null);
  }
  kpNavList(input){
    const table = input.closest('.spc-table');
    if(table){
      const list = Array.from(table.querySelectorAll('input[inputmode="none"]'));
      const rows = []; list.forEach(i=>{ if(!rows.includes(i.dataset.row)) rows.push(i.dataset.row); });
      return list.sort((x,y)=> (parseInt(x.dataset.col,10)-parseInt(y.dataset.col,10)) || (rows.indexOf(x.dataset.row)-rows.indexOf(y.dataset.row)));
    }
    return this.kpVisibleInputs(input.closest('.view-panel') || input.closest('[id$="App"]'));
  }
  kpContext(){
    if(this._appLocked) return 'none';
    if(this.activeApp==='doubleseam') return this.activeView==='calculator' ? 'calc' : (this.activeView==='settings' ? 'save' : 'none');
    return 'go';
  }
  syncKeypadContext(){
    const kp = this.dom.keypad; if(!kp) return;
    const ctx = this.kpContext();
    kp.dataset.ctx = ctx;
    kp.classList.toggle('off', ctx==='none');
    this.setKeypad(false);
  }
  syncKeypadKeys(input){
    const dot = this.dom.keypad.querySelector('.key[data-k="."]');
    const mode = input ? this.kpMode(input) : 'dec';
    dot.textContent = mode==='time' ? ':' : (mode==='neg' ? '\u2212' : (mode==='int' ? '' : ','));
    dot.classList.toggle('is-off', mode==='int');
  }
  runPrimaryAction(){
    const app = this.activeApp;
    if(app==='doubleseam'){
      if(this.activeView==='calculator') this.handleCalculate();
      else if(this.activeView==='settings'){ this.handleSaveSettings(); this.setKeypad(false); }
    }
    else if(app==='timing'){ this.timingCalculate(); this.setKeypad(false); }
    else if(app==='spc-seamer'){ this.spcSeamerGenerate(); this.setKeypad(false); }
    else if(app==='spc-slitter'){ this.spcSlitterGenerate(); this.setKeypad(false); }
  }
  initKeypad(){
    const kp = this.dom.keypad;
    if(!kp) return;
    this.shell = kp.parentElement;
    kp.addEventListener('mousedown', e=>e.preventDefault());
    kp.addEventListener('pointerdown', e=>{
      const key = e.target.closest('.key');
      if(!key || key.hasAttribute('disabled')) return;
      this.pressKey(key.dataset.k);
    });
    this.dom.keypadHandle.addEventListener('click', ()=>this.setKeypad(kp.classList.contains('collapsed')));
    document.addEventListener('focusin', e=>{
      const input = e.target;
      if(!this.isKpInput(input)) return;
      this.activeInput = input;
      input.dataset.fresh = '1';
      document.querySelectorAll('input.is-active').forEach(i=>{ if(i!==input) i.classList.remove('is-active'); });
      input.classList.add('is-active');
      try{ input.select(); }catch(err){}
      this.syncKeypadKeys(input);
      if(this.kpContext()!=='none'){ this.setKeypad(true); this.scrollInputIntoView(input); }
    });
    document.addEventListener('focusout', e=>{ if(this.isKpInput(e.target)) e.target.classList.remove('is-active'); });
    document.addEventListener('pointerdown', e=>{
      if(kp.classList.contains('collapsed')) return;
      if(e.target.closest('#keypad,.sheet,.alert-box,#calcInlineBtn,#resultAllClearBtn') || this.isKpInput(e.target)) return;
      this.setKeypad(false);
    });
    window.addEventListener('resize', ()=>{ if(this.shell && this.shell.classList.contains('kp-open')) this.shell.style.setProperty('--kp-h', kp.offsetHeight+'px'); });
    this.syncKeypadContext();
  }
  /* Tinggi keypad yang sebenarnya (termasuk handle & safe-area), bukan tebakan. */
  keypadHeight(){
    const kp = this.dom.keypad;
    return (!kp || kp.classList.contains('off')) ? 0 : kp.offsetHeight;
  }
  setKeypad(open){
    const kp = this.dom.keypad;
    if(!kp) return;
    const off = kp.classList.contains('off');
    clearTimeout(this._kpPadTimer);
    const wasPadded = !!(this.shell && this.shell.classList.contains('kp-open'));
    kp.classList.toggle('collapsed', !open);
    if(!this.shell) return;
    if(open && !off){
      // ruang kosong di bawah halaman = tinggi keypad asli, dipasang dulu supaya bisa di-scroll cukup jauh
      this.shell.style.setProperty('--kp-h', kp.offsetHeight+'px');
      this.shell.classList.add('kp-open');
    } else if(wasPadded && this.restoreKeypadScroll()){
      // tahan ruang kosong sampai kolom selesai turun, baru dilepas
      this._kpPadTimer = setTimeout(()=>this.shell.classList.remove('kp-open'), 560);
    } else {
      this.shell.classList.remove('kp-open');
    }
  }
  /* Keypad menutup -> kolom turun kembali ke posisi sebelum dinaikkan.
     Dilewati kalau user/aplikasi sudah menggulir sendiri atau pindah layar. */
  restoreKeypadScroll(){
    const area = this.dom.scrollArea;
    const target = this._kpSavedTop, ctx = this._kpCtx;
    this._kpSavedTop = null; this._kpCtx = null;
    const lift = this._kpLiftTop; this._kpLiftTop = null;
    if(target==null || ctx!==this.activeApp+':'+this.activeView) return false;
    if(Math.abs(area.scrollTop - lift) > 6 || Math.abs(target - area.scrollTop) < 2) return false;
    area.scrollTo({top:target, behavior:'smooth'});
    setTimeout(()=>{ if(!this.shell.classList.contains('kp-open')) return; if(this.dom.keypad.classList.contains('collapsed') && area.scrollTop - target > 2) area.scrollTo({top:target, behavior:'auto'}); }, 540);
    return true;
  }
  /* Naikkan halaman secukupnya supaya kolom terlihat penuh DI ATAS keypad. */
  scrollInputIntoView(input){
    const area = this.dom.scrollArea;
    const ar = area.getBoundingClientRect();
    const kpTop = window.innerHeight - this.keypadHeight();
    const visTop = ar.top + 10;
    const visBottom = Math.min(ar.bottom, kpTop) - 16;
    const r = input.getBoundingClientRect();
    let delta = 0;
    if(r.bottom > visBottom) delta = r.bottom - visBottom;
    else if(r.top < visTop) delta = r.top - visTop;
    if(Math.abs(delta) > 1){
      if(this._kpSavedTop==null){ this._kpSavedTop = area.scrollTop; this._kpCtx = this.activeApp+':'+this.activeView; }
      const max = area.scrollHeight - area.clientHeight;
      this._kpLiftTop = Math.max(0, Math.min(max, area.scrollTop + delta));
      area.scrollBy({top:delta, behavior:'smooth'});
    }
    const wrap = input.closest('.spc-table-wrap');
    if(wrap){
      const wr = wrap.getBoundingClientRect();
      const d2 = (r.left + r.width/2) - (wr.left + wr.width/2);
      wrap.scrollBy({left: d2, behavior:'smooth'});
    }
  }
  pressKey(k){
    if(k==='eq'){ vibrate(16); this.runPrimaryAction(); return; }
    const ctx = this.kpContext();
    if(k==='ac' && ctx==='calc'){ vibrate(12); this.clearCalculatorInputs(); return; }
    let input = (this.activeInput && this.activeInput.offsetParent!==null && this.kpContainer().contains(this.activeInput)) ? this.activeInput : null;
    if(!input){
      const list = this.kpVisibleInputs();
      if(!list.length) return;
      input = list[0]; input.focus({preventScroll:true});
    }
    vibrate(7);
    const mode = this.kpMode(input);
    if(k==='next' || k==='prev'){
      const list = this.kpNavList(input);
      const idx = list.indexOf(input);
      const t = list[Math.max(0, Math.min(list.length-1, idx + (k==='next'?1:-1)))];
      if(t) t.focus({preventScroll:true});
      return;
    }
    const fresh = !!input.dataset.fresh;
    let v = fresh ? '' : input.value;
    if(k==='ac'){ v = ''; }
    else if(k==='del'){ v = fresh ? '' : v.slice(0,-1); }
    else if(k==='.'){
      if(mode==='dec'){ if(v.includes('.')) return; v = (v===''?'0':v)+'.'; }
      else if(mode==='time'){ if(v.includes(':') || v==='') return; v += ':'; }
      else if(mode==='neg'){ if(v!=='') return; v = '-'; }
      else return;
    }
    else if(/^[0-9]$/.test(k)){
      if(mode==='dec' && v.includes('.') && v.split('.')[1].length>=2) return;
      if(mode==='time' && /^\d{2}$/.test(v)) v += ':';
      const max = parseInt(input.getAttribute('maxlength'),10);
      if(max>0 && v.length>=max) return;
      if(mode==='int' && !input.getAttribute('maxlength') && v.length>=(input.classList.contains('spc-cell-input')?3:6)) return;
      v += k;
    }
    else return;
    input.value = v;
    delete input.dataset.fresh;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.classList.remove('bump'); void input.offsetWidth; input.classList.add('bump');
  }

  /* ---------- efek interaksi: ripple + haptic ---------- */
  initFX(){
    const sel = '.btn,.key,.icon-btn,.nav-btn,.tile-btn,.list-row.tappable,.segmented-opt,.mini-seg-opt,.picker-opt,.app-picker-btn,.alert-btn,.timing-add-stop-btn,.swipe-delete,.chip,.title-trailing-btn';
    document.addEventListener('pointerdown', e=>{
      const el = e.target.closest(sel);
      if(!el || el.hasAttribute('disabled')) return;
      const r = el.getBoundingClientRect();
      const size = Math.max(r.width, r.height) * 1.6;
      const dot = document.createElement('span');
      dot.className = 'ripple';
      dot.style.width = dot.style.height = size+'px';
      dot.style.left = (e.clientX - r.left - size/2)+'px';
      dot.style.top = (e.clientY - r.top - size/2)+'px';
      el.appendChild(dot);
      setTimeout(()=>dot.remove(), 650);
    }, {passive:true});
    // haptic di setiap sentuhan & input (papan angka punya haptic sendiri)
    document.addEventListener('pointerdown', e=>{
      if(e.target.closest && e.target.closest('#keypad')) return;
      if(e.target.closest && e.target.closest('button,a,input,select,label,summary,[role="button"],.tappable,.history-card,.swipe-wrap,.ios-switch,.setting-item,.picker-opt')) vibrate(5);
    }, {passive:true});
    document.addEventListener('input', e=>{ if(e.isTrusted) vibrate(4); }, true);
    document.addEventListener('change', e=>{ if(e.target && e.target.type==='checkbox') vibrate(10); }, true);
  }

  clearCalculatorInputs(){
    this.dom.measureBody.querySelectorAll('.measure-input').forEach(inp=>{ inp.value=''; inp.classList.remove('spec-fail'); });
    this.dom.headNoInput.value = '';
    this.dom.resultContainer.innerHTML = '';
    this.setKeypad(true);
    const first = this.dom.measureBody.querySelector('.measure-input');
    if(first) first.focus({preventScroll:true});
    vibrate(10);
  }

  /* ---------- calculate ---------- */
  handleCalculate(){
    const inputs = this.getCalculatorInputs();
    if(!inputs) return;
    const btn = this.dom.generateBtn;
    const originalHTML = btn.innerHTML;
    const inl = this.dom.calcInlineBtn, inlHTML = inl.innerHTML;
    btn.innerHTML = '<span class="spinner"></span><span>Menghitung…</span>';
    btn.setAttribute('disabled','');
    inl.innerHTML = '<span class="spinner"></span><span>Menghitung…</span>';
    inl.setAttribute('disabled','');
    setTimeout(()=>{
      try{
        const profile = this.storage.getActiveProfile();
        const resultData = this.calculator.calculate(inputs, profile.standards);
        resultData.standards = JSON.parse(JSON.stringify(profile.standards));
        this.currentResult = resultData;
        this.storage.addHistory(resultData);
        this.logActivityToFirebase(resultData);
        this.renderResult(resultData);
        this.setKeypad(false);
        if(this.activeInput) this.activeInput.blur();
        vibrate(resultData.overallStatus==='pass' ? [12] : [12,40,12]);
      }catch(err){
        console.error('Gagal menghitung:', err);
        this.showToast('Gagal menghitung: '+(err.message||'terjadi kesalahan tak terduga'));
      }finally{
        btn.innerHTML = originalHTML;
        btn.removeAttribute('disabled');
        inl.innerHTML = inlHTML;
        inl.removeAttribute('disabled');
      }
    }, 380);
  }

  /* ---------- render: profile select / list ---------- */
  renderAll(){
    const active = this.storage.getActiveProfile();
    this.dom.profileValue.textContent = active.name;
    this.renderProfileList();
    this.renderSettingsForms();
    if(this.activeView==='history') this.renderHistoryList();
  }

  renderProfileList(){
    const profiles = this.storage.getProfiles();
    const activeId = this.storage.getActiveProfileId();
    this.dom.profileListContainer.innerHTML = Object.entries(profiles).map(([id,p])=>{
      const trailing = id==='default'
        ? '<span class="default-tag">Default</span>'
        : p.global ? '<span class="default-tag">Dev</span>'
        : '<button class="icon-btn danger profile-delete-btn" data-id="'+id+'" style="width:30px;height:30px;">'+ICON_MINUS_CIRCLE+'</button>';
      return '<div class="list-row tappable profile-row'+(id===activeId?' active-profile':'')+'" data-id="'+esc(id)+'">'
        + '<div class="profile-row-inner"><span class="row-label">'+esc(p.name)+'</span>'
        + '<svg class="profile-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg></div>'
        + trailing + '</div>';
    }).join('');

    this.dom.profileListContainer.querySelectorAll('.profile-row').forEach(row=>{
      row.addEventListener('click', (e)=>{
        if(e.target.closest('.profile-delete-btn')) return;
        this.storage.setActiveProfile(row.dataset.id);
        this.renderAll();
        vibrate(6);
      });
    });
    this.dom.profileListContainer.querySelectorAll('.profile-delete-btn').forEach(btn=>{
      btn.addEventListener('click', (e)=>{
        e.stopPropagation();
        this.openAlert('Hapus Profile?', 'Standar dan pengaturan pada profile ini akan dihapus permanen.', [
          {text:'Batal', style:'cancel'},
          {text:'Hapus', style:'destructive', onClick:()=>{ this.storage.deleteProfile(btn.dataset.id); this.renderAll(); }}
        ]);
      });
    });
  }

  handleAddProfile(){
    const name = this.dom.newProfileName.value.trim();
    if(!name) return;
    this.storage.addProfile(name);
    this.dom.newProfileName.value = '';
    this.renderAll();
    vibrate(10);
  }

  /* ---------- settings forms ---------- */
  renderSettingsForms(){
    const profile = this.storage.getActiveProfile();
    if(!profile) return;
    this.dom.editingProfileName.textContent = profile.name;
    const { standards } = profile;
    const ro = !!profile.global;
    this.dom.saveSettingsBtn.classList.toggle('hidden', ro);
    this.dom.resetStandardsBtn.classList.toggle('hidden', ro);
    const roNote = ro ? '<div class="dv-note" style="padding:14px 18px 4px">Profile ini diatur oleh developer dan tidak bisa diubah di device ini.</div>' : '';
    const build = (keys)=> roNote + keys.map(key=>{
      const s = standards[key] || {min:null,max:null};
      const ico = ICO_MAP[key] || ['•','#8E8E93'];
      return '<div class="setting-item"><span class="set-ico" style="background:color-mix(in srgb,'+ico[1]+' 16%, transparent);color:'+ico[1]+'">'+ico[0]+'</span><label>'+key+'</label><div class="setting-inputs">'
        + '<input type="text" inputmode="none" autocomplete="off" class="mini-field" placeholder="Min" data-key="'+key+'" data-type="min" value="'+(s.min ?? '')+'"'+(ro?' disabled':'')+'>'
        + '<span class="field-dash">–</span>'
        + '<input type="text" inputmode="none" autocomplete="off" class="mini-field" placeholder="Max" data-key="'+key+'" data-type="max" value="'+(s.max ?? '')+'"'+(ro?' disabled':'')+'>'
        + '</div></div>';
    }).join('');
    this.dom.panelGeneral.innerHTML = build(['Seam Thickness','Seam Length','Body Hook','Cover Hook','%BHB','Freespace']);
    this.dom.panelOverlap.innerHTML = build(['Actual Overlap','% Overlap']);
  }

  handleSaveSettings(){
    const activeId = this.storage.getActiveProfileId();
    const currentProfile = this.storage.getActiveProfile();
    if(currentProfile.global) return;
    const newStandards = JSON.parse(JSON.stringify(currentProfile.standards));
    document.querySelectorAll('#view-settings input[data-key]').forEach(input=>{
      const { key, type } = input.dataset;
      const val = input.value.trim();
      if(!newStandards[key]) newStandards[key] = {min:null,max:null};
      newStandards[key][type] = val==='' ? null : parseFloat(val);
    });
    this.storage.updateStandards(activeId, newStandards);
    const label = this.dom.saveLabel, icon = this.dom.saveIcon;
    const prevLabel = label.textContent;
    icon.innerHTML = '<path d="M5 13l4 4L19 7"/>';
    label.textContent = 'Tersimpan';
    vibrate(12);
    setTimeout(()=>{ icon.innerHTML = '<path d="M12 5v14M5 12h14"/>'; label.textContent = prevLabel; }, 1400);
  }

  handleResetStandards(){
    if(this.storage.getActiveProfile().global) return;
    this.openAlert('Reset Standar?', 'Nilai toleransi profile ini akan dikembalikan ke pengaturan pabrik.', [
      {text:'Batal', style:'cancel'},
      {text:'Reset', style:'destructive', onClick:()=>{
        const activeId = this.storage.getActiveProfileId();
        this.storage.updateStandards(activeId, this.storage.getDefaultStandards());
        this.renderSettingsForms();
      }}
    ]);
  }

  /* ---------- history ---------- */
  handleClearHistory(){
    this.openAlert('Hapus Semua Riwayat?', 'Seluruh log pengukuran yang tersimpan akan dihapus permanen.', [
      {text:'Batal', style:'cancel'},
      {text:'Hapus Semua', style:'destructive', onClick:()=>{ this.storage.clearHistory(); this.renderHistoryList(); }}
    ]);
  }

  renderHistoryList(){
    const history = this.storage.getHistory();
    if(history.length===0){
      this.dom.historyListContainer.innerHTML =
        '<div class="empty-state">'
        + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>'
        + '<h4>Belum Ada Pengukuran</h4><p>Hasil kalkulasi akan muncul di sini.</p></div>';
      return;
    }
    this.dom.historyListContainer.innerHTML = history.map((record, index)=>{
      const date = new Date(record.timestamp).toLocaleString('id-ID', {dateStyle:'medium', timeStyle:'short'});
      const headText = record.inputs.headNo ? ('H#'+record.inputs.headNo) : '';
      const statusLabel = record.overallStatus==='pass' ? 'LOLOS' : 'GAGAL';
      return '<div class="swipe-wrap" data-timestamp="'+record.timestamp+'">'
        + '<div class="swipe-actions"><button class="swipe-delete" data-timestamp="'+record.timestamp+'">'+ICON_TRASH+'<span>Hapus</span></button></div>'
        + '<div class="swipe-content"><div class="card history-card '+record.overallStatus+'" data-index="'+index+'">'
        + '<div class="history-head"><div class="history-meta"><span class="history-profile">'+record.inputs.profileName+'</span><span class="history-date">'+date+'</span></div>'
        + '<span class="status-pill '+record.overallStatus+'">'+statusLabel+(headText?(' · '+headText):'')+'</span></div>'
        + '<div class="history-details">'+this.generateResultHTML(record, true, index)+'</div>'
        + '</div></div></div>';
    }).join('');

    this.dom.historyListContainer.querySelectorAll('.swipe-content').forEach(el=>this.makeSwipeable(el));
  }

  makeSwipeable(contentEl){
    const wrap = contentEl.closest('.swipe-wrap');
    let startX=0, startY=0, curX=0, dragging=false, decided=false, open=false;
    const OPEN_X = -84;
    const onDown = (e)=>{
      startX = (e.touches?e.touches[0].clientX:e.clientX);
      startY = (e.touches?e.touches[0].clientY:e.clientY);
      dragging=true; decided=false;
    };
    const onMove = (e)=>{
      if(!dragging) return;
      const x = (e.touches?e.touches[0].clientX:e.clientX);
      const y = (e.touches?e.touches[0].clientY:e.clientY);
      const dx = x-startX, dy = y-startY;
      if(!decided){
        if(Math.abs(dx)>Math.abs(dy) && Math.abs(dx)>8) decided='h';
        else if(Math.abs(dy)>8) decided='v';
        else return;
      }
      if(decided!=='h') return;
      let base = open ? OPEN_X : 0;
      let next = base + dx;
      next = Math.max(OPEN_X-16, Math.min(0, next));
      curX = next;
      contentEl.style.transition = 'none';
      contentEl.style.transform = 'translateX('+next+'px)';
    };
    const onUp = ()=>{
      if(!dragging) return;
      dragging=false;
      contentEl.style.transition = '';
      if(decided==='h'){
        if(curX < OPEN_X/2){ contentEl.style.transform='translateX('+OPEN_X+'px)'; open=true; }
        else { contentEl.style.transform='translateX(0)'; open=false; }
      } else if(decided!=='h' && open){
        contentEl.style.transform='translateX(0)'; open=false;
      }
      decided=false;
    };
    contentEl.addEventListener('mousedown', onDown);
    contentEl.addEventListener('touchstart', onDown, {passive:true});
    window.addEventListener('mousemove', onMove);
    contentEl.addEventListener('touchmove', onMove, {passive:true});
    window.addEventListener('mouseup', onUp);
    contentEl.addEventListener('touchend', onUp);

    const delBtn = wrap.querySelector('.swipe-delete');
    delBtn.addEventListener('click', ()=>{
      const ts = parseFloat(wrap.dataset.timestamp);
      wrap.style.transition = 'max-height .3s var(--ease-out), opacity .3s var(--ease-out), margin .3s var(--ease-out)';
      wrap.style.maxHeight = wrap.offsetHeight+'px';
      requestAnimationFrame(()=>{
        wrap.style.maxHeight = '0px';
        wrap.style.opacity = '0';
        wrap.style.marginBottom = '0px';
      });
      vibrate(14);
      setTimeout(()=>{ this.storage.deleteHistoryAt(ts); this.renderHistoryList(); }, 300);
    });
  }

  toggleHistoryDetail(cardEl){
    const wrapper = cardEl.querySelector('.history-details');
    const isOpen = cardEl.classList.contains('expanded');
    document.querySelectorAll('.history-card.expanded').forEach(c=>{
      if(c!==cardEl){ c.classList.remove('expanded'); c.querySelector('.history-details').style.maxHeight = null; }
    });
    if(isOpen){ cardEl.classList.remove('expanded'); wrapper.style.maxHeight = null; }
    else { cardEl.classList.add('expanded'); wrapper.style.maxHeight = wrapper.scrollHeight+'px'; }
  }

  /* ---------- result rendering ---------- */
  generateResultHTML(record, showRaw, historyIndex){
    const { inputs, results, checks, overlapPoints } = record;
    const dataAttr = historyIndex!==undefined && historyIndex!==null ? ('data-history-idx="'+historyIndex+'"') : 'data-is-current="true"';

    const specHTML = '<div class="spec-chip-row">'
      + '<div class="spec-chip"><span class="l">Body</span><span class="v">'+fmt(inputs.bodyThickness)+'</span></div>'
      + '<div class="spec-chip"><span class="l">EOE</span><span class="v">'+fmt(inputs.eoeThickness)+'</span></div>'
      + '<div class="spec-chip"><span class="l">Mode</span><span class="v">'+inputs.mode+'-Pt</span></div>'
      + '</div>';

    let failureHTML = '';
    if(record.overallStatus==='fail'){
      const reasons = this._getFailureDetails(record);
      if(reasons) failureHTML = '<div class="failure-banner">'+ICON_INFO.replace('viewBox="0 0 24 24"','viewBox="0 0 24 24"')+'<span>'+reasons+'</span></div>';
    }

    const items = [
      {k:'Seam Thickness', l:'ST', v:fmt(results['Seam Thickness']), h:false},
      {k:'Seam Length', l:'SL', v:fmt(results['Seam Length']), h:false},
      {k:'Body Hook', l:'BH', v:fmt(results['Body Hook']), h:false},
      {k:'Cover Hook', l:'CH', v:fmt(results['Cover Hook']), h:false},
      {k:'%BHB', l:'BHB', v:fmt(results['%BHB'],0)+'%', h:true, type:'bhb'},
      {k:'Freespace', l:'FS', v:fmt(results['Freespace']), h:true, type:'freespace'}
    ];
    const gridHTML = '<div class="stat-grid">'+items.map(i=>
      '<div class="stat-tile"><span class="l">'+i.l+(i.h?('<span class="help-dot" '+dataAttr+' data-type="'+i.type+'">'+ICON_INFO+'</span>'):'')+'</span>'
      + '<span class="v '+checks[i.k]+'">'+i.v+'</span></div>'
    ).join('')+'</div>';

    let overlapHTML = '<div class="overlap-block">';
    overlapPoints.forEach((p,i)=>{
      overlapHTML += '<div class="overlap-row"><span class="overlap-point">'+p.label+'</span><div class="overlap-metrics">'
        + '<div class="overlap-metric"><small>Actual <span class="help-dot" '+dataAttr+' data-type="actual" data-point="'+i+'">'+ICON_INFO+'</span></small><span class="'+checks['actual_overlap_'+i]+'">'+fmt(p.actual)+'</span></div>'
        + '<div class="overlap-metric"><small>% <span class="help-dot" '+dataAttr+' data-type="percent" data-point="'+i+'">'+ICON_INFO+'</span></small><span class="'+checks['percent_overlap_'+i]+'">'+fmt(p.percent,0)+'%</span></div>'
        + '</div></div>';
    });
    overlapHTML += '<div class="overlap-row summary"><span class="overlap-point avg">AVG</span><div class="overlap-metrics">'
      + '<div class="overlap-metric"><small>Avg Act</small><span class="'+checks['Actual Overlap']+'">'+fmt(results['Actual Overlap'])+'</span></div>'
      + '<div class="overlap-metric"><small>Avg %</small><span class="'+checks['% Overlap']+'">'+fmt(results['% Overlap'],0)+'%</span></div>'
      + '</div></div></div>';

    let rawHTML = '';
    if(showRaw){
      const rawParams = ['Seam Thickness','Seam Length','Body Hook','Cover Hook'];
      rawHTML = '<div class="raw-block"><div class="raw-title">Input Data</div>';
      rawParams.forEach(key=>{
        const values = inputs.measurements[key] || [];
        const valsHTML = values.map(v=>'<span>'+fmt(v)+'</span>').join('<span class="sep">|</span>');
        rawHTML += '<div class="raw-row"><span>'+key+'</span><div class="raw-values">'+valsHTML+'</div></div>';
      });
      rawHTML += '</div>';
    }

    return specHTML+failureHTML+gridHTML+overlapHTML+rawHTML;
  }

  _getFailureDetails(record){
    const { checks, overlapPoints } = record;
    const failures = [];
    Object.entries(checks).forEach(([key,status])=>{
      if(status==='fail'){
        let name = key;
        if(key.startsWith('actual_overlap_')) name = 'Act. Overlap '+overlapPoints[key.split('_').pop()].label;
        else if(key.startsWith('percent_overlap_')) name = '% Overlap '+overlapPoints[key.split('_').pop()].label;
        failures.push(name);
      }
    });
    return failures.length ? 'Perlu perhatian: '+failures.join(', ') : '';
  }

  renderResult(data){
    const statusLabel = data.overallStatus==='pass' ? 'LOLOS' : 'GAGAL';
    const caption = data.overallStatus==='pass' ? 'Seluruh parameter dalam toleransi' : 'Ada parameter di luar toleransi';
    const iconSVG = data.overallStatus==='pass'
      ? '<svg viewBox="0 0 64 64" width="60" height="60" fill="none"><circle class="status-ring" cx="32" cy="32" r="28" stroke="currentColor" stroke-width="3"/><path class="status-check" d="M19 33l8.5 8.5L46 21" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      : '<svg viewBox="0 0 64 64" width="60" height="60" fill="none"><circle class="status-ring" cx="32" cy="32" r="28" stroke="currentColor" stroke-width="3"/><path class="status-check" d="M21 21l22 22M43 21L21 43" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    const html = '<div class="card result-card '+(data.overallStatus==='fail'?'fail-status':'')+'" id="liveResultCard">'
      + '<div class="result-status"><span class="status-icon-wrap">'+iconSVG+'</span>'
      + '<span class="status-title">'+statusLabel+'</span><span class="status-caption">'+caption+'</span></div>'
      + this.generateResultHTML(data, false)
      + '<div class="result-actions"><button class="btn btn-destructive" id="resultAllClearBtn">'+ICON_RESET+'<span>All Clear</span></button></div>'
      + '</div>';
    this.dom.resultContainer.innerHTML = html;
    this._kpSavedTop = null;

    const card = document.getElementById('liveResultCard');
    document.getElementById('resultAllClearBtn').addEventListener('click', ()=>{
      this.dom.scrollArea.scrollTo({top:0, behavior:'auto'});
      this.clearCalculatorInputs();
    });
    requestAnimationFrame(()=>{ requestAnimationFrame(()=>card.classList.add('show')); });

    card.querySelectorAll('.stat-tile .v').forEach((el,i)=>{
      const end = parseFloat(el.textContent);
      if(isNaN(end)) return;
      const decimals = el.textContent.includes('%') ? 0 : 2;
      const suffix = el.textContent.includes('%') ? '%' : '';
      animateValue(el, end, decimals, suffix, 120+i*70);
    });
    card.querySelectorAll('.overlap-metric span').forEach((el,i)=>{
      const txt = el.textContent;
      const end = parseFloat(txt);
      if(isNaN(end)) return;
      const decimals = txt.includes('%') ? 0 : 2;
      const suffix = txt.includes('%') ? '%' : '';
      animateValue(el, end, decimals, suffix, 500+i*40);
    });

    setTimeout(()=>{ this.dom.resultContainer.scrollIntoView({behavior:'smooth', block:'start'}); }, 60);
  }

  handleHelpClick(el){
    const type = el.dataset.type;
    const point = el.dataset.point ? parseInt(el.dataset.point) : null;
    let record = null;
    if(el.dataset.isCurrent) record = this.currentResult;
    else { const idx = parseInt(el.dataset.historyIdx); record = this.storage.getHistory()[idx]; }
    if(record) this.showBreakdown(record, type, point);
  }

  showBreakdown(record, type, pointIdx){
    const { inputs, results, overlapPoints } = record;
    const bt = inputs.bodyThickness, et = inputs.eoeThickness, m = inputs.measurements;
    let title='', content='';
    const getAvg = (p)=>results[p];
    const calcDenom = (sl)=> (sl-(2*et+bt)).toFixed(3);

    if(type==='actual'){
      const pt = overlapPoints[pointIdx];
      const sl=m['Seam Length'][pointIdx], bh=m['Body Hook'][pointIdx], ch=m['Cover Hook'][pointIdx];
      title = 'Actual Overlap ('+pt.label+')';
      content = '<div class="formula-card"><span class="formula-label">Formula</span><code class="formula-math">(CH + BH + EOE) - SL</code>'
        + '<span class="formula-label">Angka</span><code class="formula-math">('+fmt(ch)+' + '+fmt(bh)+' + '+fmt(et)+') - '+fmt(sl)+'</code>'
        + '<div class="formula-result"><span class="rl">Hasil</span><span class="rv">'+fmt(pt.actual)+' mm</span></div></div>';
    } else if(type==='percent'){
      const pt = overlapPoints[pointIdx];
      const sl = m['Seam Length'][pointIdx];
      const denom = calcDenom(sl);
      title = '% Overlap ('+pt.label+')';
      content = '<div class="formula-card"><span class="formula-label">Formula</span><code class="formula-math">(Actual / (SL - (2×EOE + Body))) × 100</code>'
        + '<span class="formula-label">Angka</span><code class="formula-math">('+fmt(pt.actual,3)+' / ('+fmt(sl)+' - (2×'+fmt(et)+' + '+fmt(bt)+'))) × 100</code>'
        + '<code class="formula-math">('+fmt(pt.actual,3)+' / '+denom+') × 100</code>'
        + '<div class="formula-result"><span class="rl">Hasil</span><span class="rv">'+fmt(pt.percent,0)+'%</span></div></div>';
    } else if(type==='bhb'){
      const bhAvg = getAvg('Body Hook'), slAvg = getAvg('Seam Length');
      const denom = calcDenom(slAvg);
      title = '% BHb (Avg)';
      content = '<div class="formula-card"><span class="formula-label">Formula</span><code class="formula-math">((BH - Body) / (SL - (2×EOE + Body))) × 100</code>'
        + '<span class="formula-label">Angka</span><code class="formula-math">(('+fmt(bhAvg)+' - '+fmt(bt)+') / ('+fmt(slAvg)+' - (2×'+fmt(et)+' + '+fmt(bt)+'))) × 100</code>'
        + '<code class="formula-math">('+fmt(bhAvg-bt,3)+' / '+denom+') × 100</code>'
        + '<div class="formula-result"><span class="rl">Hasil</span><span class="rv">'+fmt(results['%BHB'],0)+'%</span></div></div>';
    } else if(type==='freespace'){
      const stAvg = getAvg('Seam Thickness');
      title = 'Freespace';
      content = '<div class="formula-card"><span class="formula-label">Formula</span><code class="formula-math">ST - (3×EOE + 2×Body)</code>'
        + '<span class="formula-label">Angka</span><code class="formula-math">'+fmt(stAvg)+' - (3×'+fmt(et)+' + 2×'+fmt(bt)+')</code>'
        + '<code class="formula-math">'+fmt(stAvg)+' - '+fmt(3*et+2*bt,3)+'</code>'
        + '<div class="formula-result"><span class="rl">Hasil</span><span class="rv">'+fmt(results['Freespace'])+' mm</span></div></div>';
    }
    this.openSheet(title, content);
  }
}

document.addEventListener('DOMContentLoaded', ()=>{ window.__app = new App(); });
})();
