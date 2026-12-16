'use strict';
/* ================== مشوار قها — تطبيق ================== */
const $ = (s, r = document) => r.querySelector(s);
const QAHA = { lat: 30.28011, lng: 31.20531 };
const TTL = 4 * 60 * 1000;

const store = {
  get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};
function inAppBrowser() {
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|Snapchat/i.test(ua);
}
const S = {
  token: store.get('mq_token') || '',
  user: null, tab: 'home', drivers: [], mine: [], incoming: [], stats: null, admin: null,
  pos: null, geoErr: '', geoState: 'idle', net: true, pollTimer: null, lastSig: '', lastIncoming: '',
  map: null, mapwrap: null, markers: new Map(), meMarker: null, follow: true, busy: false,
  simple: store.get('mq_simple') === '1', invCache: new Map(), ledger: null
};

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  car: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M6.5 17V9.8a1.8 1.8 0 0 1 1.1-1.65l3.1-1.3a3 3 0 0 1 2.6 0l3.1 1.3A1.8 1.8 0 0 1 17.5 9.8V17"/><circle cx="7.8" cy="17.5" r="1.7"/><circle cx="16.2" cy="17.5" r="1.7"/><path d="M6.5 12.5h11"/></svg>',
  bag: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.5h2.2l1.4 3.6-1.8 1.3a11 11 0 0 0 5.2 5.2l1.3-1.8 3.6 1.4v2.2a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s6-5.3 6-10a6 6 0 1 0-12 0c0 4.7 6 10 6 10Z"/><circle cx="12" cy="11" r="2.3"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.5Z"/></svg>',
  clock: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  home: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1v-9.5Z"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg>',
  user: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6l7-3Z"/><path d="M9 12l2 2 4-4"/></svg>',
  loc: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/></svg>',
  warn: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4.5 21 19H3L12 4.5Z"/><path d="M12 10v4M12 16.6h.01"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z"/><path d="M16 8.5a5 5 0 0 1 0 7"/><path d="M18.7 6a8.5 8.5 0 0 1 0 12"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5h12v17l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4v-17Z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  book: '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 5.5A2 2 0 0 1 6.5 3.5H19v17H6.5a2 2 0 0 1-2-2v-13Z"/><path d="M8 3.5v17M11.5 8.5h4M11.5 12.5h4"/></svg>',
  camera: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5h3l1.4-2h7.2l1.4 2h3v11H4v-11Z"/><circle cx="12" cy="13.5" r="3.2"/></svg>'
};
const SPK_ICON = ICON.speaker;

/* ---------- مساعدات ---------- */
async function callPeer(reqId, who) {
  try {
    const out = await api('/api/requests/' + reqId + '/call', { method: 'POST', body: { who: who || '' } });
    toast('بنفتح الاتصال…');
    location.href = out.url;
  } catch (e) { toast(e.message || 'الاتصال مش متاح', 'err'); }
}
function telHref(phone) {
  const p = String(phone || '').replace(/[^\d+]/g, '');
  if (/^01\d{9}$/.test(p)) return 'tel:+20' + p.slice(1);
  return 'tel:' + p;
}
function fmtDist(m) { if (m == null) return ''; if (m < 30) return 'جنبك'; return m < 1000 ? Math.round(m) + ' م' : (m / 1000).toFixed(1) + ' كم'; }
function fmtMoney(n) { return Math.round(Number(n) || 0).toLocaleString('ar-EG') + ' ج'; }
const fmtNum = n => Number(n || 0).toLocaleString('ar-EG');
function fmtTime(ts) {
  if (!ts) return '';
  const d = new Date(ts), now = new Date();
  const t = d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return 'النهارده ' + t;
  return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) + ' · ' + t;
}
function lastSeenText(ts) {
  if (!ts) return '';
  const secs = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (secs < 60) return 'دلوقتي';
  const mins = Math.round(secs / 60);
  if (mins === 1) return 'قبل دقيقة';
  if (mins === 2) return 'قبل دقيقتين';
  if (mins <= 10) return 'قبل ' + fmtNum(mins) + ' دقايق';
  if (mins < 60) return 'قبل ' + fmtNum(mins) + ' دقيقة';
  const hrs = Math.round(mins / 60);
  if (hrs === 1) return 'قبل ساعة';
  if (hrs === 2) return 'قبل ساعتين';
  if (hrs <= 10) return 'قبل ' + fmtNum(hrs) + ' ساعات';
  if (hrs < 24) return 'قبل ' + fmtNum(hrs) + ' ساعة';
  return fmtTime(ts);
}
function initials(n) { const p = String(n || '؟').trim().split(/\s+/); return p.length > 1 ? p[0][0] + p[1][0] : p[0][0]; }
let toastTimer = null;
function toast(msg, kind) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast' + (kind === 'err' ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3200);
}
/* ---------- الكلام: قراءة صوتية عربية ---------- */
let voiceAr = null, voiceTried = false;
function pickVoice() {
  voiceTried = true;
  try {
    const vs = (window.speechSynthesis && speechSynthesis.getVoices()) || [];
    const ar = vs.filter(v => /^ar/i.test(v.lang || ''));
    voiceAr = ar.find(v => /EG/i.test(v.lang)) || ar[0] || null;
  } catch (e) { voiceAr = null; }
}
function speak(text) {
  const clean = String(text == null ? '' : text).replace(/[★•·]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  try {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return false;
    if (!voiceTried) pickVoice();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'ar-EG'; u.rate = .95; u.pitch = 1; u.volume = 1;
    if (voiceAr) u.voice = voiceAr;
    try { speechSynthesis.cancel(); } catch (e) {}
    speechSynthesis.speak(u);
    return true;
  } catch (e) { return false; }
}
function spk(text) {
  return '<button class="spk" type="button" data-act="say" data-say="' + esc(text) + '" aria-label="اسمع">' + SPK_ICON + '</button>';
}
function openSheet(html) { const s = $('#sheet'); s.innerHTML = '<div class="sheet-inner">' + html + '</div>'; s.classList.remove('hidden'); }
function closeSheet() { stopChat(); const s = $('#sheet'); s.classList.add('hidden'); s.innerHTML = ''; }

/* ---------- نداءات ---------- */
async function loadSessions() {
  try { const r = await api('/api/sessions'); S.sessions = r.sessions || []; }
  catch (e) { S.sessions = []; }
  render();
}
async function api(path, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 12000);
  try {
    const res = await fetch(path, {
      method: opts.method || 'GET',
      headers: Object.assign({ 'content-type': 'application/json' }, S.token ? { authorization: 'Bearer ' + S.token } : {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal, cache: 'no-store'
    });
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) { const err = new Error(data.error || 'حصل خطأ، جرب تاني'); err.status = res.status; throw err; }
    return data;
  } finally { clearTimeout(timer); }
}

/* ---------- دخول ---------- */
let authMode = 'login', authRole = 'client';
function showAuth() {
  $('#auth').classList.remove('hidden');
  $('#app').classList.add('hidden');
  const hint = $('#inappHint'), cp = $('#copyLink');
  if (hint) hint.classList.toggle('hidden', !inAppBrowser());
  if (cp) cp.style.display = inAppBrowser() ? '' : 'none';
}
function showLoading() {
  $('#auth').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#nav').innerHTML = '';
  $('#main').innerHTML = '<div class="card" style="margin-top:40px;text-align:center">' +
    '<p style="font-weight:800;font-size:15px">بنجهّز حسابك…</p>' +
    '<p class="muted" style="font-size:12.5px;margin-top:6px">لو ماطلعناش، اضغط تحديث.</p></div>';
}
function syncAuthForm() {
  const reg = authMode === 'register';
  $('#nameField').classList.toggle('hidden', !reg);
  $('#carField').classList.toggle('hidden', !(reg && authRole === 'driver'));
  $('#authSubmit').textContent = reg ? 'إنشاء الحساب' : 'دخول';
  $('#modeToggle').textContent = reg ? 'عندك حساب؟ ادخل' : 'معندكش حساب؟ سجّل جديد';
  $('#authNote').textContent = reg && authRole === 'driver'
    ? 'حساب السائق بيتفعّل بعد موافقة الإدارة، وبعدها تشغّل موقعك وتستقبل الطلبات.'
    : reg ? 'التسجيل برقم موبايلك ورقم سري بسيط.' : 'ادخل برقمك والرقم السري.';
}
function setToken(t) { S.token = t; store.set('mq_token', t); }
function logoutLocal() {
  S.token = ''; S.user = null; store.del('mq_token');
  clearTimeout(S.pollTimer); showAuth();
}
async function doLogout() {
  try { await api('/api/logout', { method: 'POST' }); } catch (e) {}
  logoutLocal();
  toast('تم الخروج');
}
function bindAuth() {
  const cp = $('#copyLink');
  if (cp) cp.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.origin + '/'); toast('اتنسخ، افتحه من سفاري أو كروم'); }
    catch (e) { toast('انسخ اللينك من شريط العنوان', 'err'); }
  });
  $('#roleSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-role]'); if (!b) return;
    authRole = b.dataset.role;
    document.querySelectorAll('#roleSeg .seg-btn').forEach(x => x.classList.toggle('on', x === b));
    syncAuthForm();
  });
  $('#forgotBtn').addEventListener('click', () => {
    openSheet('<div class="sheet-head"><h3>استعادة الحساب</h3><button class="closebtn" data-close>✕</button></div>' +
      '<form id="forgotForm"><label class="field"><span>رقم الموبايل اللي سجلت بيه</span>' +
      '<input name="phone" type="tel" inputmode="numeric" dir="ltr" maxlength="13" placeholder="01xxxxxxxxx"></label>' +
      '<button class="btn primary big" type="submit">ابعت طلب للإدارة</button>' +
      '<p class="fineprint">هنبلغ إدارة مشوار قها، وهي هتديك باسورد مؤقت على رقمك.</p></form>');
  });
  $('#modeToggle').addEventListener('click', () => {
    authMode = authMode === 'login' ? 'register' : 'login';
    syncAuthForm();
  });
  $('#authForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, btn = $('#authSubmit');
    const body = {
      role: authRole,
      name: f.name.value.trim(),
      phone: f.phone.value.trim(),
      password: f.password.value.trim(),
      car: f.car.value.trim()
    };
    btn.disabled = true; btn.textContent = 'لحظة…';
    try {
      const out = await api(authMode === 'login' ? '/api/login' : '/api/register', { method: 'POST', body });
      setToken(out.token); S.user = out.user;
      $('#auth').classList.add('hidden'); $('#app').classList.remove('hidden');
      S.tab = 'home'; startGeo(); poll();
      toast(authMode === 'register' ? 'أهلاً بيك في مشوار قها' : 'نورت تاني');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      btn.disabled = false; syncAuthForm();
    }
  });
  syncAuthForm();
}

/* ---------- الموقع ---------- */
let lastLocSent = { t: 0, lat: 0, lng: 0 };
function startGeo() {
  if (!navigator.geolocation) { S.geoErr = 'المتصفح مش بيدعم تحديد الموقع'; S.geoState = 'unsupported'; render(); return; }
  if (S.geoState === 'asking') return;
  S.geoState = 'asking'; S.geoErr = ''; render();
  navigator.geolocation.watchPosition(p => {
    S.pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
    S.geoErr = ''; S.geoState = 'granted';
    onPos(); render();
  }, err => {
    S.geoState = err.code === 1 ? 'denied' : 'error';
    S.geoErr = err.code === 1 ? 'انت رافض صلاحية الموقع.' : 'مش قادرين نحدد موقعك دلوقتي. اتأكد إن الـGPS شغال.';
    render();
  }, { enableHighAccuracy: true, maximumAge: 8000, timeout: 25000 });
}
function geoCard(role) {
  const denied = S.geoState === 'denied';
  const asking = S.geoState === 'asking';
  const title = denied ? 'صلاحية الموقع مقفولة' : 'فعّل موقعك الأول';
  const body = denied
    ? 'من غير الموقع مش هنعرف نجيب لك أقرب سائق. افتحها من إعدادات المتصفح: دوس على علامة القفل (أو ⓘ) جنب عنوان الموقع ← صلاحية الموقع ← السماح، وبعدين اضغط «جرّب تاني». على الآيفون: الإعدادات ← Safari ← الموقع ← السماح.'
    : (role === 'driver'
      ? 'بنستخدم موقعك عشان نوصّل الطلبات القريبة منك ولما العميل يفتح الخريطة يشوف مكانك. موقعك بيتبعت وهو شغّال بس، ومش بيظهر لأي حد غير عملاء مشوار.'
      : 'بنستخدم موقعك عشان نلاقي أقرب السواقين ليك ونحدد نقطة الانطلاق. مش بنعرض موقعك لأي حد، ورقمك مش بيظهر غير للسائق اللي هيقبل طلبك لو انت سمحت.');
  return '<div class="card">' +
    '<div class="notice ' + (denied ? '' : 'info') + '"><span class="nico">' + ICON.pin + '</span><span><b>' + title + '</b><br>' + body + '</span></div>' +
    '<button class="btn primary big" data-act="allow-geo"' + (asking ? ' disabled' : '') + '>' +
    (asking ? 'بنطلب الإذن…' : denied ? 'جرّب تاني' : 'اسمح بالموقع') + '</button></div>';
}
function onPos() {
  if (!S.pos) return;
  if (S.map) {
    if (!S.meMarker) {
      S.meMarker = L.circleMarker([S.pos.lat, S.pos.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#0B6B4F', fillOpacity: 1 }).addTo(S.map);
    } else { S.meMarker.setLatLng([S.pos.lat, S.pos.lng]); }
    if (S.follow) S.map.setView([S.pos.lat, S.pos.lng], Math.max(S.map.getZoom(), 15), { animate: true });
  }
  if (S.user && S.user.role === 'driver' && S.user.status === 'active' && S.user.online) {
    const now = Date.now();
    const moved = lastLocSent.lat && (Math.abs(S.pos.lat - lastLocSent.lat) + Math.abs(S.pos.lng - lastLocSent.lng)) > 0.0004;
    if (now - lastLocSent.t > 12000 || moved) {
      lastLocSent = { t: now, lat: S.pos.lat, lng: S.pos.lng };
      api('/api/driver/location', { method: 'POST', body: { lat: S.pos.lat, lng: S.pos.lng } })
        .then(() => { setNet(true); }).catch(() => setNet(false));
    }
  }
  if (S.tab === 'home' && !S.lastSig) render();
}
function locHeartbeat() {
  if (!S.user || S.user.role !== 'driver' || !S.user.online || !S.pos) return;
  if (Date.now() - lastLocSent.t < 60000) return;
  lastLocSent = { t: Date.now(), lat: S.pos.lat, lng: S.pos.lng };
  api('/api/driver/location', { method: 'POST', body: { lat: S.pos.lat, lng: S.pos.lng } }).catch(() => {});
}

/* ---------- الخريطة ---------- */
const CAR_SVG = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 17h14M6.5 17V9.8a1.8 1.8 0 0 1 1.1-1.65l3.1-1.3a3 3 0 0 1 2.6 0l3.1 1.3A1.8 1.8 0 0 1 17.5 9.8V17"/><circle cx="7.8" cy="17.5" r="1.7"/><circle cx="16.2" cy="17.5" r="1.7"/><path d="M6.5 12.5h11"/></svg>';
function driverIcon(status) {
  const cls = status === 'busy' ? 'busy' : status === 'break' ? 'break' : status === 'offline' ? 'off' : 'free';
  return L.divIcon({
    className: 'dicon', iconSize: [34, 34], iconAnchor: [17, 17],
    html: '<div class="dicon-in ' + cls + '">' + CAR_SVG + '</div>'
  });
}
function ensureMap() {
  if (S.map) return;
  S.mapwrap = document.createElement('div');
  S.mapwrap.className = 'mapwrap';
  S.mapwrap.innerHTML = '<div id="map"></div>';
  const start = S.pos ? [S.pos.lat, S.pos.lng] : [QAHA.lat, QAHA.lng];
  S.map = L.map(S.mapwrap.querySelector('#map'), { zoomControl: false, attributionControl: true, zoomSnap: .5 })
    .setView(start, 14);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '© OpenStreetMap'
  }).addTo(S.map);
  S.map.on('dragstart', () => { S.follow = false; });
}
function attachMap() {
  const slot = $('#main [data-map]');
  if (!slot) return;
  ensureMap();
  if (S.mapwrap.parentNode !== slot) slot.appendChild(S.mapwrap);
  setTimeout(() => { if (S.map) S.map.invalidateSize(); }, 80);
  drawDrivers();
}
function drawDrivers() {
  if (!S.map) return;
  const seen = new Set();
  S.drivers.forEach(d => {
    if (d.lat == null || d.lng == null) return; // موقع قديم: مفيش دبوس
    seen.add(d.id);
    const ll = [d.lat, d.lng];
    const mk = S.markers.get(d.id);
    if (mk) { mk.setLatLng(ll); mk.setIcon(driverIcon(d.status)); }
    else {
      const m = L.marker(ll, { icon: driverIcon(d.status) }).addTo(S.map);
      m.on('click', () => toast(d.name + ' · ' + (DRV_STATE[d.status] || DRV_STATE.free)[0]));
      S.markers.set(d.id, m);
    }
  });
  S.markers.forEach((m, id) => { if (!seen.has(id)) { m.remove(); S.markers.delete(id); } });
}

/* ---------- التحديث اللحظي ---------- */
function setNet(ok) {
  if (S.net === ok) return;
  S.net = ok;
  const d = $('#netDot'); if (d) d.classList.toggle('off', !ok);
}
function schedulePoll() {
  clearTimeout(S.pollTimer);
  const active = S.mine.some(r => ['pending', 'accepted', 'on_way', 'arrived'].includes(r.status));
  const delay = (active || S.incoming.length) ? 3500 : 9000;
  S.pollTimer = setTimeout(poll, delay);
}
async function poll() {
  const q = S.pos ? ('?lat=' + S.pos.lat + '&lng=' + S.pos.lng) : '';
  try {
    const first = !S.user;
    const st = await api('/api/state' + q, first ? { timeout: 45000 } : {});
    setNet(true);
    applyState(st);
  } catch (e) {
    if (e.status === 401) { logoutLocal(); toast('ادخل تاني من فضلك', 'err'); return; }
    setNet(false);
    if (S.user) { bootDone(); render(); } else { S.wakeTries = (S.wakeTries || 0) + 1; if (S.wakeTries >= 4) showOffline(); else wakingScreen(S.wakeTries); }
    clearTimeout(S.pollTimer);
    // إعادة محاولة تصاعدية بدل ما نقفل التطبيق
    const wait = Math.min(8000, 1000 + (S.wakeTries || 1) * 1000);
    S.pollTimer = setTimeout(poll, wait);
  }
}
function applyState(st) {
  S.wakeTries = 0; bootDone();
  S.user = st.user; S.drivers = st.drivers || []; S.mine = st.mine || [];
  S.incoming = st.incoming || []; S.stats = st.stats || null; S.admin = st.admin || null;
  const first = S.incoming[0];
  if (first && first.id !== S.lastIncoming) {
    S.lastIncoming = first.id; notifyNewRequest();
    speak('طلب جديد. ' + (first.kind === 'order' ? ('طلب شراء ' + (first.items || '')) : ('رايح ' + (first.dest || ''))) +
      '. الأجرة ' + fmtMoney(first.price || 10));
  }
  if (!first) S.lastIncoming = '';
  S.statusSeen = S.statusSeen || {};
  for (const r of S.mine) {
    const seen = S.statusSeen[r.id];
    if (seen && seen !== r.status && SAY_STATUS[r.status]) {
      speak(SAY_STATUS[r.status] + (r.status === 'completed' ? '. الأجرة ' + fmtMoney(r.amount || 10) : ''));
    }
    S.statusSeen[r.id] = r.status;
  }
  realarmIfNeeded();
  render();
  schedulePoll();
}
let audioCtx = null;
function unlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = audioCtx || new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const b = audioCtx.createBuffer(1, 1, 22050);
    const src = audioCtx.createBufferSource();
    src.buffer = b; src.connect(audioCtx.destination); src.start(0);
  } catch (e) {}
}
function beep(freq, at, dur, vol) {
  if (!audioCtx) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = 'square'; o.frequency.value = freq;
  const t0 = audioCtx.currentTime + at;
  g.gain.setValueAtTime(.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol || .22, t0 + .02);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(t0); o.stop(t0 + dur + .02);
}
function playAlarm() {
  try {
    unlockAudio();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();
    for (let i = 0; i < 3; i++) {
      beep(880, i * 0.42, 0.17, .25);
      beep(1245, i * 0.42 + 0.2, 0.17, .25);
    }
  } catch (e) {}
}
let alarmAt = 0, alarmCount = 0;
function notifyNewRequest() {
  try { if (navigator.vibrate) navigator.vibrate([420, 180, 420, 180, 420]); } catch (e) {}
  playAlarm();
  alarmAt = Date.now(); alarmCount = 1;
}
function realarmIfNeeded() {
  if (!S.incoming.length) { alarmCount = 0; return; }
  if (alarmCount >= 4) return;
  if (Date.now() - alarmAt < 9000) return;
  alarmAt = Date.now(); alarmCount++;
  playAlarm();
  try { if (navigator.vibrate) navigator.vibrate([300, 150, 300]); } catch (e) {}
}

/* ---------- الهيكل ---------- */
function navTabs() {
  const t = [
    { id: 'home', label: 'الرئيسية', icon: ICON.home },
    { id: 'requests', label: S.user && S.user.role === 'driver' ? 'مشاويري' : 'طلباتي', icon: ICON.list }
  ];
  if (S.user && S.user.isAdmin) t.push({ id: 'admin', label: 'الإدارة', icon: ICON.shield });
  t.push({ id: 'account', label: 'حسابي', icon: ICON.user });
  return t;
}
function renderNav(tabs) {
  const nav = $('#nav');
  const incomingBadge = S.incoming.length ? '<span class="badge">' + S.incoming.length + '</span>' : '';
  nav.innerHTML = tabs.map(t =>
    '<button class="navbtn ' + (S.tab === t.id ? 'on' : '') + '" data-tab="' + t.id + '">' +
    (t.id === 'home' ? incomingBadge : '') + t.icon + '<span>' + t.label + '</span></button>'
  ).join('');
}
const CROWN_SVG = "<svg viewBox='0 0 24 24' width='15' height='15' fill='currentColor'><path d='M3 7l4.5 3L12 4l4.5 6L21 7l-1.8 11H4.8L3 7Z'/></svg>";
function founderBar() {
  return '<div class="founder-bar"><span class="crown">' + CROWN_SVG + '</span>' +
    '<b>مصطفى حبيب</b><span class="chip gold">مؤسس وصاحب الفكرة</span></div>';
}
function appFooter() {
  return '<div class="app-footer">لو عندك مشكلة <a href="' + WA_LINK + '" target="_blank" rel="noopener">كلّم الإدارة على واتساب</a>' +
    '<br>مشوار قها · قها، القليوبية</div>';
}
function render() {
  if (!S.user) return showAuth();
  $('#auth').classList.add('hidden');
  $('#app').classList.remove('hidden');
  const tabs = navTabs();
  if (!tabs.some(t => t.id === S.tab)) S.tab = 'home';
  $('#whoami').textContent = S.user.name.split(' ')[0] || '';
  const dot = $('#netDot'); if (dot) dot.classList.toggle('off', !S.net);
  renderNav(tabs);
  document.body.classList.toggle('simple', !!S.simple);
  const body = S.simple && S.tab !== 'admin' ? (S.tab === 'home' ? viewSimple() : viewRequests())
    : S.tab === 'home' ? viewHome() : S.tab === 'requests' ? viewRequests() : S.tab === 'admin' ? viewAdmin() : viewAccount();
  const html = simpleToggle() + founderBar() + body + appFooter();
  if (html !== S.lastSig) { S.lastSig = html; $('#main').innerHTML = html; }
  attachMap();
}

/* ---------- مكوّنات ---------- */
const STATUS_SAY = {
  pending: 'مستني سائق', accepted: 'السائق قبل', on_way: 'السائق في الطريق',
  arrived: 'السائق وصل', completed: 'خلص', cancelled: 'اتلغى', expired: 'قفل'
};
const SAY_STATUS = {
  accepted: 'السائق قبل طلبك وهو جاي عليك',
  on_way: 'السائق في الطريق إليك',
  arrived: 'السائق وصل',
  completed: 'المشوار خلص',
  cancelled: 'الطلب اتلغى',
  expired: 'الطلب قفل'
};
const STEPS = {
  ride: ['بيدور سائق', 'السائق قبل', 'في الطريق لك', 'وصل عندك', 'خلص المشوار'],
  order: ['بيدور سائق', 'السائق قبل', 'بيجيب طلباتك', 'وصل عندك', 'خلص']
};
const STATUS_INDEX = { pending: 0, accepted: 1, on_way: 2, arrived: 3, completed: 4 };
const STATUS_LABEL = {
  pending: ['بيدور سائق', 'grey'], accepted: ['اتقبل', 'free'], on_way: ['في الطريق', 'free'],
  arrived: ['وصل', 'done'], completed: ['خلص', 'free'], cancelled: ['اتلغى', 'cancel'], expired: ['محدش رد', 'cancel']
};
function timeline(status, kind) {
  const labels = STEPS[kind] || STEPS.ride;
  const idx = STATUS_INDEX[status];
  return '<div class="tl">' + labels.map((l, i) => {
    const cls = idx == null ? '' : i < idx ? 'done' : i === idx ? 'now' : '';
    return '<div class="tl-step ' + cls + '"><div class="tl-line"></div>' +
      '<div class="tl-dot">' + (i < idx ? ICON.check : i + 1) + '</div>' +
      '<div class="tl-label">' + l + '</div></div>';
  }).join('') + '</div>';
}
function statusChip(status) {
  const s = STATUS_LABEL[status] || ['—', 'grey'];
  return '<span class="chip ' + s[1] + '">' + s[0] + '</span>';
}
function starsRow(n) {
  if (!n) return '<span class="muted">لسه مفيش تقييم</span>';
  return '<span class="rate">' + ICON.star + n.toFixed(1) + '</span>';
}
const DRV_STATE = {
  free: ['فاضي', 'free'], busy: ['مشغول مع راكب', 'busy'], break: ['في استراحة', 'done'], offline: ['غير متصل', 'grey']
};
function driverRow(d) {
  const st = DRV_STATE[d.status] || DRV_STATE.free;
  return '<div class="drv"><div class="avatar ' + (d.status === 'free' ? '' : 'busy') + '">' + esc(initials(d.name)) + '</div>' +
    '<div class="drv-main"><div class="drv-name">' + esc(d.name) + '</div>' +
    '<div class="drv-sub">' + (d.car ? esc(d.car) + ' · ' : '') + starsRow(d.rating) + '</div></div>' +
    '<div style="text-align:end;display:flex;flex-direction:column;gap:4px;align-items:flex-end">' +
    '<span class="chip ' + st[1] + '">' + st[0] + '</span>' +
    (d.stale ? '<span class="muted" style="color:var(--warn)">الموقع مش متحدّث</span><span class="muted">آخر ظهور ' + lastSeenText(d.lastSeen) + '</span>'
      : !d.live && d.lastSeen ? '<span class="muted">آخر ظهور ' + lastSeenText(d.lastSeen) + '</span>'
        : (d.dist != null ? '<span class="muted">' + fmtDist(d.dist) + '</span>' : '')) + '</div></div>';
}
function requestCard(r, role) {
  const isOrder = r.kind === 'order';
  const open = ['pending', 'accepted', 'on_way', 'arrived'].includes(r.status);
  const who = role === 'driver' ? (r.clientName || 'عميل') : (r.driverName || '');
  const phone = role === 'driver' ? r.clientPhone : r.driverPhone;
  const title = isOrder ? 'طلب شراء' : 'مشوار';
  const secsLeft = Math.max(0, Math.round((TTL - (Date.now() - r.createdAt)) / 1000));
  let html = '<div class="req" data-req="' + r.id + '">' +
    '<div class="req-top"><div class="req-kind"><span class="kicon ' + (isOrder ? 'order' : '') + '">' +
    (isOrder ? ICON.bag : ICON.car) + '</span><span>' + title + '</span></div>' +
    statusChip(r.status) + '</div>';
  if (open) html += timeline(r.status, r.kind);
  html += '<div class="req-body">';
  if (isOrder) {
    html += '<div class="kv">' + ICON.bag + '<b>الطلبات:</b> ' + esc(r.items) + '</div>';
    html += '<div class="kv">' + ICON.pin + '<b>التوصيل:</b> ' + esc(r.address) + '</div>';
    if (r.budget) html += '<div class="kv">' + ICON.receipt + '<b>ميزانية العميل:</b> لحد ' + fmtMoney(r.budget) + '</div>';
  } else {
    html += '<div class="kv">' + ICON.pin + '<b>رايح:</b> ' + esc(r.dest) + spk('رايح ' + r.dest) + '</div>';
  }
  if (r.note) html += '<div class="kv">' + ICON.clock + '<b>ملاحظة:</b> ' + esc(r.note) + '</div>';
  if (isOrder) {
    html += '<div class="kv">' + ICON.car + '<b>التوصيل:</b> ' + fmtMoney(r.delivery || 10) + ' كاش زيادة على المشتريات' +
      spk('التوصيل ' + fmtMoney(r.delivery || 10) + ' جنيه زيادة على المشتريات') + '</div>';
  } else {
    html += '<div class="kv">' + ICON.star + '<b>الأجرة:</b> ' + fmtMoney(r.price || 10) + ' كاش' + spk('الأجرة ' + fmtMoney(r.price || 10) + ' كاش') + '</div>';
  }
  if (role === 'client' && r.code && ['accepted', 'on_way', 'arrived'].includes(r.status)) {
    html += '<div class="codebox"><div class="codelabel">كود المشوار — قوله للسائق</div><div class="codedigits">' + esc(r.code) + '</div>' +
      '<div class="muted" style="font-size:11.5px">السائق لازم يدخله قبل ما يبدأ</div></div>';
  }
  if (r.status === 'pending' && role === 'driver') {
    html += '<div class="notice"><span class="nico">' + ICON.clock + '</span><span>عندك <span class="countdown" data-until="' +
      ((r.offeredAt || r.createdAt) + TTL) + '">' + secsLeft + ' ثانية</span> للرد قبل ما الطلب يروح لسائق تاني.</span></div>';
  }
  if (role === 'client' && r.shareActive) {
    html += '<div class="notice info"><span class="nico">' + ICON.loc + '</span><span>في حد بيتابع مشوارك دلوقتي بلينك المشاركة.</span>' +
      '<button class="btn danger" style="margin-top:8px" data-act="unshare" data-id="' + r.id + '">وقف المشاركة</button></div>';
  }
  if (role === 'client' && r.status === 'pending' && r.waiting) {
    html += '<div class="notice"><span class="nico">' + ICON.clock + '</span><span>مفيش سائق فاضي دلوقتي. طلبك محفوظ وهيتنبه أول سائق يفتح حالته، وتقدر تلغيه في أي وقت.</span></div>';
  }
  if (r.status === 'completed' && r.amount != null) {
    if (isOrder && r.approvedAmount != null) {
      html += '<div class="kv">' + ICON.receipt + '<b>مشتريات:</b> ' + fmtMoney(r.approvedAmount) + '</div>';
      html += '<div class="kv">' + ICON.car + '<b>توصيل:</b> ' + fmtMoney(r.delivery || 10) + '</div>';
      html += '<div class="kv total"><b>الإجمالي:</b> ' + fmtMoney(r.amount) + (r.approvedAuto ? ' · اتحسب من غير موافقة' : '') + '</div>';
    } else {
      html += '<div class="kv">' + ICON.check + '<b>اتحسب:</b> ' + fmtMoney(r.amount) + (r.stars ? ' · ' + '★'.repeat(r.stars) : '') + '</div>';
    }
  }
  if (isOrder && r.invoiceAmount) {
    const approved = r.approvedAmount != null;
    const live = ['accepted', 'on_way', 'arrived'].includes(r.status);
    html += '<div class="invbox">' +
      '<div class="invtop">' + ICON.receipt + '<b>فاتورة الطلب: ' + fmtMoney(r.invoiceAmount) + '</b>' +
      (approved ? '<span class="chip free">موافق عليها</span>' : '<span class="chip busy">مستنية موافقة</span>') + '</div>' +
      (r.invoiceNote ? '<div class="muted" style="font-size:12px">' + esc(r.invoiceNote) + '</div>' : '') +
      '<div class="invbtns">' +
      (r.hasInvoice ? '<button class="btn soft" data-act="view-invoice" data-id="' + r.id + '">' + ICON.camera + ' شوف صورة الفاتورة</button>' : '') +
      (role === 'client' && !approved && live
        ? '<button class="btn primary" data-act="approve-amount" data-id="' + r.id + '">وافق على ' + fmtMoney(r.invoiceAmount) + '</button>' +
          '<button class="btn ghost" data-act="chat" data-id="' + r.id + '">مش موافق؟ كلم السائق</button>'
        : '') +
      '</div>' +
      (role === 'client' && !approved && live
        ? '<div class="muted" style="font-size:11.5px">لو مردتش في ١٥ دقيقة، المبلغ هيتحسب زي الفاتورة.</div>' : '') +
      '</div>';
  }
  if (who && open) {
    html += '<div class="driver-box"><div class="avatar">' + esc(initials(who)) + '</div>' +
      '<div class="drv-main"><div class="drv-name">' + esc(who) + '</div><div class="drv-sub">' +
      (role === 'client' ? (esc(r.driverCar || '') || 'سائق') + (r.driverRating ? ' · ★' + r.driverRating : '') : 'عميل') +
      (phone ? ' · <span dir="ltr">' + esc(phone) + '</span>' : '') + '</div></div>' +
      (r.canCall !== false ? '<button class="callbtn" data-act="call" data-id="' + r.id + '">' + ICON.phone + ' اتصل</button>' : '') + '</div>';
  }
  html += '</div>';
  html += '<div class="req-actions">' + requestActions(r, role) + '</div></div>';
  return html;
}
function requestActions(r, role) {
  const b = [];
  if (['accepted', 'on_way', 'arrived'].includes(r.status)) {
    b.push('<button class="btn soft" data-act="chat" data-id="' + r.id + '">شات</button>');
  }
  if (role === 'driver') {
    if (r.status === 'pending') {
      b.push('<button class="btn soft" data-act="say" data-say="' +
        esc((r.kind === 'order' ? 'طلب شراء. ' + (r.items || '') + '. التوصيل ' + (r.address || '') : 'مشوار رايح ' + (r.dest || '')) +
        '. الأجرة ' + fmtMoney(r.price || 10) + ' كاش') + '">' + SPK_ICON + ' اسمع الطلب</button>');
      b.push('<button class="btn primary" data-act="accept" data-id="' + r.id + '">قبول الطلب</button>');
      b.push('<button class="btn ghost" data-act="decline" data-id="' + r.id + '">رفض</button>');
    } else if (r.status === 'accepted') {
      b.push('<button class="btn primary" data-act="step" data-id="' + r.id + '" data-to="on_way">' + (r.kind === 'order' ? 'بدأت أجيب الطلب' : 'جاي على العميل') + '</button>');
      b.push('<button class="btn soft" data-act="step" data-id="' + r.id + '" data-to="arrived">وصلت</button>');
    } else if (r.status === 'on_way') {
      b.push('<button class="btn primary" data-act="step" data-id="' + r.id + '" data-to="arrived">وصلت للعميل</button>');
    } else if (r.status === 'arrived') {
      if (r.kind === 'order' && r.approvedAmount == null) {
        b.push('<button class="btn soft" disabled style="opacity:.6">مستني موافقة العميل على المبلغ</button>');
      } else {
        b.push('<button class="btn primary" data-act="finish" data-id="' + r.id + '">خلص المشوار</button>');
      }
    } else if (r.status === 'completed' && !r.clientStars) {
      b.push('<button class="btn primary" data-act="rate-client" data-id="' + r.id + '">قيّم العميل</button>');
    }
    if (r.kind === 'order' && ['accepted', 'on_way', 'arrived'].includes(r.status)) {
      b.push('<button class="btn ' + (r.invoiceAmount ? 'soft' : 'primary') + '" data-act="invoice" data-id="' + r.id + '">' +
        ICON.camera + (r.invoiceAmount ? ' عدّل الفاتورة' : ' صوّر فاتورة الطلب') + '</button>');
    }
  } else {
    if (r.status === 'pending' || r.status === 'accepted') {
      b.push('<button class="btn danger" data-act="cancel" data-id="' + r.id + '">إلغاء الطلب</button>');
    }
    if (['accepted', 'on_way', 'arrived'].includes(r.status)) {
      b.push('<button class="btn ghost" data-act="share" data-id="' + r.id + '">شارك المشوار</button>');
    }
    if (r.status === 'completed' && !r.stars) {
      b.push('<button class="btn primary" data-act="rate" data-id="' + r.id + '">قيّم السائق</button>');
    }
    if (['pending', 'accepted', 'on_way', 'arrived', 'completed'].includes(r.status)) {
      b.push('<button class="btn soft" data-act="say" data-say="' +
        esc('طلبك ' + (STATUS_SAY[r.status] || '') + (r.driverName ? '. السائق ' + r.driverName : '') +
        (r.dest ? '. رايح ' + r.dest : '') + '. الأجرة ' + fmtMoney(r.price || 10) + ' كاش') + '">' + SPK_ICON + ' اسمع حالة الطلب</button>');
    }
    if (r.status === 'expired' || r.status === 'cancelled') {
      b.push('<button class="btn soft" data-act="again" data-id="' + r.id + '">اطلب تاني</button>');
    }
  }
  return b.join('');
}
function emptyState(icon, title, text) {
  return '<div class="empty"><div class="eicon">' + icon + '</div><h3>' + title + '</h3><p>' + text + '</p></div>';
}

/* ---------- الوضع المبسّط ---------- */
function simpleToggle() {
  return '<button class="simplebtn' + (S.simple ? ' on' : '') + '" data-act="simple" type="button">' +
    (S.simple ? 'الوضع العادي' : 'وضع مبسّط') + '</button>';
}
function bigBtn(act, kind, icon, label, primary) {
  return '<button class="bigbtn' + (primary ? ' primary' : '') + '" data-act="' + act + '"' +
    (kind ? ' data-kind="' + kind + '"' : '') + '><span class="bi">' + icon + '</span><span>' + label + '</span></button>';
}
function simpleRequestCard(r) {
  const say = 'طلبك ' + (STATUS_SAY[r.status] || '') + (r.driverName ? '. السائق ' + r.driverName : '') +
    (r.dest ? '. رايح ' + r.dest : '') + '. الأجرة ' + fmtMoney(r.price || 10) + ' كاش';
  return '<div class="simplecard"><div class="srow">' + statusChip(r.status) + '</div>' +
    '<div class="sbig">' + (r.dest ? esc(r.dest) : esc(r.items || '')) + '</div>' +
    (r.driverName ? '<div class="ssub">' + esc(r.driverName) + (r.driverCar ? ' · ' + esc(r.driverCar) : '') + '</div>' : '') +
    '<div class="ssub">الأجرة ' + fmtMoney(r.price || 10) + ' كاش</div>' +
    '<button class="bigbtn primary" data-act="say" data-say="' + esc(say) + '"><span class="bi">' + SPK_ICON + '</span><span>اسمع طلبك</span></button>' +
    (['accepted', 'on_way', 'arrived'].includes(r.status)
      ? '<button class="bigbtn" data-act="call" data-id="' + r.id + '"><span class="bi">' + ICON.phone + '</span><span>اتصل بالسائق</span></button>' : '') +
    '</div>';
}
function viewSimple() {
  const role = S.user.role;
  const openReq = S.mine.find(r => ['pending', 'accepted', 'on_way', 'arrived'].includes(r.status));
  let h = '<div class="simple-title">إيه اللي تحبه؟</div>';
  if (openReq) h += simpleRequestCard(openReq);
  if (role === 'client') {
    h += bigBtn('new', 'ride', ICON.car, 'اطلب مشوار', true);
    h += bigBtn('new', 'order', ICON.bag, 'اطلب طلب شراء');
  } else {
    h += bigBtn('toggle', '', ICON.car, S.user.online ? 'متاح للطلبات — اقفلها' : 'شغّلني عشان تيجيني طلبات', true);
    if (S.incoming.length) {
      const r = S.incoming[0];
      h += '<div class="simplecard"><div class="sbig">' + (r.kind === 'order' ? esc(r.items || '') : esc(r.dest || '')) + '</div>' +
        '<div class="ssub">الأجرة ' + fmtMoney(r.price || 10) + ' كاش</div>' +
        '<button class="bigbtn" data-act="say" data-say="' +
        esc((r.kind === 'order' ? 'طلب شراء. ' + (r.items || '') : 'مشوار رايح ' + (r.dest || '')) + '. الأجرة ' + fmtMoney(r.price || 10) + ' كاش') +
        '"><span class="bi">' + SPK_ICON + '</span><span>اسمع الطلب</span></button>' +
        '<button class="bigbtn primary" data-act="accept" data-id="' + r.id + '"><span class="bi">' + ICON.check + '</span><span>أوافق على الطلب</span></button>' +
        '<button class="bigbtn" data-act="decline" data-id="' + r.id + '"><span class="bi">✕</span><span>مش عايزه</span></button></div>';
    }
  }
  h += bigBtn('nearby', '', ICON.pin, 'سواقين حواليا');
  h += bigBtn('go-requests', '', ICON.list, 'مشاويري');
  h += '<a class="bigbtn" href="' + WA_LINK + '" target="_blank" rel="noopener"><span class="bi">' + ICON.phone + '</span><span>اتصل بالإدارة</span></a>';
  return h;
}

/* ---------- الشاشة الرئيسية ---------- */
function mapCard(badge, extraBtn) {
  return '<section class="card mapcard" data-map>' +
    '<div class="mapbadge">' + ICON.loc + '<span>' + badge + '</span></div>' +
    '<button class="mapbtn" data-act="center">' + ICON.loc + ' موقعي</button>' +
    (extraBtn || '') + '</section>';
}
function viewHome() {
  return S.user.role === 'driver' ? viewDriverHome() : viewClientHome();
}
function viewClientHome() {
  const openReq = S.mine.find(r => ['pending', 'accepted', 'on_way', 'arrived'].includes(r.status));
  const free = S.drivers.filter(d => d.status === 'free').length;
  let html = mapCard(free ? free + ' سائق فاضي حواليك' : 'مفيش سائق فاضي دلوقتي');
  if (S.geoState !== 'granted') html += geoCard('client');
  html += installCard() + pushCard();
  if (openReq) {
    html += '<div class="sec-head"><h2>طلبك الحالي</h2><span class="pill-live"><span class="pulse"></span>متابعة لحظية</span></div>';
    html += requestCard(openReq, 'client');
  } else {
    html += '<div class="quick">' +
      '<button class="qbtn ride" data-act="new" data-kind="ride"><span class="qicon">' + ICON.car + '</span>' +
      '<span><span class="qtitle">عايز مشوار</span><br><span class="qsub">سائق قريب يوصلك</span></span></button>' +
      '<button class="qbtn order" data-act="new" data-kind="order"><span class="qicon">' + ICON.bag + '</span>' +
      '<span><span class="qtitle">طلب شراء</span><br><span class="qsub">أقرب سائق يجيبلك اللي محتاجه</span></span></button>' +
      '</div>';
  }
  const toRate = S.mine.find(r => r.status === 'completed' && !r.stars);
  if (toRate && !openReq) {
    html += '<div class="card"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
      '<div><div class="drv-name">قيّم آخر مشوار</div><div class="muted">' + esc(toRate.driverName || 'السائق') + ' · ' + fmtTime(toRate.createdAt) + '</div></div>' +
      '<button class="btn primary" data-act="rate" data-id="' + toRate.id + '">قيّم</button></div></div>';
  }
  html += '<section><div class="sec-head"><h2>السواقين حواليك</h2><span class="count">' + S.drivers.length + '</span></div>' +
    '<div class="card tight">' +
    (S.drivers.length ? S.drivers.map(driverRow).join('')
      : emptyState(ICON.car, 'مفيش سائق متاح دلوقتي', 'لما سائق يفتح حالته هيظهر هنا على طول. جرّب تحدّث بعد شوية.')) +
    '</div></section>';
  return html;
}
function viewDriverHome() {
  const u = S.user;
  if (u.status !== 'active') {
    return '<div class="card">' +
      '<div class="notice"><span class="nico">' + ICON.clock + '</span><span>حسابك مستني موافقة الإدارة. أول ما يتم التفعيل هتقدر تشغّل حالتك وتستقبل طلبات.</span></div>' +
      '<p class="muted" style="margin-top:12px">لو استنيت كتير، كلم إدارة مشوار قها على الرقم اللي سجلت بيه.</p></div>';
  }
  const openReq = S.mine.find(r => ['accepted', 'on_way', 'arrived'].includes(r.status));
  const onBreak = u.online && u.driverStatus === 'break';
  let html = '<div class="avail ' + (u.online ? '' : 'off') + '">' +
    '<div><h3>' + (!u.online ? 'حالتك: مش متاح' : onBreak ? 'حالتك: استراحة' : 'حالتك: متاح للطلبات') + '</h3>' +
    '<p>' + (!u.online ? 'افتح الحالة عشان توصلك الطلبات'
      : onBreak ? 'مش هتجيلك طلبات لحد ما ترجع'
        : 'هتفضل متاح حتى لو قفلت التطبيق — والعملاء بيشوفوا آخر مكان ليك') + '</p></div>' +
    '<button class="switch ' + (u.online && !onBreak ? 'on' : '') + '" data-act="toggle" aria-label="تشغيل الحالة" aria-pressed="' + (u.online && !onBreak ? 'true' : 'false') + '"></button></div>';
  if (u.online && !(S.pos && S.pos.at && Date.now() - S.pos.at < 3 * 60 * 1000)) {
    html += '<div class="notice info" style="margin-bottom:12px"><span class="nico">' + ICON.loc +
      '</span><span>موقعك مش بيتحدّث دلوقتي. العملاء شايفين آخر مكان ليك مع وقته، والطلبات هتوصلك إشعار حتى والتطبيق مقفول.</span></div>';
  }
  if (u.online) html += '<button class="btn ' + (onBreak ? 'primary' : 'soft') + ' big" style="margin-bottom:12px" data-act="break">' +
    (onBreak ? 'رجّعني شغّال' : 'استراحة — وقّف الطلبات شوية') + '</button>';
  if (S.geoState !== 'granted') html += geoCard('driver');
  html += installCard() + pushCard();
  const st = S.stats || { today: 0, total: 0, trips: 0, rating: null };
  html += '<div class="statrow">' +
    '<div class="stat"><div class="v">' + fmtMoney(st.today) + '</div><div class="l">أرباح النهارده</div></div>' +
    '<div class="stat"><div class="v">' + st.trips + '</div><div class="l">مشاويرك</div></div>' +
    '<div class="stat"><div class="v">' + (st.rating ? st.rating.toFixed(1) + ' ★' : '—') + '</div><div class="l">تقييمك</div></div>' +
    '</div>';
  if (S.incoming.length) {
    html += '<div class="alertbar"><span class="pulse"></span> طلب جديد — عندك دقايق قليلة للرد</div>';
    html += '<div class="sec-head"><h2>طلبات جديدة</h2><span class="pill-live"><span class="pulse"></span>' + S.incoming.length + ' طلب</span></div>';
    html += S.incoming.map(r => requestCard(r, 'driver')).join('');
  } else if (openReq) {
    html += '<div class="sec-head"><h2>مشوارك الحالي</h2><span class="pill-live"><span class="pulse"></span>شغّال</span></div>';
    html += requestCard(openReq, 'driver');
  } else {
    html += '<div class="card">' + emptyState(ICON.car, u.online ? 'مستنيين طلب' : 'حالتك مقفولة',
      u.online ? 'خلي التطبيق مفتوح والموقع شغّال، أول طلب قريب هيوصلك بهزّة وصوت.' : 'افتح الحالة فوق عشان تبدأ تستقبل طلبات من عملاء قها.') + '</div>';
  }
  html += mapCard(u.online ? 'موقعك بيتبعت للعملاء' : 'الخريطة');
  html += '<div class="notice info"><span class="nico">' + ICON.warn + '</span><span>سيب التطبيق مفتوح على الشاشة أثناء الشغل، عشان العميل يشوف مكانك والطلبات توصلك في وقتها.</span></div>';
  return html;
}
function viewAdminHome() {
  const a = S.admin || { stats: {}, pending: [], drivers: [], requests: [] };
  const s = a.stats || {};
  let html = '<div class="stats4">' +
    '<div class="stat"><div class="v">' + (s.online || 0) + '</div><div class="l">سواقين شغالين دلوقتي</div></div>' +
    '<div class="stat"><div class="v">' + (s.todayRequests || 0) + '</div><div class="l">طلبات النهارده</div></div>' +
    '<div class="stat"><div class="v">' + (s.todayCompleted || 0) + '</div><div class="l">مكتملة النهارده</div></div>' +
    '<div class="stat"><div class="v">' + fmtMoney(s.todayMoney || 0) + '</div><div class="l">قيمة المشاوير</div></div></div>';
  html += mapCard((s.online || 0) + ' سائق على الخريطة');
  if ((a.pending || []).length) {
    html += '<div class="sec-head"><h2>سواقين مستنيين موافقة</h2><span class="count">' + a.pending.length + '</span></div>';
    html += '<div class="card tight">' + a.pending.map(u =>
      '<div class="minirow"><div><div class="m-name">' + esc(u.name) + '</div><div class="m-sub">' + esc(u.phone) +
      (u.car ? ' · ' + esc(u.car) : '') + '</div></div>' +
      '<div class="rowbtns"><button class="btn primary" data-act="approve" data-id="' + u.id + '">موافقة</button>' +
      '<button class="btn danger" data-act="block" data-id="' + u.id + '">رفض</button></div></div>').join('') + '</div>';
  }
  html += '<div class="sec-head"><h2>آخر الطلبات</h2></div><div class="card tight">' +
    ((a.requests || []).length ? a.requests.slice(0, 8).map(r =>
      '<div class="minirow"><div><div class="m-name">' + (r.kind === 'order' ? 'طلب شراء' : 'مشوار') + ' · ' + esc(r.clientName) + '</div>' +
      '<div class="m-sub">' + esc(r.dest || r.address || '') + ' · ' + fmtTime(r.createdAt) + '</div></div>' +
      statusChip(r.status) + '</div>').join('')
      : '<p class="muted">مفيش طلبات لسه.</p>') + '</div>';
  return html;
}

/* ---------- تبويب الطلبات ---------- */
function viewRequests() {
  if (S.user.role === 'driver') {
    const active = S.mine.filter(r => ['accepted', 'on_way', 'arrived'].includes(r.status));
    const past = S.mine.filter(r => ['completed', 'cancelled', 'expired'].includes(r.status));
    return (active.length
      ? '<div class="sec-head"><h2>شغّال دلوقتي</h2></div>' + active.map(r => requestCard(r, 'driver')).join('')
      : '') +
      '<div class="sec-head"><h2>سجل المشاوير</h2><span class="count">' + past.length + '</span></div>' +
      '<div class="card tight">' + (past.length ? past.map(r =>
        '<div class="hist"><div class="hmain"><div class="htitle">' + (r.kind === 'order' ? 'طلب شراء' : 'مشوار') +
        ' · ' + esc(r.clientName) + '</div><div class="hsub">' + fmtTime(r.createdAt) + ' · ' +
        (r.amount != null ? fmtMoney(r.amount) : 'من غير فاتورة') + '</div></div>' +
        (r.clientStars ? '<span class="rate">' + ICON.star + r.clientStars + '</span>'
          : (r.status === 'completed' ? '<button class="btn soft" style="padding:9px 14px;font-size:13px;flex:0 0 auto;white-space:nowrap" data-act="rate-client" data-id="' + r.id + '">قيّم العميل</button>' : statusChip(r.status))) + '</div>').join('')
        : emptyState(ICON.list, 'لسه مفيش مشاوير', 'أول ما تخلص مشوار هيتسجل هنا مع الفاتورة وتقييم العميل.')) + '</div>';
  }
  const active = S.mine.filter(r => ['pending', 'accepted', 'on_way', 'arrived'].includes(r.status));
  const past = S.mine.filter(r => ['completed', 'cancelled', 'expired'].includes(r.status));
  return (active.length ? '<div class="sec-head"><h2>طلبك الحالي</h2></div>' + active.map(r => requestCard(r, 'client')).join('') : '') +
    '<div class="sec-head"><h2>طلباتك القديمة</h2><span class="count">' + past.length + '</span></div>' +
    '<div class="card tight">' + (past.length ? past.map(r =>
      '<div class="hist"><div class="hmain"><div class="htitle">' + (r.kind === 'order' ? 'طلب شراء' : 'مشوار') +
      ' · ' + esc(r.dest || r.address || '') + '</div><div class="hsub">' + fmtTime(r.createdAt) +
      (r.driverName ? ' · ' + esc(r.driverName) : '') + '</div></div>' +
      (r.stars ? '<span class="rate">' + ICON.star + r.stars + '</span>' : statusChip(r.status)) + '</div>').join('')
      : emptyState(ICON.list, 'لسه مطلبتش حاجة', 'اطلب مشوار أو طلب شراء من الرئيسية، وهتلاقي كل طلباتك هنا.')) + '</div>';
}

/* ---------- تبويب الإدارة ---------- */
function viewAdmin() {
  const a = S.admin || { pending: [], drivers: [], clients: [], requests: [], stats: {} };
  const st = a.stats || {};
  let html = '<div class="stats4">' +
    '<div class="stat"><div class="v">' + (st.online || 0) + '</div><div class="l">سواقين شغالين</div></div>' +
    '<div class="stat"><div class="v">' + (st.todayRequests || 0) + '</div><div class="l">طلبات النهارده</div></div>' +
    '<div class="stat"><div class="v">' + (st.todayCompleted || 0) + '</div><div class="l">مكتملة النهارده</div></div>' +
    '<div class="stat"><div class="v">' + fmtMoney(st.todayMoney || 0) + '</div><div class="l">قيمة المشاوير</div></div></div>';
  html += mapCard((st.online || 0) + ' سائق على الخريطة دلوقتي');
  if ((a.support || []).length) {
    html += '<div class="sec-head"><h2>رسائل للمؤسس</h2><span class="count">' + a.support.length + '</span></div>';
    html += '<div class="card tight">' + a.support.map(m =>
      '<div class="minirow"><div><div class="m-name">' + esc(m.name) +
      ' <span class="chip gold">' + (m.role === 'driver' ? 'سائق' : 'عميل') + '</span></div>' +
      '<div class="m-sub" style="color:var(--ink-2)">' + esc(m.text) + '</div>' +
      '<div class="m-sub">' + esc(m.phone) + ' · ' + fmtTime(m.at) + '</div></div>' +
      '<div class="rowbtns"><button class="btn soft" data-act="support-call" data-id="' + m.id + '">اتصل</button>' +
      '<button class="btn soft" data-act="support-done" data-id="' + m.id + '">تم</button></div></div>').join('') + '</div>';
  }
  html += '<div class="card"><button class="btn ghost big" data-act="ledger">دفتر الحساب الكامل</button></div>';
  if ((a.stuck || []).length) {
    html += '<div class="sec-head"><h2>طلبات واقفة أكتر من ٣ دقايق</h2><span class="count">' + a.stuck.length + '</span></div>';
    html += '<div class="card tight">' + a.stuck.map(r => {
      const tg = r.targetDrivers || [];
      const nudge = tg.filter(t => t.phone && !t.live);
      return '<div class="minirow stuckrow"><div>' +
        '<div class="m-name">' + (r.kind === 'order' ? 'طلب شراء' : 'مشوار') + ' · ' + esc(r.clientName) + '</div>' +
        '<div class="m-sub">' + esc(r.dest || r.items || '') + ' · مستني من ' + r.minutes + ' دقيقة · ' +
        (r.waiting ? 'مفيش سائق متاح' : r.targets + ' سائق اتبعتله') + '</div>' +
        (tg.length ? '<div class="m-sub">' + tg.map(t =>
          esc(t.name) + (t.live ? ' (موقع لايف)' : ' (آخر ظهور ' + lastSeenText(t.lastSeen) + ')')).join(' · ') + '</div>' : '') +
        '</div><div class="rowbtns stuck-btns">' +
        '<button class="btn soft" data-act="call" data-id="' + r.id + '" data-who="client">اتصل بالعميل</button>' +
        nudge.map(t => '<a class="btn primary" href="https://wa.me/2' + String(t.phone).replace(/^0/, '') +
          '?text=' + encodeURIComponent('مشوار قها: فيه طلب مستني من ' + r.minutes + ' دقيقة. افتح التطبيق لو ينفع.') +
          '" target="_blank" rel="noopener" style="text-decoration:none">نبّه ' + esc(t.name.split(' ')[0]) + '</a>').join('') +
        '</div></div>';
    }).join('') + '</div>';
  }
  if ((a.deletions || []).length) {
    html += '<div class="sec-head"><h2>طلبات حذف حساب</h2><span class="count">' + a.deletions.length + '</span></div>';
    html += '<div class="card tight">' + a.deletions.map(d =>
      '<div class="minirow"><div><div class="m-name">' + esc(d.name) + '</div>' +
      '<div class="m-sub">' + (d.role === 'driver' ? 'سائق' : 'عميل') + ' · ' + fmtTime(d.at) + '</div></div>' +
      '<div class="rowbtns"><button class="btn danger" data-act="delete-done" data-id="' + d.userId + '">امسح الحساب</button></div></div>').join('') + '</div>';
  }
  if ((a.resets || []).length) {
    html += '<div class="sec-head"><h2>طلبات استعادة حساب</h2><span class="count">' + a.resets.length + '</span></div>';
    html += '<div class="card tight">' + a.resets.map(r =>
      '<div class="minirow"><div><div class="m-name">' + esc(r.name) + '</div><div class="m-sub">' + esc(r.phone) + ' · ' + fmtTime(r.at) + '</div></div>' +
      '<div class="rowbtns"><button class="btn primary" data-act="reset" data-id="' + r.userId + '">باسورد مؤقت</button></div></div>').join('') + '</div>';
  }
  html += '<div class="sec-head"><h2>موافقة السواقين</h2><span class="count">' + (a.pending || []).length + '</span></div>';
  html += '<div class="card tight">' + ((a.pending || []).length ? a.pending.map(u =>
    '<div class="minirow"><div><div class="m-name">' + esc(u.name) + '</div><div class="m-sub">' + esc(u.phone) +
    (u.car ? ' · ' + esc(u.car) : '') + ' · ' + fmtTime(u.createdAt) + '</div></div>' +
    '<div class="rowbtns"><button class="btn primary" data-act="approve" data-id="' + u.id + '">موافقة</button>' +
    '<button class="btn danger" data-act="block" data-id="' + u.id + '">رفض</button></div></div>').join('')
    : '<p class="muted">مفيش طلبات تسجيل جديدة.</p>') + '</div>';
  html += '<div class="sec-head"><h2>السواقين</h2><span class="count">' + (a.drivers || []).length + '</span></div>';
  html += '<div class="card tight">' + ((a.drivers || []).length ? a.drivers.map(d => {
    const live = d.online && d.status === 'active';
    return '<div class="minirow"><div><div class="m-name">' + esc(d.name) +
      (d.status === 'blocked' ? ' <span class="chip cancel">موقوف</span>' : d.status === 'pending' ? ' <span class="chip grey">مستني</span>' : '') +
      '</div><div class="m-sub">' + esc(d.phone) + ' · ' + (d.car ? esc(d.car) + ' · ' : '') +
      (d.available ? (d.driverStatus === 'busy' ? 'مع راكب' : d.driverStatus === 'break' ? 'في استراحة' : 'متاح') : 'مش متاح') +
      (d.available ? (d.live ? ' · الموقع لايف' : ' · الموقع مش لايف' + (d.locAt ? ' (آخر ظهور ' + lastSeenText(d.locAt) + ')' : '')) : '') +
      ' · ' + d.stats.trips + ' مشوار' +
      (d.stats.rating ? ' · ★' + d.stats.rating : '') + '</div></div>' +
      '<div class="rowbtns">' + (d.status === 'blocked'
        ? '<button class="btn soft" data-act="unblock" data-id="' + d.id + '">رجّعه</button>'
        : '<button class="btn warn" data-act="block" data-id="' + d.id + '">إيقاف</button>') +
      '<button class="btn soft" data-act="to-client" data-id="' + d.id + '">حوّله لعميل</button>' +
      '<button class="btn danger" data-act="delete" data-id="' + d.id + '">حذف</button></div></div>';
  }).join('') : '<p class="muted">مفيش سواقين مسجلين.</p>') + '</div>';
  html += '<div class="sec-head"><h2>العملاء</h2><span class="count">' + (a.clients || []).length + '</span></div>';
  html += '<div class="card tight">' + ((a.clients || []).length ? a.clients.map(c =>
    '<div class="minirow"><div><div class="m-name">' + esc(c.name) + '</div><div class="m-sub">' + esc(c.phone) +
    (c.stats && c.stats.rating ? ' · ★' + c.stats.rating + ' من السواقين' : '') +
    (c.status === 'blocked' ? ' · موقوف' : '') + '</div></div>' +
    '<div class="rowbtns">' + (c.status === 'blocked'
      ? '<button class="btn soft" data-act="unblock" data-id="' + c.id + '">رجّعه</button>'
      : '<button class="btn warn" data-act="block" data-id="' + c.id + '">إيقاف</button>') +
    '<button class="btn primary" data-act="to-driver" data-id="' + c.id + '">حوّله لسائق</button>' + '</div></div>').join('')
    : '<p class="muted">مفيش عملاء لسه.</p>') + '</div>';
  html += '<div class="sec-head"><h2>سجل الطلبات</h2></div><div class="card tight">' +
    ((a.requests || []).length ? a.requests.map(r =>
      '<div class="minirow"><div><div class="m-name">' + (r.kind === 'order' ? 'طلب شراء' : 'مشوار') + ' · ' + esc(r.clientName) + '</div>' +
      '<div class="m-sub">' + esc(r.dest || r.address || '') + (r.driverName ? ' · ' + esc(r.driverName) : '') +
      ' · ' + fmtTime(r.createdAt) + (r.amount != null ? ' · ' + fmtMoney(r.amount).replace(/ /g, '\u00a0') : '') + '</div>' +
      ((r.stars || r.clientStars) ? '<div class="m-sub">' +
        (r.stars ? 'تقييم العميل للسائق ★' + r.stars : '') +
        (r.stars && r.clientStars ? ' · ' : '') +
        (r.clientStars ? 'تقييم السائق للعميل ★' + r.clientStars : '') + '</div>' : '') + '</div>' +
      '<div style="display:flex;gap:6px;align-items:center;flex:0 0 auto;white-space:nowrap">' + statusChip(r.status) + '</div></div>').join('')
      : '<p class="muted">مفيش طلبات.</p>') + '</div>';
  html += '<div class="card"><a class="btn ghost big" href="/api/admin/backup" style="text-decoration:none">تحميل نسخة احتياطية</a></div>';
  return html;
}

/* ---------- تبويب الحساب ---------- */
function viewAccount() {
  const u = S.user;
  return '<div class="card">' +
    '<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">' +
    '<div class="avatar" style="width:54px;height:54px;border-radius:18px;font-size:20px">' + esc(initials(u.name)) + '</div>' +
    '<div><div class="drv-name" style="font-size:16px">' + esc(u.name) + '</div>' +
    '<div class="muted">' + (u.role === 'driver' ? 'سائق' : 'عميل') + (u.isAdmin ? ' · إدارة' : '') + '</div></div></div>' +
    '<div class="kv" style="margin-bottom:6px">' + ICON.phone + '<b>الرقم:</b> <span dir="ltr">' + esc(u.phone) + '</span></div>' +
    (u.role === 'driver' ? '<div class="kv" style="margin-bottom:6px">' + ICON.car + '<b>العربية:</b> ' + (esc(u.car) || 'مش مكتوبة') + '</div>' : '') +
    '<div class="kv">' + ICON.check + '<b>الحالة:</b> ' + (u.status === 'active' ? 'مفعّل' : u.status === 'pending' ? 'مستني موافقة' : 'موقوف') + '</div>' +
    '</div>' +
    (u.role === 'client' ? '<div class="card"><div class="drv-name" style="font-size:14px">رقمك محمي</div>' +
      '<div class="muted" style="font-size:12px;line-height:1.7">محدش بيشوف رقمك، لا السائق ولا أي حد تاني. السائق بيكلمك من زرار «اتصل» جوّه البرنامج.</div></div>' : '') +
    (u.role === 'driver' ? '<div class="card"><div class="field"><span>العربية / الوسيلة</span>' +
      '<input id="carInput" type="text" maxlength="40" value="' + esc(u.car) + '" placeholder="توك توك / موتوسيكل / عربية"></div>' +
      '<button class="btn primary big" data-act="save-car">حفظ</button></div>' : '') +
    '<div class="card"><div class="drv-name" style="font-size:14px;margin-bottom:6px">الأجهزة اللي داخلة</div>' +
    '<p class="muted" style="font-size:11.5px;margin:0 0 8px">الجلسة بتفضل مفتوحة شهور. لو شاكك في جهاز، اقفله من هنا من غير ما تغيّر الباسورد.</p>' +
    (S.sessions == null ? '<p class="muted">بيحمّل…</p>' : (S.sessions.length ? S.sessions.map(x =>
      '<div class="minirow"><div><div class="m-name">' + esc(x.device) +
      (x.current ? ' <span class="chip gold">الجهاز ده</span>' : '') + '</div>' +
      '<div class="m-sub">آخر استخدام ' + lastSeenText(x.seen) + '</div></div>' +
      (x.current ? '' : '<button class="btn soft" data-act="revoke-device" data-id="' + esc(x.sid) + '">اقفله</button>') +
      '</div>').join('') : '<p class="muted">مفيش أجهزة داخلة.</p>')) + '</div>' +
    '<div class="card founder-card">' +
    '<div class="founder"><div class="avatar">م</div>' +
    '<div><div class="f-name">مصطفى حبيب</div><div class="f-role">مؤسس وصاحب الفكرة</div></div></div>' +
    '<button class="btn primary big" data-act="founder">كلّم المؤسس</button>' +
    '<a class="btn soft big" href="' + WA_LINK + '" target="_blank" rel="noopener" style="text-decoration:none">الدعم على واتساب</a></div>' +
    '<div class="card">' +
    '<button class="btn ghost big" data-act="ledger">دفتر الحساب</button>' +
    '<button class="btn ghost big" data-act="password" style="margin-top:8px">تغيير الباسورد</button>' +
    '<button class="btn ghost big" data-act="about" style="margin-top:8px">عن البرنامج</button>' +
    '</div>' +
    '<div class="card">' +
    '<a class="btn ghost big" href="/privacy" target="_blank" rel="noopener" style="text-decoration:none;display:block;text-align:center">سياسة الخصوصية</a>' +
    '<button class="btn ghost big" data-act="delete-account" style="margin-top:8px;color:var(--danger)">حذف حسابي</button>' +
    '</div>' +
    '<div class="card"><button class="btn danger big" data-act="logout">خروج من الحساب</button></div>' +
    '<p class="fineprint">مشوار قها · قها، القليوبية · <b>مصطفى حبيب</b> — صاحب الفكرة والمؤسس</p>';
}

const WA_LINK = 'https://wa.me/201024585571?text=%D8%B9%D9%86%D8%AF%D9%8A%20%D8%A7%D8%B3%D8%AA%D9%81%D8%B3%D8%A7%D8%B1%20%D8%B9%D9%86%20%D9%85%D8%B4%D9%88%D8%A7%D8%B1%20%D9%82%D9%87%D8%A7';

/* ---------- الإشعارات والتثبيت ---------- */
let installEvt = null;
const PUSH_OFF = () => store.get('mq_push_off') === '1';
function isIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent); }
function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
function urlB64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}
async function enablePush() {
  try {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      toast('المتصفح مش بيدعم الإشعارات', 'err'); return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('الإشعارات مقفولة، تقدر تفتحها من إعدادات المتصفح', 'err'); return; }
    const reg = await navigator.serviceWorker.ready;
    const out = await api('/api/push/key');
    if (!out.key) { toast('الإشعارات مش جاهزة على السيرفر', 'err'); return; }
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(out.key) });
    await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON ? sub.toJSON() : sub } });
    toast('الإشعارات اتفعّلت');
    S.lastSig = ''; render();
  } catch (e) { toast('مش قادرين نفعّل الإشعارات دلوقتي', 'err'); }
}
async function ensurePushSilently() {
  try {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    if (Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const out = await api('/api/push/key');
      if (!out.key) return;
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(out.key) });
    }
    await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON ? sub.toJSON() : sub } });
  } catch (e) {}
}
function pushCard() {
  if (installEvt && !isStandalone()) return ''; // نعرض دعوة واحدة بس عشان الصفحة متتزحمش
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return '';
  if (Notification.permission === 'granted' || PUSH_OFF()) return '';
  const useful = S.user.role === 'driver' ? !!S.user.online : S.mine.length > 0;
  if (!useful) return '';
  if (isIOS() && !isStandalone()) {
    return '<div class="card"><div class="notice info"><span class="nico">' + ICON.warn + '</span><span>' +
      '<b>عايز إشعارات؟</b><br>على الآيفون: اضغط زر المشاركة في سفاري ← «إضافة إلى الشاشة الرئيسية»، وبعدها افتح التطبيق من الأيقونة وفعّل الإشعارات.</span></div>' +
      '<button class="btn ghost big" data-act="push-off" style="margin-top:10px">مش دلوقتي</button></div>';
  }
  return '<div class="card"><div style="display:flex;gap:10px;align-items:flex-start"><span style="color:var(--brand);margin-top:2px">' + ICON.clock + '</span>' +
    '<div><div class="drv-name" style="font-size:14px">فعّل الإشعارات</div>' +
    '<div class="muted" style="font-size:12.5px">' + (S.user.role === 'driver' ? 'يوصلك تنبيه على كل طلب جديد ورسالة شات.' : 'نبلغك لما السائق يقبل، ولما يوصل، ولما يبعتلك رسالة.') + '</div></div></div>' +
    '<button class="btn primary big" data-act="enable-push">فعّل الإشعارات</button>' +
    '<button class="btn ghost big" data-act="push-off" style="margin-top:8px">مش دلوقتي</button></div>';
}
function installCard() {
  if (!installEvt || isStandalone()) return '';
  return '<div class="card"><div class="drv-name" style="font-size:14px">ثبّت مشوار قها على شاشتك</div>' +
    '<div class="muted" style="font-size:12.5px;margin:2px 0 10px">يفتح أسرع من غير شريط المتصفح، ويشتغل مع الإشعارات.</div>' +
    '<button class="btn soft big" data-act="install-app">ثبّت التطبيق</button></div>';
}

/* ---------- الشات ---------- */
const CH = { reqId: null, lastId: 0, timer: null, rec: null, chunks: [], t0: 0, canSend: false };

function stopChat() {
  if (CH.timer) { clearInterval(CH.timer); CH.timer = null; }
  if (CH.rec && CH.rec.state === 'recording') { try { CH.rec.stop(); } catch (e) {} }
  CH.reqId = null;
}
function chatBubble(m, role) {
  const mine = m.from === role;
  const time = new Date(m.at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  let body = '';
  if (m.audio) body += '<audio controls preload="none" src="' + m.audio + '"></audio>';
  if (m.text) body += '<div class="cbtxt">' + esc(m.text) + '</div>';
  const tick = mine ? '<span class="tick">' + (m.readAt ? '✓✓' : '✓') + '</span>' : '';
  return '<div class="cb ' + (mine ? 'mine' : 'peer') + '">' + body +
    '<div class="cbmeta">' + tick + '<span>' + time + '</span></div></div>';
}
async function chatLoad(first) {
  if (!CH.reqId) return;
  try {
    const out = await api('/api/requests/' + CH.reqId + '/chat?since=' + CH.lastId);
    CH.canSend = !!out.canSend;
    const body = $('#chatBody');
    if (!body) return;
    if (first) body.innerHTML = '';
    if (out.messages.length) {
      out.messages.forEach(m => { body.insertAdjacentHTML('beforeend', chatBubble(m, out.role)); CH.lastId = Math.max(CH.lastId, m.id); });
      body.scrollTop = body.scrollHeight;
      const fromPeer = out.messages.some(m => m.from !== out.role);
      if (fromPeer && !document.hidden) api('/api/requests/' + CH.reqId + '/chat/read', { method: 'POST' }).catch(() => {});
    }
    if (first && !out.messages.length) {
      body.innerHTML = '<div class="chat-empty">' + ICON.bag + '<p>ابدأ الكلام مع ' + esc(out.peerName || 'الطرف التاني') + '</p></div>';
    }
    const inp = $('#chatText'), mic = $('#micBtn'), send = $('#chatSend');
    if (inp && !CH.canSend) {
      inp.disabled = true; mic.disabled = true; send.disabled = true;
      inp.placeholder = out.readOnly ? 'الطلب خلص، الشات اتقفل' : 'الشات مقفول';
    }
  } catch (e) {
    if (e.status === 409 || e.status === 404) toast(e.message, 'err');
  }
}
function openChat(reqId) {
  stopChat();
  CH.reqId = reqId; CH.lastId = 0;
  openSheet('<div class="sheet-head"><h3>الشات</h3><button class="closebtn" data-close>✕</button></div>' +
    '<div id="chatBody" class="chat-body"><div class="chat-empty"><p>بيحمّل…</p></div></div>' +
    '<div class="chat-input">' +
    '<button class="micbtn" id="micBtn" aria-label="رسالة صوتية"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>' +
    '<input id="chatText" placeholder="اكتب رسالة…" maxlength="600">' +
    '<button class="btn primary" id="chatSend" style="padding:11px 16px">إرسال</button></div>');
  chatLoad(true);
  CH.timer = setInterval(() => chatLoad(false), 2000);
  $('#chatSend').addEventListener('click', sendChatText);
  $('#chatText').addEventListener('keydown', e => { if (e.key === 'Enter') sendChatText(); });
  $('#micBtn').addEventListener('click', toggleRecord);
}
async function sendChatText() {
  const inp = $('#chatText');
  const text = (inp.value || '').trim();
  if (!text) return;
  inp.value = '';
  try {
    const out = await api('/api/requests/' + CH.reqId + '/chat', { method: 'POST', body: { text } });
    $('#chatBody').insertAdjacentHTML('beforeend', chatBubble(out.message, S.user.role));
    $('#chatBody').scrollTop = $('#chatBody').scrollHeight;
    CH.lastId = Math.max(CH.lastId, out.message.id);
  } catch (e) { toast(e.message, 'err'); inp.value = text; }
}
async function toggleRecord() {
  const btn = $('#micBtn');
  if (CH.rec && CH.rec.state === 'recording') { CH.rec.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    CH.chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) CH.chunks.push(e.data); };
    rec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      btn.classList.remove('rec');
      const blob = new Blob(CH.chunks, { type: rec.mimeType || 'audio/webm' });
      if (blob.size < 800) { toast('التسجيل قصير جدًا', 'err'); return; }
      const reader = new FileReader();
      reader.onloadend = async () => {
        try {
          const out = await api('/api/requests/' + CH.reqId + '/chat', { method: 'POST', body: { audio: String(reader.result) } });
          $('#chatBody').insertAdjacentHTML('beforeend', chatBubble(out.message, S.user.role));
          $('#chatBody').scrollTop = $('#chatBody').scrollHeight;
          CH.lastId = Math.max(CH.lastId, out.message.id);
        } catch (e) { toast(e.message, 'err'); }
      };
      reader.readAsDataURL(blob);
    };
    rec.start();
    CH.rec = rec; CH.t0 = Date.now();
    btn.classList.add('rec');
    toast('بنسجل… دوس تاني عشان تبعت');
    setTimeout(() => { if (CH.rec && CH.rec.state === 'recording') { CH.rec.stop(); } }, 60000);
  } catch (e) { toast('مش قادرين نفتح المايك', 'err'); }
}

/* ---------- الشيتات ---------- */
function aboutSheet() {
  openSheet(
    '<div class="sheet-head"><h3>عن البرنامج</h3><button class="closebtn" data-close>✕</button></div>' +
    '<div class="about-hero"><div class="brand-mark"><svg viewBox="0 0 48 48" width="52" height="52"><rect width="48" height="48" rx="14" fill="#0B6B4F"/><path d="M13 30.5c0-1.4 1.1-2.5 2.5-2.5h17c1.4 0 2.5 1.1 2.5 2.5v2c0 .8-.7 1.5-1.5 1.5h-1.2a2.8 2.8 0 0 1-5.6 0h-6.4a2.8 2.8 0 0 1-5.6 0H14.5c-.8 0-1.5-.7-1.5-1.5v-2Z" fill="#fff"/><path d="M15.5 25.6l1.9-5.2A3 3 0 0 1 20.2 18h7.6a3 3 0 0 1 2.8 2.4l1.9 5.2" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg></div>' +
    '<h2>مشوار قها</h2><p>توصيل وطلبات من سواقين قها</p></div>' +
    '<div class="founder" style="margin:10px 0 14px"><div class="avatar">م</div>' +
    '<div><div class="f-name">مصطفى حبيب</div><div class="f-role">صاحب الفكرة والمؤسس</div></div></div>' +
    '<p class="muted" style="font-size:13px;line-height:1.8">مشوار قها بيوصّل عميل قها بأقرب سائق فاضي على الخريطة: مشوار ب١٠ جنيه ثابتة، أو طلب شراء السائق يوصّله لك. الأرقام بتظهر للطرفين بعد قبول الطلب بس.</p>' +
    '<a class="btn primary big" href="' + WA_LINK + '" target="_blank" rel="noopener" style="margin-top:14px;text-decoration:none">كلم الدعم على واتساب</a>'
  );
}

function newRequestSheet(kind) {
  const isOrder = kind === 'order';
  openSheet(
    '<div class="sheet-head"><h3>' + (isOrder ? 'طلب شراء' : 'مشوار جديد') + '</h3><button class="closebtn" data-close>✕</button></div>' +
    '<form id="reqForm" data-kind="' + kind + '">' +
    (isOrder
      ? '<label class="field"><span>الطلبات اللي محتاجها</span><textarea name="items" placeholder="مثال: عيش وفينو و٢ بيبسي" maxlength="300"></textarea></label>' +
        '<label class="field"><span>عنوان التوصيل</span><input name="address" placeholder="اسم الشارع / علامة مميزة" maxlength="160"></label>' +
        '<label class="field"><span>ميزانية تقريبية — اختياري</span><input name="budget" type="tel" inputmode="numeric" dir="ltr" placeholder="مثال: 100" maxlength="5"></label>' +
        '<div class="notice info"><span class="nico">' + ICON.receipt + '</span><span>السائق بيشتري ويصوّر لك الفاتورة، وإنت توافق على المبلغ قبل ما تسلّم. التوصيل <b>١٠ جنيه</b> زيادة على المشتريات.</span></div>'
      : '<label class="field"><span>رايح فين؟</span><input name="dest" placeholder="مثال: محطة قها / شارع المستشفى" maxlength="120"></label>' +
        '<div class="notice info"><span class="nico">' + ICON.star + '</span><span>الأجرة ثابتة <b>١٠ جنيه</b> لكل مشوار، تدفعها كاش للسائق.</span></div>') +
    '<label class="field" style="margin-top:10px"><span>ملاحظة للسائق — اختياري</span><input name="note" placeholder="أي تفاصيل تفيده" maxlength="200"></label>' +
    '<button class="btn primary big" type="submit">اطلب دلوقتي</button>' +
    '<p class="fineprint">الطلب بيوصل لأقرب السواقين الفاضيين. رقمك بيظهر للسائق بعد ما يقبل بس.</p>' +
    '</form>'
  );
}
function codeSheet(r) {
  openSheet('<div class="sheet-head"><h3>كود المشوار</h3><button class="closebtn" data-close>✕</button></div>' +
    '<form id="codeForm" data-id="' + r.id + '">' +
    '<p class="muted" style="font-size:13px;margin-bottom:10px">اسأل العميل عن كود المشوار (٤ أرقام) واكتبه هنا قبل ما تبدأ.</p>' +
    '<label class="field"><span>الكود</span><input name="code" type="tel" inputmode="numeric" maxlength="4" dir="ltr" placeholder="••••" style="text-align:center;font-size:24px;letter-spacing:8px"></label>' +
    '<button class="btn primary big" type="submit">ابدأ المشوار</button></form>');
}
function finishSheet(r) {
  openSheet(
    '<div class="sheet-head"><h3>خلص المشوار</h3><button class="closebtn" data-close>✕</button></div>' +
    '<form id="finishForm" data-id="' + r.id + '">' +
    '<div class="notice info"><span class="nico">' + ICON.star + '</span><span>الأجرة الثابتة <b>' + fmtMoney(10) + '</b> — تتحصّل كاش من العميل.</span></div>' +
    '<button class="btn primary big" style="margin-top:12px" type="submit">تأكيد إن المشوار خلص</button>' +
    '<p class="fineprint">العميل هيشوف الأجرة ويقيّمك.</p></form>'
  );
}
function rateSheet(r) {
  openSheet(
    '<div class="sheet-head"><h3>قيّم ' + esc(r.driverName || 'السائق') + '</h3><button class="closebtn" data-close>✕</button></div>' +
    '<form id="rateForm" data-id="' + r.id + '">' +
    '<div class="starpick" id="starPick">' +
    [1, 2, 3, 4, 5].map(n => '<button type="button" data-star="' + n + '">★</button>').join('') + '</div>' +
    '<label class="field"><span>تعليق — اختياري</span><input name="comment" maxlength="200" placeholder="مثال: وصل بسرعة وأخلاقه حلوة"></label>' +
    '<button class="btn primary big" type="submit">إرسال التقييم</button></form>'
  );
  let picked = 0;
  $('#starPick').addEventListener('click', e => {
    const b = e.target.closest('[data-star]'); if (!b) return;
    picked = Number(b.dataset.star);
    document.querySelectorAll('#starPick button').forEach(x => x.classList.toggle('on', Number(x.dataset.star) <= picked));
  });
  $('#rateForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!picked) return toast('اختار عدد النجوم', 'err');
    const comment = e.target.comment.value.trim();
    try {
      await api('/api/requests/' + r.id + '/rate', { method: 'POST', body: { stars: picked, comment } });
      closeSheet(); toast('شكراً على تقييمك'); poll();
    } catch (err) { toast(err.message, 'err'); }
  });
}

function rateClientSheet(r) {
  openSheet(
    '<div class="sheet-head"><h3>قيّم ' + esc(r.clientName || 'العميل') + '</h3><button class="closebtn" data-close>✕</button></div>' +
    '<form id="rateClientForm" data-id="' + r.id + '">' +
    '<p class="muted" style="font-size:13px;margin-bottom:10px">تقييمك بيبان للإدارة بس، ومش بيظهر للعميل.</p>' +
    '<div class="starpick" id="starPickC">' +
    [1, 2, 3, 4, 5].map(n => '<button type="button" data-star="' + n + '">★</button>').join('') + '</div>' +
    '<label class="field"><span>ملاحظة — اختياري</span><input name="comment" maxlength="200" placeholder="مثال: كان مستني في المكان ودفع بسرعة"></label>' +
    '<button class="btn primary big" type="submit">إرسال التقييم</button></form>'
  );
  let picked = 0;
  $('#starPickC').addEventListener('click', e => {
    const b = e.target.closest('[data-star]'); if (!b) return;
    picked = Number(b.dataset.star);
    document.querySelectorAll('#starPickC button').forEach(x => x.classList.toggle('on', Number(x.dataset.star) <= picked));
  });
  $('#rateClientForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!picked) return toast('اختار عدد النجوم', 'err');
    const comment = e.target.comment.value.trim();
    try {
      await api('/api/requests/' + r.id + '/rate-client', { method: 'POST', body: { stars: picked, comment } });
      closeSheet(); toast('تم تقييم العميل'); poll();
    } catch (err) { toast(err.message, 'err'); }
  });
}

/* ---------- فاتورة طلب الشراء ---------- */
function shrinkImage(file, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('الصورة مش مقروءة، جرب تصورها تاني'));
      img.src = fr.result;
    };
    fr.onerror = () => reject(new Error('الصورة مش مقروءة، جرب تصورها تاني'));
    fr.readAsDataURL(file);
  });
}
function invoiceSheet(r) {
  openSheet(
    '<div class="sheet-head"><h3>فاتورة طلب الشراء</h3><button class="closebtn" data-close>✕</button></div>' +
    (r.budget ? '<div class="notice info" style="margin-bottom:12px"><span class="nico">' + ICON.receipt + '</span><span>العميل قال ميزانيته لحد <b>' + fmtMoney(r.budget) + '</b>. لو زادت عن كده، اكتب السبب في الملاحظة.</span></div>' : '') +
    '<form id="invoiceForm" data-id="' + r.id + '">' +
    '<label class="field"><span>مبلغ الفاتورة (جنيه)</span><input name="amount" type="tel" inputmode="numeric" dir="ltr" placeholder="مثال: 85" maxlength="5" required></label>' +
    '<label class="field"><span>صورة الفاتورة</span><input name="photo" type="file" accept="image/*" capture="environment"></label>' +
    '<div id="invPrev" class="invprev hidden"></div>' +
    '<label class="field"><span>ملاحظة للعميل — اختياري</span><input name="note" maxlength="120" placeholder="مثال: البقال ماكانش عنده حاجة فجبت بدالها"></label>' +
    '<button class="btn primary big" type="submit">' + ICON.camera + ' ابعت الفاتورة للعميل</button>' +
    '<p class="fineprint">العميل بيشوف الفاتورة ويوافق على المبلغ قبل ما تسلّم. التوصيل ١٠ جنيه تتحصّل زيادة.</p></form>'
  );
  const form = $('#invoiceForm');
  const fileInput = form.querySelector('input[name=photo]');
  const prev = $('#invPrev');
  let dataUrl = '';
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files && fileInput.files[0];
    if (!f) return;
    prev.classList.remove('hidden');
    prev.innerHTML = '<span class="muted">بيصغّر الصورة…</span>';
    try {
      dataUrl = await shrinkImage(f, 900, 0.55);
      if (dataUrl.length > 600000) dataUrl = await shrinkImage(f, 700, 0.45);
      if (dataUrl.length > 600000) dataUrl = await shrinkImage(f, 520, 0.4);
      prev.innerHTML = '<img src="' + dataUrl + '" alt="فاتورة"><div class="muted" style="font-size:11px">' + Math.round(dataUrl.length / 1024) + ' كيلو بايت</div>';
    } catch (e) { prev.innerHTML = ''; prev.classList.add('hidden'); toast(e.message, 'err'); }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const amount = Number(String(form.amount.value || '').replace(/[^\d]/g, ''));
    if (!amount || amount <= 0) return toast('اكتب مبلغ الفاتورة', 'err');
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'بيبعت…';
    try {
      await api('/api/requests/' + r.id + '/invoice', { method: 'POST', body: { amount, photo: dataUrl, note: form.note.value.trim() } });
      S.invCache.delete(r.id);
      closeSheet(); toast('الفاتورة اتبعتت للعميل، مستني موافقته'); speak('الفاتورة اتبعتت للعميل، مستني موافقته على المبلغ'); poll();
    } catch (err) {
      toast(err.message, 'err');
      btn.disabled = false; btn.innerHTML = ICON.camera + ' ابعت الفاتورة للعميل';
    }
  });
}
async function invoiceViewSheet(r) {
  openSheet('<div class="sheet-head"><h3>فاتورة الطلب</h3><button class="closebtn" data-close>✕</button></div><p class="muted">بيحمّل…</p>');
  let d = S.invCache.get(r.id);
  if (!d) {
    try { d = await api('/api/requests/' + r.id + '/invoice'); S.invCache.set(r.id, d); }
    catch (e) { return toast(e.message, 'err'); }
  }
  const mine = S.user && S.user.role === 'client';
  const live = ['accepted', 'on_way', 'arrived'].includes(r.status);
  openSheet(
    '<div class="sheet-head"><h3>فاتورة الطلب</h3><button class="closebtn" data-close>✕</button></div>' +
    '<div class="invbig">' + (d.photo ? '<img src="' + d.photo + '" alt="فاتورة الطلب">' : '<div class="notice">السائق ماصوّرش صورة، المبلغ اللي كتبه بس.</div>') + '</div>' +
    '<div class="frow"><span>مبلغ الفاتورة</span><b>' + fmtMoney(d.amount) + '</b></div>' +
    '<div class="frow"><span>التوصيل</span><b>' + fmtMoney((r.delivery || 10)) + '</b></div>' +
    '<div class="frow"><span>الإجمالي</span><b>' + fmtMoney(d.amount + (r.delivery || 10)) + '</b></div>' +
    (d.note ? '<div class="muted" style="margin-top:8px;font-size:12.5px">ملاحظة السائق: ' + esc(d.note) + '</div>' : '') +
    (mine && r.approvedAmount == null && live
      ? '<button class="btn primary big" style="margin-top:12px" data-act="approve-amount" data-id="' + r.id + '">وافق على ' + fmtMoney(d.amount) + '</button>'
      : r.approvedAmount != null ? '<div class="notice info" style="margin-top:12px"><span class="nico">' + ICON.check + '</span><span>وافقت على المبلغ.</span></div>' : '') +
    '<p class="fineprint">' + fmtTime(d.at) + ' · التوصيل ١٠ جنيه ثابتة على كل طلب.</p>'
  );
}

/* ---------- دفتر الحساب ---------- */
async function ledgerSheet() {
  openSheet('<div class="sheet-head"><h3>دفتر الحساب</h3><button class="closebtn" data-close>✕</button></div><p class="muted">بيحمّل…</p>');
  let d;
  try { d = await api('/api/ledger'); } catch (e) { return toast(e.message, 'err'); }
  S.ledger = d;
  const isDriver = d.role === 'driver';
  const tile = (l, v, sub) => '<div class="stat"><div class="v">' + v + '</div><div class="l">' + l + '</div>' +
    (sub ? '<div class="muted" style="font-size:10.5px;margin-top:2px">' + sub + '</div>' : '') + '</div>';
  const itemRow = it => '<div class="hist"><div class="hmain"><div class="htitle">' +
    (it.kind === 'order' ? 'طلب شراء' : 'مشوار') + ' · ' + esc(it.label) + '</div>' +
    '<div class="hsub">' + fmtTime(it.at) + (it.other ? ' · ' + esc(it.other) : '') +
    (it.kind === 'order' ? ' · مشتريات ' + fmtMoney(it.purchase) + ' + توصيل ' + fmtMoney(it.fee) : '') + '</div></div>' +
    '<b style="flex:0 0 auto;font-size:13.5px">' + fmtMoney(it.total) + '</b></div>';
  let html = '<div class="sheet-head"><h3>دفتر الحساب</h3><button class="closebtn" data-close>✕</button></div>';
  if (d.isAdmin) {
    html += '<div class="stats3">' + tile('النهارده', fmtMoney(d.today.money), fmtNum(d.today.count) + ' طلب') +
      tile('الأسبوع', fmtMoney(d.week.money), fmtNum(d.week.count) + ' طلب') +
      tile('الشهر', fmtMoney(d.month.money), fmtNum(d.month.count) + ' طلب') + '</div>' +
      '<div class="stats3" style="margin-top:8px">' + tile('إجمالي المشتريات', fmtMoney(d.month.purchase), 'الشهر') +
      tile('إجمالي التوصيل', fmtMoney(d.month.fee), 'الشهر') + tile('كل الوقت', fmtMoney(d.all.money), fmtNum(d.all.count) + ' طلب') + '</div>';
    html += '<div class="sec-head"><h2>آخر ٧ أيام</h2></div><div class="card tight">' +
      (d.days || []).map(x => '<div class="minirow"><div class="m-name">' +
        new Date(x.at).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'short' }) +
        '</div><div class="m-sub">' + fmtNum(x.count) + ' طلب · ' + fmtMoney(x.money) + '</div></div>').join('') + '</div>';
    html += '<div class="sec-head"><h2>حساب السواقين</h2></div><div class="card tight">' +
      (d.drivers || []).map(x => '<div class="minirow"><div><div class="m-name">' + esc(x.name) + '</div>' +
        '<div class="m-sub">' + fmtNum(x.trips) + ' مشوار · النهارده ' + fmtMoney(x.today) + ' · الشهر ' + fmtMoney(x.month) + '</div></div>' +
        '<b style="flex:0 0 auto;font-size:13px">' + fmtMoney(x.total) + '</b></div>').join('') + '</div>';
    html += '<div class="sec-head"><h2>حساب العملاء</h2></div><div class="card tight">' +
      (d.clients || []).map(x => '<div class="minirow"><div class="m-name">' + esc(x.name) + '</div>' +
        '<div class="m-sub">' + fmtNum(x.orders) + ' طلب · ' + fmtMoney(x.spent) + '</div></div>').join('') + '</div>';
    html += '<div class="sec-head"><h2>آخر العمليات</h2></div><div class="card tight">' +
      ((d.items || []).length ? d.items.map(itemRow).join('') : '<p class="muted">مفيش عمليات.</p>') + '</div>';
  } else {
    html += '<div class="stats3">' + tile('النهارده', fmtMoney(d.today.money), fmtNum(d.today.count) + ' طلب') +
      tile('الأسبوع', fmtMoney(d.week.money), fmtNum(d.week.count) + ' طلب') +
      tile('الشهر', fmtMoney(d.month.money), fmtNum(d.month.count) + ' طلب') + '</div>' +
      '<p class="muted" style="margin-top:8px;font-size:12px">' + (isDriver ? 'اللي كسبته من المشاوير والطلبات اللي خلصتها.' : 'اللي دفعته على المشاوير وطلبات الشراء.') + '</p>' +
      '<div class="sec-head" style="margin-top:10px"><h2>العمليات</h2><span class="count">' + (d.items || []).length + '</span></div>' +
      '<div class="card tight">' + ((d.items || []).length ? d.items.map(itemRow).join('') : '<p class="muted">لسه مفيش عمليات مسجلة.</p>') + '</div>';
  }
  openSheet(html);
}

/* ---------- صفحة المؤسس ---------- */
function deleteAccountSheet() {
  openSheet(
    '<div class="sheet-head"><h3>حذف حسابي</h3><button class="closebtn" data-close>✕</button></div>' +
    '<div class="notice" style="margin-bottom:12px"><span class="nico">' + ICON.warn + '</span>' +
    '<span>الحذف بيمسح حسابك وطلباتك السابقة وتقييماتك. مش هتقدر ترجع في نفس اليوم، وهتحتاج تسجل من جديد لو رجعت.</span></div>' +
    '<p class="muted" style="font-size:12.5px;line-height:1.8">الطلب بيوصل لإدارة مشوار قها، وبيتنفّذ خلال ٧ أيام عمل كحد أقصى. تفاصيل الحذف كاملة في <a href="/delete-account" target="_blank" rel="noopener">صفحة حذف الحساب</a>.</p>' +
    '<button class="btn danger big" data-act="delete-account-send" style="margin-top:12px">ابعت طلب الحذف</button>'
  );
}
function passwordSheet() {
  openSheet(
    '<div class="sheet-head"><h3>تغيير الباسورد</h3><button class="closebtn" data-close>✕</button></div>' +
    '<form id="pwForm">' +
    '<label class="field"><span>الباسورد الحالي</span><input name="current" type="password" autocomplete="current-password" placeholder="••••••"></label>' +
    '<label class="field"><span>الباسورد الجديد</span><input name="next" type="password" autocomplete="new-password" placeholder="٦ حروف أو أرقام على الأقل"></label>' +
    '<button class="btn primary big" type="submit">حفظ الباسورد الجديد</button>' +
    '<p class="fineprint">بعد التغيير، أي جهاز تاني داخل بحسابك هيتقفل، وإنت هتفضل داخل على الجهاز ده.</p></form>'
  );
}
function founderSheet() {
  openSheet(
    '<div class="sheet-head"><h3>كلّم المؤسس</h3><button class="closebtn" data-close>✕</button></div>' +
    '<div class="founder"><div class="avatar">م</div>' +
    '<div><div class="f-name">مصطفى حبيب</div><div class="f-role">مؤسس مشوار قها وصاحب الفكرة</div></div></div>' +
    '<p class="fstory">مشوار قها بدأ من قها: إن أي حد في البلد يلاقي سائق قريب منه في دقايق، ب١٠ جنيه ثابتة من غير مفاجآت في السعر. البرنامج لسه بيكبر، ورأيك هو اللي بيوجه الخطوة الجاية.</p>' +
    '<div class="frow"><span>أجرة المشوار</span><b>١٠ جنيه ثابتة</b></div>' +
    '<div class="frow"><span>طلب الشراء</span><b>مشتريات + ١٠ جنيه توصيل</b></div>' +
    '<div class="frow"><span>الدفع</span><b>كاش للسائق</b></div>' +
    '<div class="frow"><span>مصاريف على العميل</span><b>مفيش</b></div>' +
    '<form id="founderForm" style="margin-top:12px">' +
    '<label class="field"><span>رسالتك للمؤسس</span><textarea name="text" maxlength="600" placeholder="اكتب اللي في دماغك: مشكلة، اقتراح، أو رأي في البرنامج"></textarea></label>' +
    '<button class="btn primary big" type="submit">ابعت الرسالة</button></form>' +
    '<a class="btn soft big" href="' + WA_LINK + '" target="_blank" rel="noopener" style="margin-top:8px;text-decoration:none">الدعم على واتساب</a>' +
    '<p class="fineprint">رسالتك بتوصل لإدارة مشوار قها باسمك ورقمك، والإدارة بترد عليك على رقمك.</p>'
  );
}

/* ---------- الأحداث ---------- */
function guard() { if (S.busy) return false; S.busy = true; return true; }
async function onAction(act, id, btn) {
  try {
    if (act === 'new') return newRequestSheet(btn.dataset.kind);
    if (act === 'about') return aboutSheet();
    if (act === 'ledger') return ledgerSheet();
    if (act === 'password') return passwordSheet();
    if (act === 'delete-account') return deleteAccountSheet();
    if (act === 'delete-account-send') {
      const out = await api('/api/me/delete', { method: 'POST' });
      closeSheet();
      toast(out.already ? 'طلبك موجود عند الإدارة بالفعل' : 'طلب الحذف وصل للإدارة');
      speak('طلب الحذف وصل للإدارة');
      return;
    }
    if (act === 'delete-done') {
      await api('/api/admin/user', { method: 'POST', body: { userId: id, action: 'delete' } });
      toast('الحساب اتحذف');
      return poll();
    }
    if (act === 'founder') return founderSheet();
    if (act === 'invoice') { const r = S.mine.find(x => x.id === id); return invoiceSheet(r || { id }); }
    if (act === 'view-invoice') { const r = S.mine.find(x => x.id === id); return invoiceViewSheet(r || { id }); }
    if (act === 'approve-amount') {
      await api('/api/requests/' + id + '/approve', { method: 'POST' });
      closeSheet(); toast('وافقت على المبلغ'); speak('وافقت على المبلغ'); return poll();
    }
    if (act === 'support-done') {
      await api('/api/admin/support', { method: 'POST', body: { id, action: 'done' } });
      toast('الرسالة اتقفلت'); return poll();
    }
    if (act === 'simple') {
      S.simple = !S.simple;
      store.set('mq_simple', S.simple ? '1' : '0');
      S.lastSig = ''; render();
      speak(S.simple ? 'الوضع المبسط. اضغط على اي زرار كبير' : 'رجعنا للوضع العادي');
      return;
    }
    if (act === 'nearby') {
      const free = S.drivers.filter(d => d.status === 'free').length;
      speak(free ? ('في ' + free + ' سائق فاضي حواليك') : 'مفيش سائق فاضي دلوقتي، طلبك هيتسجل وهيوصلك اول ما حد يفتح');
      window.scrollTo(0, document.body.scrollHeight);
      return;
    }
    if (act === 'go-requests') { S.tab = 'requests'; S.lastSig = ''; render(); speak(S.user.role === 'driver' ? 'مشاويري' : 'طلباتي'); return; }
    if (act === 'say') { if (!speak(btn.dataset.say)) toast('الصوت مش متاح على الجهاز ده', 'err'); return; }
    if (act === 'allow-geo') { startGeo(); return; }
    if (act === 'enable-push') { await enablePush(); return; }
    if (act === 'push-off') { store.set('mq_push_off', '1'); S.lastSig = ''; render(); return; }
    if (act === 'install-app') {
      if (!installEvt) return;
      installEvt.prompt();
      await installEvt.userChoice.catch(() => {});
      installEvt = null; S.lastSig = ''; render(); return;
    }
    if (act === 'call') return callPeer(id, btn.dataset.who || '');
    if (act === 'support-call') {
      const out = await api('/api/admin/support/call', { method: 'POST', body: { id } });
      toast('بنفتح الاتصال…');
      location.href = out.url;
      return;
    }
    if (act === 'chat') return openChat(id);
    if (act === 'center') { S.follow = true; onPos(); if (S.map) S.map.setView([S.pos ? S.pos.lat : QAHA.lat, S.pos ? S.pos.lng : QAHA.lng], 15); return; }
    if (act === 'refresh' || act === 'retry') { return poll(); }
    if (act === 'logout') return doLogout();
    if (act === 'revoke-device') {
      if (!confirm('تقفل الجهاز ده؟ هيتطلب منه يدخل تاني بالرقم والباسورد.')) return;
      const r = await api('/api/sessions/revoke', { method: 'POST', body: { sid: id } });
      if (r.current) { toast('الجهاز ده اتقفل'); return doLogout(); }
      toast('الجهاز اتقفل');
      return loadSessions();
    }
    if (act === 'save-car') {
      const car = ($('#carInput') || {}).value || '';
      await api('/api/driver/state', { method: 'POST', body: { car } });
      toast('اتحفظ'); return poll();
    }
    if (act === 'break') {
      const to = (S.user.driverStatus === 'break') ? 'free' : 'break';
      await api('/api/driver/state', { method: 'POST', body: { driverStatus: to } });
      toast(to === 'break' ? 'خذت استراحة، مش هتجيلك طلبات لحد ما ترجع' : 'رجعت شغال');
      speak(to === 'break' ? 'خذت استراحة. مش هتجيلك طلبات لحد ما ترجع' : 'رجعت شغال');
      return poll();
    }
    if (act === 'toggle') {
      unlockAudio();
      if (!S.user.online && !S.pos) { startGeo(); }
      const out = await api('/api/driver/state', { method: 'POST', body: { online: !S.user.online } });
      S.user = Object.assign({}, S.user, out.user);
      toast(out.user.online ? 'شغّلت الحالة، مستنيين طلبات' : 'قفلت الحالة');
      if (out.user.online) keepAwake();
      return poll();
    }
    if (act === 'accept') {
      const out = await api('/api/requests/' + id + '/accept', { method: 'POST' });
      toast('قبلت الطلب، كلم العميل وروحله'); S.incoming = []; S.lastIncoming = '';
      return poll();
    }
    if (act === 'decline') { await api('/api/requests/' + id + '/decline', { method: 'POST' }); toast('رفضت الطلب'); return poll(); }
    if (act === 'step') {
      const rr = S.mine.find(x => x.id === id);
      if (btn.dataset.to === 'on_way' && rr && rr.status === 'accepted') return codeSheet(rr);
      await api('/api/requests/' + id + '/status', { method: 'POST', body: { status: btn.dataset.to } });
      return poll();
    }
    if (act === 'share') {
      const out = await api('/api/requests/' + id + '/share', { method: 'POST' });
      const url = location.origin + out.path;
      openSheet('<div class="sheet-head"><h3>شارك المشوار</h3><button class="closebtn" data-close>✕</button></div>' +
        '<p class="muted" style="font-size:13px;line-height:1.7">ابعت اللينك ده لأي حد تحب يتابع العربية لحظة بلحظة. اللينك بيقف لوحده لما المشوار يخلص، ومش بيبان فيه رقم حد.</p>' +
        '<div class="notice info" style="margin:12px 0;word-break:break-all;direction:ltr;font-size:12px">' + esc(url) + '</div>' +
        '<button class="btn primary big" data-act="copy-share" data-url="' + esc(url) + '">انسخ اللينك</button>' +
        '<a class="btn soft big" style="margin-top:8px;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent('تابع مشواري على مشوار قها: ' + url) + '">ابعته على واتساب</a>' +
        '<button class="btn danger big" style="margin-top:8px" data-act="unshare" data-id="' + id + '">وقف المشاركة</button>' +
        '<p class="fineprint">اللينك بيقف لوحده كمان بعد ساعتين، أو بعد ربع ساعة من خلاص المشوار.</p>');
      return;
    }
    if (act === 'unshare') {
      await api('/api/requests/' + id + '/share', { method: 'DELETE' });
      closeSheet(); toast('المشاركة اتوقفت'); speak('المشاركة اتوقفت'); return poll();
    }
    if (act === 'copy-share') {
      try { await navigator.clipboard.writeText(btn.dataset.url); toast('اتنسخ'); }
      catch (e) { toast('انسخه من النص فوق', 'err'); }
      return;
    }
    if (act === 'finish') { const r = S.mine.find(x => x.id === id); return finishSheet(r || { id }); }
    if (act === 'cancel') { await api('/api/requests/' + id + '/cancel', { method: 'POST' }); toast('اتلغى الطلب'); return poll(); }
    if (act === 'rate') { const r = S.mine.find(x => x.id === id); return rateSheet(r || { id }); }
    if (act === 'rate-client') { const r = S.mine.find(x => x.id === id); return rateClientSheet(r || { id }); }
    if (act === 'again') { const r = S.mine.find(x => x.id === id); return newRequestSheet(r ? r.kind : 'ride'); }
    if (act === 'reset') {
      const out = await api('/api/admin/user', { method: 'POST', body: { userId: id, action: 'reset' } });
      openSheet('<div class="sheet-head"><h3>باسورد مؤقت</h3><button class="closebtn" data-close>✕</button></div>' +
        '<div class="notice info"><span class="nico">' + ICON.check + '</span><span>ابعت الباسورد ده لصاحب الحساب على رقمه، وهو يقدر يغيّره بعد الدخول.</span></div>' +
        '<p style="text-align:center;font-size:26px;font-weight:800;letter-spacing:2px;margin:16px 0" dir="ltr">' + esc(out.temp) + '</p>');
      return;
    }
    if (act === 'to-driver' || act === 'to-client') {
      if (!confirm(act === 'to-driver' ? 'تحوّل الحساب ده لسائق مفعّل؟' : 'تحوّل الحساب ده لعميل؟')) return;
      await api('/api/admin/user', { method: 'POST', body: { userId: id, action: act } });
      toast(act === 'to-driver' ? 'الحساب بقى سائق ومفعّل' : 'الحساب بقى عميل');
      return poll();
    }
    if (act === 'approve' || act === 'block' || act === 'unblock' || act === 'delete') {
      if (act === 'delete' && !confirm('متأكد إنك عايز تحذف الحساب؟')) return;
      await api('/api/admin/user', { method: 'POST', body: { userId: id, action: act } });
      toast(act === 'approve' ? 'اتفعّل' : act === 'block' ? 'اتوقف' : act === 'unblock' ? 'رجّعته' : 'اتحذف');
      return poll();
    }
  } catch (e) {
    toast(e.message || 'حصل خطأ', 'err');
  } finally {
    S.busy = false;
  }
}
function onClick(e) {
  const tab = e.target.closest('[data-tab]');
  if (tab) {
    S.tab = tab.dataset.tab; S.lastSig = ''; render(); window.scrollTo(0, 0);
    if (S.tab === 'account') { S.sessions = null; loadSessions(); }
    if (S.simple) {
      const t = navTabs().find(x => x.id === S.tab);
      speak(S.tab === 'home' ? 'الرئيسية' : S.tab === 'requests' ? (S.user.role === 'driver' ? 'مشاويري' : 'طلباتي') : S.tab === 'admin' ? 'الادارة' : 'حسابي');
    }
    return;
  }
  if (e.target.closest('[data-close]')) { closeSheet(); return; }
  const btn = e.target.closest('[data-act]');
  if (btn) { if (!guard()) return; onAction(btn.dataset.act, btn.dataset.id, btn); }
}
function bindSheets() {
  $('#sheet').addEventListener('click', e => {
    if (e.target.id === 'sheet') closeSheet();
  });
  $('#sheet').addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target;
    if (form.id === 'reqForm') {
      const kind = form.dataset.kind;
      if (!S.pos) { toast('فعّل موقعك الأول عشان نلاقي سائق قريب', 'err'); return; }
      const body = {
        kind, lat: S.pos.lat, lng: S.pos.lng,
        dest: form.dest ? form.dest.value.trim() : '',
        items: form.items ? form.items.value.trim() : '',
        address: form.address ? form.address.value.trim() : '',
        budget: form.budget ? form.budget.value.trim() : '',
        note: form.note.value.trim()
      };
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'بندور على سائق…';
      try {
        await api('/api/requests', { method: 'POST', body });
        closeSheet(); toast('طلبك اتبعت لأقرب السواقين'); poll();
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false; btn.textContent = 'اطلب دلوقتي';
      }
      return;
    }
    if (form.id === 'codeForm') {
      const code = (form.code.value || '').replace(/\D/g, '');
      if (code.length !== 4) { toast('اكتب الـ٤ أرقام', 'err'); return; }
      try {
        await api('/api/requests/' + form.dataset.id + '/status', { method: 'POST', body: { status: 'on_way', code } });
        closeSheet(); toast('تمام، المشوار بدأ'); poll();
      } catch (err) { toast(err.message, 'err'); }
      return;
    }
    if (form.id === 'pwForm') {
      const current = form.current.value, next = form.next.value;
      if (next.length < 6) return toast('الباسورد الجديد ٦ حروف أو أرقام على الأقل', 'err');
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'بيحفظ…';
      try {
        const out = await api('/api/me/password', { method: 'POST', body: { current, next } });
        setToken(out.token);
        closeSheet(); toast('الباسورد اتغير'); speak('الباسورد اتغير');
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false; btn.textContent = 'حفظ الباسورد الجديد';
      }
      return;
    }
    if (form.id === 'founderForm') {
      const text = form.text.value.trim();
      if (text.length < 5) return toast('اكتب رسالتك الأول', 'err');
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true; btn.textContent = 'بيبعت…';
      try {
        await api('/api/founder/message', { method: 'POST', body: { text } });
        closeSheet(); toast('رسالتك وصلت للمؤسس'); speak('رسالتك وصلت للمؤسس');
      } catch (err) {
        toast(err.message, 'err');
        btn.disabled = false; btn.textContent = 'ابعت الرسالة';
      }
      return;
    }
    if (form.id === 'forgotForm') {
      try {
        await api('/api/forgot', { method: 'POST', body: { phone: form.phone.value.trim() } });
        closeSheet(); toast('وصل طلبك للإدارة، هيتواصلوا معاك');
      } catch (err) { toast(err.message, 'err'); }
      return;
    }
    if (form.id === 'finishForm') {
      try {
        await api('/api/requests/' + form.dataset.id + '/status', {
          method: 'POST', body: { status: 'completed' }
        });
        closeSheet(); toast('تم، المشوار اتسجل'); poll();
      } catch (err) { toast(err.message, 'err'); }
    }
  });
}

/* ---------- مؤقت ---------- */
function tick() {
  document.querySelectorAll('[data-until]').forEach(el => {
    const left = Math.max(0, Math.round((Number(el.dataset.until) - Date.now()) / 1000));
    el.textContent = left + ' ثانية';
  });
}
let wakeLock = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) {}
}

/* ---------- تشغيل ---------- */
let booted = false;
function bootDone() { try { if (window.__bootDone) window.__bootDone(); } catch (e) { } }
function wakingScreen(tries) {
  // السيرفر على الخطة المجانية بينام، وأول طلب بيصحّيه — بنشرح ده بدل صفحة خطأ
  $('#auth').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#nav').innerHTML = '';
  $('#main').innerHTML = '<div class="card" style="margin-top:40px;text-align:center">' +
    '<div class="wake-dot"></div>' +
    '<p style="font-weight:800;font-size:15px;margin-top:10px">بنصحّي السيرفر…</p>' +
    '<p class="muted" style="font-size:12.5px;margin-top:6px;line-height:1.8">أول فتحة بعد فترة سكون ممكن تاخد من ٣٠ لـ٦٠ ثانية. التطبيق بيكمل لوحده أول ما يرد — مش محتاج تعمل حاجة.' +
    (tries > 1 ? '<br>محاولة رقم ' + fmtNum(tries) + '…' : '') + '</p></div>';
}
function showOffline() {
  $('#auth').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#nav').innerHTML = '';
  $('#main').innerHTML = '<div class="card" style="margin-top:40px">' +
    emptyState(ICON.warn, 'بنحاول نتصل', 'النت واقف أو السيرفر بطيء. أول ما الاتصال يرجع التطبيق هيكمل لوحده.') +
    '<button class="btn primary big" data-act="retry">جرّب تاني</button></div>';
}
function boot() {
  if (booted) return; booted = true;
  bindAuth();
  bindSheets();
  document.addEventListener('click', () => { unlockAudio(); try { speak('الصوت شغال'); } catch (e) {} }, { once: true });
  try {
    pickVoice();
    if (window.speechSynthesis) speechSynthesis.onvoiceschanged = () => pickVoice();
  } catch (e) {}
  $('#main').addEventListener('click', onClick);
  $('#nav').addEventListener('click', onClick);
  setInterval(tick, 1000);
  setInterval(locHeartbeat, 20000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); installEvt = e;
    if (S.user) { S.lastSig = ''; render(); }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.token) poll();
    if (!document.hidden && S.user && S.user.online) keepAwake();
  });
  // الجلسة محفوظة في المتصفح (كوكي + توكن)، فبنجرب نفتحها على طول
  if (S.token) {
    $('#auth').classList.add('hidden');
    $('#app').classList.remove('hidden');
    startGeo();
    poll();
    ensurePushSilently();
  } else {
    showLoading();
    startGeo();
    poll();
    ensurePushSilently();
  }
}
document.addEventListener('DOMContentLoaded', boot);
if (document.readyState !== 'loading') boot();
