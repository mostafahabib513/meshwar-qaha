'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const OWNER_PHONE = '01024585571'; // الرقم الوحيد اللي بيشوف الأرقام الكاملة
const ADMIN_PHONES = (process.env.ADMIN_PHONES || OWNER_PHONE)
  .split(',').map(s => s.trim()).filter(p => p === OWNER_PHONE);
if (!ADMIN_PHONES.length) ADMIN_PHONES.push(OWNER_PHONE);
const OFFER_RADIUS_M = 20000;
const MAX_TARGETS = 4;
const PENDING_TTL_MS = 4 * 60 * 1000;
const WAITING_MAX_MS = 60 * 60 * 1000;
const STUCK_MS = Number(process.env.STUCK_MS) || 3 * 60 * 1000;
const SHARE_MAX_MS = Number(process.env.SHARE_MAX_MS) || 2 * 60 * 60 * 1000;
const SHARE_GRACE_MS = Number(process.env.SHARE_GRACE_MS) || 15 * 60 * 1000;
const DRIVER_FRESH_MS = Number(process.env.DRIVER_FRESH_MS) || 3 * 60 * 1000;
const FARE = 10; // الأجرة الثابتة لكل مشوار بالجنيه
const SESSION_TTL_MS = 400 * 24 * 60 * 60 * 1000; // الجلسة بتفضل محفوظة أكتر من سنة
const SESSION_RENEW_MS = 24 * 60 * 60 * 1000; // وبتتجدد لوحدها مع الاستخدام
const SESSION_COOKIE = 'mq_sess';
const LOGIN_MAX_FAILS = 8;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const loginFails = new Map();
const ORDER_MAX_AMOUNT = 3000; // أقصى مبلغ مشتريات في طلب شراء
const ORDER_AUTO_APPROVE_MS = Number(process.env.ORDER_AUTO_APPROVE_MS) || 15 * 60 * 1000;
const INV_MAX_PHOTO = 700000; // صورة الفاتورة بعد التصغير (حروف data URL)


const TRACK_PAGE = `<!doctype html>
<html lang="ar" dir="rtl"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>متابعة المشوار · مشوار قها</title>
<meta name="theme-color" content="#0B6B4F">
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
*{box-sizing:border-box}body{margin:0;font-family:'Cairo',system-ui,sans-serif;background:#F2F5F3;color:#0E1A16}
.bar{background:linear-gradient(180deg,#0E8A66,#0B6B4F);color:#fff;padding:14px 16px;display:flex;align-items:center;gap:8px}
.bar b{font-size:16px}.bar span{font-size:12px;color:#CFE6DC;margin-inline-start:auto}
.card{background:#fff;border-radius:16px;margin:12px;padding:14px;box-shadow:0 8px 22px rgba(14,26,22,.08)}
#map{height:300px;border-radius:16px;overflow:hidden;margin:12px}
.st{display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px}
.dot{width:9px;height:9px;border-radius:50%;background:#0E8A66;animation:p 1.5s infinite}
@keyframes p{0%{box-shadow:0 0 0 0 rgba(14,138,102,.5)}70%{box-shadow:0 0 0 8px rgba(14,138,102,0)}100%{box-shadow:0 0 0 0 rgba(14,138,102,0)}}
.muted{color:#7A8A83;font-size:12.5px;margin-top:4px}
.row{display:flex;justify-content:space-between;font-size:13.5px;padding:7px 0;border-bottom:1px solid #E4EAE7}
.row:last-child{border:0}.row b{font-weight:800}
.foot{text-align:center;font-size:11.5px;color:#7A8A83;padding:8px 12px 22px}
.foot a{color:#0B6B4F;font-weight:800;text-decoration:none}
</style></head><body>
<div class="bar"><b>مشوار قها</b><span>متابعة مباشرة</span></div>
<div id="map"></div>
<div class="card"><div class="st"><span class="dot"></span><span id="st">بيحمّل…</span></div>
<div class="muted" id="sub"></div>
<div style="margin-top:10px">
<div class="row"><span>السائق</span><b id="drv">—</b></div>
<div class="row"><span>العربية</span><b id="car">—</b></div>
<div class="row"><span>الوجهة</span><b id="dest">—</b></div>
<div class="row"><span>آخر تحديث للموقع</span><b id="upd">—</b></div>
</div></div>
<div class="foot">لو عندك مشكلة <a href="https://wa.me/201024585571" target="_blank" rel="noopener">كلّم الإدارة على واتساب</a><br>مشوار قها · مصطفى حبيب — مؤسس وصاحب الفكرة</div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const t=new URLSearchParams(location.search).get('t')||'';
const stTxt={accepted:'السائق جاي عليك',on_way:'السائق في الطريق إليك',arrived:'السائق وصل',completed:'المشوار خلص',cancelled:'الطلب اتلغى'};
const map=L.map('map',{zoomControl:false}).setView([30.28011,31.20531],14);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(map);
let mk=null, centered=false;
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function tick(){
  try{
    const r=await fetch('/api/track/'+t,{cache:'no-store'}); const d=await r.json();
    if(!r.ok){ document.getElementById('st').textContent=d.error||'لينك غير صحيح'; return; }
    if(d.closed){
      document.getElementById('st').textContent=d.expired?'لينك المتابعة انتهى':(stTxt[d.status]||'المشوار اتقفل');
      document.getElementById('sub').textContent=d.expired?'المشاركة بتقف لوحدها بعد ساعتين، أو بعد ربع ساعة من خلاص المشوار.':'المتابعة المباشرة اتوقفت.';
      ['drv','car','dest','upd'].forEach(function(k){document.getElementById(k).textContent='—';});
      if(mk){map.removeLayer(mk);mk=null;}
      return;
    }
    document.getElementById('st').textContent=stTxt[d.status]||d.status;
    document.getElementById('sub').textContent=d.rating?('تقييم السائق ★ '+d.rating):'';
    document.getElementById('drv').textContent=d.driverName||'—';
    document.getElementById('car').textContent=d.car||'—';
    document.getElementById('dest').textContent=d.dest||'—';
    document.getElementById('upd').textContent=d.locAt?new Date(d.locAt).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'}):'—';
    if(d.lat!=null){
      if(!mk){ mk=L.marker([d.lat,d.lng],{icon:L.divIcon({className:'d',iconSize:[34,34],iconAnchor:[17,17],html:'<div style="width:34px;height:34px;border-radius:50%;background:#fff;border:2px solid #0E8A66;display:grid;place-items:center;box-shadow:0 4px 10px rgba(0,0,0,.2)">🚗</div>'})}).addTo(map); }
      else mk.setLatLng([d.lat,d.lng]);
      if(!centered){ map.setView([d.lat,d.lng],15); centered=true; }
    }
  }catch(e){}
}
tick(); setInterval(tick,5000);
</script></body></html>`;

const MANIFEST = {"name": "مشوار قها — توصيل وطلبات", "short_name": "مشوار قها", "description": "سواقين وطلبات قها على الخريطة: مشوار ب١٠ جنيه أو طلب شراء يوصلك.", "start_url": "/?src=pwa", "scope": "/", "display": "standalone", "orientation": "portrait", "background_color": "#0B6B4F", "theme_color": "#0B6B4F", "lang": "ar", "dir": "rtl", "icons": [{"src": "/favicon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"}, {"src": "/favicon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "maskable"}]};
const STATIC_FILES = new Set(['/index.html', '/app.js', '/style.css', '/manifest.webmanifest', '/favicon.svg', '/sw.js']);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png'
};

let db = { users: [], sessions: {}, requests: [], resets: [], support: [], seq: 1 };

/* التخزين: Postgres لو فيه DATABASE_URL، وإلا ملف محلي للتطوير */
let pool = null;
let storeKind = 'file';
let saveChain = Promise.resolve();

function loadFile() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (parsed && Array.isArray(parsed.users)) db = Object.assign(db, parsed);
  } catch (e) { /* first run */ }
}
async function initStore() {
  const url = process.env.DATABASE_URL;
  if (!url) { loadFile(); storeKind = 'file'; return; }
  const { Pool } = require('pg');
  pool = new Pool({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
    max: 3
  });
  await pool.query('CREATE TABLE IF NOT EXISTS app_state (id int PRIMARY KEY, data jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now())');
  const res = await pool.query('SELECT data FROM app_state WHERE id = 1');
  if (res.rows[0] && res.rows[0].data) db = Object.assign(db, res.rows[0].data);
  storeKind = 'postgres';
  saveNow();
}
let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(saveNow, 500);
}
function saveNow() {
  saveTimer = null;
  const payload = JSON.stringify(db);
  if (pool) {
    saveChain = saveChain
      .then(() => pool.query('INSERT INTO app_state (id, data, updated_at) VALUES (1, $1::jsonb, now()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()', [payload]))
      .catch(e => console.error('pg save failed:', e.message));
    return;
  }
  try {
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, payload);
    fs.renameSync(tmp, DATA_FILE);
  } catch (e) { console.error('save failed', e.message); }
}

/* ---------- الإشعارات (Web Push) ---------- */
let webpush = null;
function initPush() {
  try {
    webpush = require('web-push');
    if (!db.vapid) {
      const keys = webpush.generateVAPIDKeys();
      db.vapid = { pub: keys.publicKey, priv: keys.privateKey };
      saveNow();
    }
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:support@meshwar-qaha.app', db.vapid.pub, db.vapid.priv);
  } catch (e) { console.error('push disabled:', e.message); webpush = null; }
}
function pushTo(userId, payload) {
  if (!webpush) return;
  const u = db.users.find(x => x.id === userId);
  if (!u || !Array.isArray(u.subs) || !u.subs.length) return;
  const body = JSON.stringify(payload);
  const keep = [];
  let changed = false;
  u.subs.forEach(sub => {
    webpush.sendNotification(sub, body).catch(err => {
      const code = err && err.statusCode;
      if (code === 404 || code === 410) { changed = true; u.subs = u.subs.filter(x => x !== sub); save(); }
    });
    keep.push(sub);
  });
  if (changed) save();
}

/* ---------- helpers ---------- */
function normPhone(v) {
  let d = String(v || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20') && d.length === 12) d = '0' + d.slice(2);
  if (d.length === 10 && d.startsWith('1')) d = '0' + d;
  return d;
}
const validPhone = p => /^01[0-9]{9}$/.test(p);
const hashPin = (pin, salt) => crypto.scryptSync(String(pin), salt, 32).toString('hex');
const newToken = () => crypto.randomBytes(24).toString('hex');
const nextId = prefix => prefix + (db.seq++);
const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
const num = v => { if (v == null || v === '') return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
function distanceM(a, b, c, d) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (c - a) * rad, dLon = (d - b) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(x)));
}
/* ---------- إخفاء الأرقام + اتصال من غير كشف الرقم ---------- */
function maskPhone(p) {
  const d = String(p || '').replace(/[^\d]/g, '');
  if (d.length < 6) return '••••••';
  return d.slice(0, 3) + '*****' + d.slice(-2);
}
const CALL_TTL_MS = 2 * 60 * 1000;
const callTokens = new Map();
function mintCallToken(phone) {
  const now = Date.now();
  for (const [k, v] of callTokens) if (now - v.at > CALL_TTL_MS) callTokens.delete(k);
  if (callTokens.size > 400) callTokens.clear();
  const token = crypto.randomBytes(12).toString('hex');
  callTokens.set(token, { phone: String(phone), at: now });
  return token;
}
const dialHref = p => 'tel:' + (/^01\d{9}$/.test(String(p)) ? '+20' + String(p).slice(1) : String(p));
function publicUser(u, mask) {
  return {
    id: u.id, role: u.role, name: u.name, phone: mask ? maskPhone(u.phone) : u.phone, isAdmin: !!u.isAdmin,
    status: u.status, online: !!u.online, driverStatus: u.driverStatus || 'free',
    car: u.car || '', area: u.area || '', createdAt: u.createdAt
  };
}
function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}
function sessionCookie(req, token, maxAgeSec) {
  const proto = String(req.headers['x-forwarded-proto'] || '');
  const host = String(req.headers.host || '');
  const secure = /https/i.test(proto) || !/^(localhost|127\.0\.0\.1)/.test(host);
  return SESSION_COOKIE + '=' + token + '; Path=/; Max-Age=' + maxAgeSec + '; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');
}
function auth(req) {
  let token = '';
  const m = (req.headers.authorization || '').match(/^Bearer\s+([a-f0-9]{32,})$/i);
  if (m) token = m[1];
  if (!token) token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const v = db.sessions[token];
  if (!v) return null;
  const id = typeof v === 'string' ? v : v.id;
  const at = typeof v === 'string' ? 0 : v.at;
  if (!at || Date.now() - at > SESSION_TTL_MS) { delete db.sessions[token]; return null; }
  if (Date.now() - at > SESSION_RENEW_MS) { v.at = Date.now(); save(); }
  return db.users.find(u => u.id === id) || null;
}
function startSession(user) {
  const token = newToken();
  db.sessions[token] = { id: user.id, at: Date.now() };
  const keys = Object.keys(db.sessions);
  if (keys.length > 400) {
    keys.sort((a, b) => (db.sessions[a].at || 0) - (db.sessions[b].at || 0))
      .slice(0, keys.length - 300).forEach(k => { delete db.sessions[k]; });
  }
  return token;
}
const isOwner = u => !!u && u.phone === OWNER_PHONE;
const hasPos = u => u.lat != null && u.lng != null;
const locFresh = u => hasPos(u) && (Date.now() - (u.locAt || 0)) < DRIVER_FRESH_MS;
const onlineDrivers = () => db.users.filter(u => u.role === 'driver' && u.status === 'active' && u.online && locFresh(u));
const activeDrivers = () => onlineDrivers().filter(u => (u.driverStatus || 'free') !== 'break');
function driverState(d) {
  const fresh = (Date.now() - (d.locAt || 0)) < DRIVER_FRESH_MS;
  if (!d.online || !fresh) return 'offline';
  const st = d.driverStatus || 'free';
  if (st === 'busy') return 'busy';
  if (st === 'break') return 'break';
  return 'free';
}
const freeDrivers = () => activeDrivers().filter(u => (u.driverStatus || 'free') === 'free');
function nearestFree(lat, lng) {
  return freeDrivers().map(u => ({ u, d: distanceM(lat, lng, u.lat, u.lng) }))
    .filter(x => x.d <= OFFER_RADIUS_M).sort((a, b) => a.d - b.d).slice(0, MAX_TARGETS);
}
function driverStats(driverId) {
  const done = db.requests.filter(r => r.driverId === driverId && r.status === 'completed');
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayDone = done.filter(r => r.closedAt && r.closedAt >= today.getTime());
  const rated = done.filter(r => r.stars);
  const avg = rated.length ? Math.round((rated.reduce((s, r) => s + r.stars, 0) / rated.length) * 10) / 10 : null;
  return {
    trips: done.length,
    todayTrips: todayDone.length,
    total: done.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    today: todayDone.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    rating: avg, ratings: rated.length
  };
}
function clientStats(clientId) {
  const done = db.requests.filter(r => r.clientId === clientId && r.status === 'completed');
  const rated = done.filter(r => r.clientStars);
  const avg = rated.length ? Math.round((rated.reduce((s, r) => s + r.clientStars, 0) / rated.length) * 10) / 10 : null;
  return { trips: done.length, rating: avg, ratings: rated.length };
}
/* طلب مستني سائق: يتبعت لأول سائق يفتح حالته أو يتحرك قريب */
function offerPending() {
  let changed = false;
  for (const r of db.requests) {
    if (r.status !== 'pending') continue;
    if (!Array.isArray(r.targets)) r.targets = [];
    if (!r.waiting && r.targets.length) continue;
    const declined = Array.isArray(r.declined) ? r.declined : [];
    const near = nearestFree(r.lat, r.lng)
      .filter(x => !r.targets.includes(x.u.id) && !declined.includes(x.u.id)).slice(0, MAX_TARGETS);
    if (!near.length) continue;
    for (const x of near) {
      r.targets.push(x.u.id);
      pushTo(x.u.id, {
        title: r.kind === 'order' ? 'طلب شراء جديد' : 'مشوار جديد',
        body: (r.kind === 'order' ? r.items : r.dest) + (r.address ? ' — ' + r.address : ''),
        url: '/', tag: 'req-' + r.id
      });
    }
    r.waiting = false; r.offeredAt = Date.now(); changed = true;
    pushTo(r.clientId, { title: 'طلبك وصل لسائق', body: 'في سائق فاضي دلوقتي وبنبعتله طلبك', url: '/', tag: 'off-' + r.id });
  }
  if (changed) saveNow();
}
function alertStuck() {
  const now = Date.now();
  let changed = false;
  const admins = db.users.filter(u => u.isAdmin);
  for (const r of db.requests) {
    if (r.status !== 'pending' || r.adminAlerted) continue;
    const mins = Math.round((now - r.createdAt) / 60000);
    if (now - r.createdAt < STUCK_MS) continue;
    r.adminAlerted = true; changed = true;
    for (const a of admins) pushTo(a.id, {
      title: 'طلب واقف من غير قبول',
      body: (r.kind === 'order' ? r.items : r.dest) + ' — مستني من ' + mins + ' دقيقة',
      url: '/', tag: 'stuck-' + r.id
    });
  }
  if (changed) saveNow();
}
function expireOld() {
  alertStuck();
  const now = Date.now();
  let changed = false;
  for (const r of db.requests) {
    if (r.invoice && r.invoice.photo && r.closedAt && now - r.closedAt > 3 * 24 * 60 * 60 * 1000) {
      r.invoice.photo = ''; changed = true;
    }
    const since = r.offeredAt || r.createdAt;
    if (r.status === 'pending' && !r.waiting && now - since > PENDING_TTL_MS) { r.status = 'expired'; r.closedAt = now; changed = true; }
    else if (r.status === 'pending' && r.waiting && now - r.createdAt > WAITING_MAX_MS) { r.status = 'expired'; r.closedAt = now; changed = true; }
  }
  if (changed) save();
}

/* ---------- http plumbing ---------- */
function send(res, code, obj, headers) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(code, Object.assign({
    'content-type': 'application/json; charset=utf-8', 'content-length': body.length,
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff'
  }, headers || {}));
  res.end(body);
}
function readBody(req, maxBytes) {
  const limit = maxBytes || 64 * 1024;
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}
function serveStatic(res, pathname) {
  const file = pathname === '/' ? '/index.html' : pathname;
  if (!STATIC_FILES.has(file)) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
  fs.readFile(path.join(__dirname, file.slice(1)), (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'content-length': buf.length, 'cache-control': 'no-cache'
    });
    res.end(buf);
  });
}
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

/* ---------- auth ---------- */
route('POST', /^\/api\/register$/, async (req, res) => {
  const b = await readBody(req);
  const role = b.role === 'driver' ? 'driver' : b.role === 'client' ? 'client' : null;
  if (!role) return send(res, 400, { error: 'اختار سائق أو عميل' });
  const name = clean(b.name, 60), phone = normPhone(b.phone), pin = String(b.password || b.pin || '');
  if (name.length < 3) return send(res, 400, { error: 'اكتب اسمك كامل' });
  if (!validPhone(phone)) return send(res, 400, { error: 'رقم الموبايل لازم يكون 01xxxxxxxxx' });
  if (pin.length < 6) return send(res, 400, { error: 'الباسورد ٦ حروف أو أرقام على الأقل' });
  if (pin.length > 64) return send(res, 400, { error: 'الباسورد طويل أوي' });
  if (db.users.some(u => u.phone === phone)) return send(res, 409, { error: 'الرقم ده متسجل قبل كده، ادخل بيه' });
  const salt = crypto.randomBytes(16).toString('hex');
  const isAdmin = ADMIN_PHONES.includes(phone);
  const user = {
    id: nextId('u'), role, name, phone, salt, pinHash: hashPin(pin, salt), isAdmin,
    status: role === 'driver' && !isAdmin ? 'pending' : 'active',
    online: false, driverStatus: 'free', car: clean(b.car, 40), area: clean(b.area, 40),
    showPhone: false,
    lat: null, lng: null, locAt: 0, createdAt: Date.now()
  };
  db.users.push(user);
  const token = startSession(user);
  saveNow();
  send(res, 200, { token, user: publicUser(user) }, { 'set-cookie': sessionCookie(req, token, Math.round(SESSION_TTL_MS / 1000)) });
});
route('POST', /^\/api\/login$/, async (req, res) => {
  const b = await readBody(req);
  const phone = normPhone(b.phone), pin = String(b.password || b.pin || '');
  const user = db.users.find(u => u.phone === phone);
  const lock = loginFails.get(phone);
  if (lock && lock.count >= LOGIN_MAX_FAILS && Date.now() - lock.at < LOGIN_LOCK_MS) {
    return send(res, 429, { error: 'جربت كتير. استنى ربع ساعة وجرب تاني' });
  }
  if (!user) return send(res, 404, { error: 'الرقم مش متسجل، اعمل حساب جديد' });
  if (hashPin(pin, user.salt) !== user.pinHash) {
    loginFails.set(phone, { count: (lock && Date.now() - lock.at < LOGIN_LOCK_MS ? lock.count : 0) + 1, at: Date.now() });
    return send(res, 401, { error: 'الباسورد غلط' });
  }
  loginFails.delete(phone);
  if (user.status === 'blocked') return send(res, 403, { error: 'حسابك موقوف، كلم إدارة مشوار' });
  const token = startSession(user);
  saveNow();
  send(res, 200, { token, user: publicUser(user) }, { 'set-cookie': sessionCookie(req, token, Math.round(SESSION_TTL_MS / 1000)) });
});
route('POST', /^\/api\/forgot$/, async (req, res) => {
  const b = await readBody(req);
  const phone = normPhone(b.phone);
  const user = db.users.find(u => u.phone === phone);
  db.resets = db.resets || [];
  if (user && !db.resets.some(r => r.userId === user.id && r.status === 'open')) {
    db.resets.push({ id: nextId('p'), userId: user.id, name: user.name, phone: user.phone, at: Date.now(), status: 'open' });
    saveNow();
  }
  send(res, 200, { ok: true });
});

route('POST', /^\/api\/me\/password$/, async (req, res, ctx) => {
  const u = ctx.user;
  const b = await readBody(req);
  const cur = String(b.current || ''), next = String(b.next || '');
  if (hashPin(cur, u.salt) !== u.pinHash) return send(res, 401, { error: 'الباسورد الحالي غلط' });
  if (next.length < 6) return send(res, 400, { error: 'الباسورد الجديد ٦ حروف أو أرقام على الأقل' });
  if (next.length > 64) return send(res, 400, { error: 'الباسورد طويل أوي' });
  u.salt = crypto.randomBytes(16).toString('hex');
  u.pinHash = hashPin(next, u.salt);
  for (const t of Object.keys(db.sessions)) { const v = db.sessions[t]; if ((typeof v === 'string' ? v : v && v.id) === u.id) delete db.sessions[t]; }
  const token = startSession(u);
  saveNow();
  send(res, 200, { ok: true, token }, { 'set-cookie': sessionCookie(req, token, Math.round(SESSION_TTL_MS / 1000)) });
});
route('POST', /^\/api\/logout$/,  async (req, res) => {
  const m = (req.headers.authorization || '').match(/^Bearer\s+([a-f0-9]{32,})$/i);
  if (m && db.sessions[m[1]]) { delete db.sessions[m[1]]; save(); }
  const ck = readCookie(req, SESSION_COOKIE);
  if (ck && db.sessions[ck]) { delete db.sessions[ck]; save(); }
  send(res, 200, { ok: true }, { 'set-cookie': SESSION_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' });
});

/* ---------- driver ---------- */
route('POST', /^\/api\/driver\/location$/, async (req, res, ctx) => {
  const u = ctx.user;
  if (u.role !== 'driver') return send(res, 403, { error: 'للسائقين بس' });
  if (u.status !== 'active') return send(res, 403, { error: 'حسابك مستني موافقة الإدارة' });
  const b = await readBody(req);
  const lat = num(b.lat), lng = num(b.lng);
  if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return send(res, 400, { error: 'موقع غلط' });
  u.lat = lat; u.lng = lng; u.locAt = Date.now();
  save();
  offerPending();
  send(res, 200, { ok: true });
});
route('POST', /^\/api\/driver\/state$/, async (req, res, ctx) => {
  const u = ctx.user;
  if (u.role !== 'driver') return send(res, 403, { error: 'للسائقين بس' });
  if (u.status !== 'active') return send(res, 403, { error: 'حسابك مستني موافقة الإدارة' });
  const b = await readBody(req);
  if (typeof b.online === 'boolean') u.online = b.online;
  if (b.driverStatus === 'free' || b.driverStatus === 'busy' || b.driverStatus === 'break') {
    const onTrip = db.requests.some(r => r.driverId === u.id && ['accepted', 'on_way', 'arrived'].includes(r.status));
    u.driverStatus = onTrip ? 'busy' : b.driverStatus;
  }
  if (typeof b.car === 'string') u.car = clean(b.car, 40);
  if (typeof b.area === 'string') u.area = clean(b.area, 40);
  saveNow();
  if (u.online) offerPending();
  send(res, 200, { user: publicUser(u) });
});

/* ---------- request views ---------- */
const OPEN = ['pending', 'accepted', 'on_way', 'arrived'];
function viewRequest(r, viewer) {
  const driver = r.driverId ? db.users.find(u => u.id === r.driverId) : null;
  const client = db.users.find(u => u.id === r.clientId);
  const matched = !!r.driverId && r.status !== 'pending';
  const out = {
    id: r.id, kind: r.kind, status: r.status, createdAt: r.createdAt, closedAt: r.closedAt,
    dest: r.dest, items: r.items, address: r.address, note: r.note, lat: r.lat, lng: r.lng,
    price: r.price || null, amount: r.amount || null, stars: r.stars || null,
    budget: r.budget || null, delivery: FARE,
    hasInvoice: !!(r.invoice && r.invoice.photo), invoiceAmount: r.invoice ? r.invoice.amount : null,
    invoiceAt: r.invoice ? r.invoice.at : null, invoiceNote: r.invoice ? (r.invoice.note || '') : '',
    approvedAmount: r.approvedAmount != null ? r.approvedAmount : null, approvedAt: r.approvedAt || null,
    clientStars: r.clientStars || null, waiting: !!r.waiting && r.status === 'pending',
    offeredAt: r.offeredAt || r.createdAt,
    driverName: driver ? driver.name : '', driverCar: driver ? (driver.car || '') : '',
    driverRating: driver ? driverStats(driver.id).rating : null,
    clientName: client ? client.name : ''
  };
  const full = isOwner(viewer);
  if (viewer.id === r.clientId) {
    if (r.code) out.code = r.code;
    out.shareActive = !!r.share && !shareExpired(r);
    if (driver && hasPos(driver) && ['accepted', 'on_way', 'arrived'].includes(r.status)) {
      out.driverLat = driver.lat; out.driverLng = driver.lng; out.driverLocAt = driver.locAt;
    }
    if (matched) { out.driverPhone = full ? driver.phone : maskPhone(driver.phone); out.canCall = true; }
  }
  if (viewer.id === r.driverId && matched) {
    out.clientPhone = full ? client.phone : maskPhone(client.phone);
    out.canCall = true;
  }
  if (viewer.isAdmin) {
    if (r.code) out.code = r.code;
    out.driverPhone = driver ? (full ? driver.phone : maskPhone(driver.phone)) : '';
    out.clientPhone = client ? (full ? client.phone : maskPhone(client.phone)) : '';
    out.canCall = true;
    out.clientComment = r.clientComment || '';
    out.shareActive = !!r.share && !shareExpired(r);
    out.clientRating = client ? clientStats(client.id).rating : null;
  }
  return out;
}
function driverList(viewer, lat, lng) {
  const now = Date.now();
  return db.users.filter(d => d.role === 'driver' && d.status === 'active' && hasPos(d) && d.id !== viewer.id).map(d => {
    const st = driverStats(d.id);
    return {
      id: d.id, name: d.name, car: d.car || '', area: d.area || '',
      status: driverState(d), lastSeen: d.locAt || 0, online: !!d.online,
      lat: viewer.isAdmin ? d.lat : Math.round(d.lat * 1000) / 1000,
      lng: viewer.isAdmin ? d.lng : Math.round(d.lng * 1000) / 1000,
      fresh: now - (d.locAt || 0) < 3 * 60 * 1000,
      trips: viewer.isAdmin ? st.trips : undefined, rating: st.rating,
      dist: (lat != null && lng != null) ? distanceM(lat, lng, d.lat, d.lng) : null
    };
  }).sort((a, b) => (a.dist == null ? 1e9 : a.dist) - (b.dist == null ? 1e9 : b.dist));
}
function adminOverview(viewer) {
  const full = isOwner(viewer);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const reqs = db.requests.filter(r => r.createdAt >= today.getTime());
  return {
    pending: db.users.filter(u => u.status === 'pending').map(u => publicUser(u, !full)),
    drivers: db.users.filter(u => u.role === 'driver').map(u => Object.assign(publicUser(u, !full), {
      locAt: u.locAt || 0, stats: driverStats(u.id)
    })),
    clients: db.users.filter(u => u.role === 'client').map(u => Object.assign(publicUser(u, !full), { stats: clientStats(u.id) })),
    requests: db.requests.slice(-30).reverse().map(r => viewRequest(r, { id: 'admin', isAdmin: true })),
    resets: (db.resets || []).filter(r => r.status === 'open').map(r => Object.assign({}, r, { phone: full ? r.phone : maskPhone(r.phone) })),
    stuck: db.requests.filter(r => r.status === 'pending' && Date.now() - r.createdAt >= STUCK_MS)
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(r => {
        const c = db.users.find(u => u.id === r.clientId);
        return {
          id: r.id, kind: r.kind, dest: r.dest || r.address || '', items: r.items || '',
          clientName: c ? c.name : '', clientPhone: c ? (full ? c.phone : maskPhone(c.phone)) : '',
          minutes: Math.round((Date.now() - r.createdAt) / 60000), waiting: !!r.waiting,
          targets: (r.targets || []).length
        };
      }),
    support: (db.support || []).filter(m => m.status === 'new').slice(-20).reverse()
      .map(m => Object.assign({}, m, { phone: full ? m.phone : maskPhone(m.phone) })),
    stats: {
      support: (db.support || []).filter(m => m.status === 'new').length,
      drivers: db.users.filter(u => u.role === 'driver').length,
      clients: db.users.filter(u => u.role === 'client').length,
      online: onlineDrivers().length,
      pending: db.users.filter(u => u.status === 'pending').length,
      todayRequests: reqs.length,
      todayCompleted: reqs.filter(r => r.status === 'completed').length,
      todayMoney: reqs.filter(r => r.status === 'completed').reduce((s, r) => s + (Number(r.amount) || 0), 0)
    }
  };
}



route('GET', /^\/api\/push\/key$/, async (req, res) => {
  send(res, 200, { key: db.vapid ? db.vapid.pub : '' });
});
route('POST', /^\/api\/push\/subscribe$/, async (req, res, ctx) => {
  const u = ctx.user;
  const b = await readBody(req);
  const sub = b.subscription;
  if (!sub || !sub.endpoint) return send(res, 400, { error: 'اشتراك غلط' });
  u.subs = Array.isArray(u.subs) ? u.subs : [];
  if (!u.subs.some(x => x.endpoint === sub.endpoint)) {
    u.subs.push({ endpoint: sub.endpoint, keys: sub.keys || {}, at: Date.now() });
    if (u.subs.length > 5) u.subs = u.subs.slice(-5);
  }
  saveNow();
  send(res, 200, { ok: true });
});
route('POST', /^\/api\/push\/unsubscribe$/, async (req, res, ctx) => {
  const u = ctx.user;
  const b = await readBody(req);
  u.subs = (u.subs || []).filter(x => x.endpoint !== b.endpoint);
  saveNow();
  send(res, 200, { ok: true });
});

/* ---------- single state poll ---------- */
route('GET', /^\/api\/state$/, async (req, res, ctx) => {
  expireOld();
  const u = ctx.user;
  const lat = num(ctx.query.get('lat')), lng = num(ctx.query.get('lng'));
  const mine = db.requests.filter(r => r.clientId === u.id || r.driverId === u.id)
    .sort((a, b) => b.createdAt - a.createdAt).slice(0, 20).map(r => viewRequest(r, u));
  const incoming = u.role === 'driver'
    ? db.requests.filter(r => r.status === 'pending' && r.targets.includes(u.id))
      .sort((a, b) => a.createdAt - b.createdAt).map(r => viewRequest(r, u))
    : [];
  const out = {
    user: publicUser(u), serverTime: Date.now(), drivers: driverList(u, lat, lng),
    mine, incoming
  };
  if (u.role === 'driver') out.stats = driverStats(u.id);
  if (u.role === 'client') out.myRating = clientStats(u.id);
  if (u.isAdmin) out.admin = adminOverview(u);
  send(res, 200, out);
});

/* ---------- requests ---------- */
route('POST', /^\/api\/requests$/, async (req, res, ctx) => {
  const u = ctx.user;
  if (u.role !== 'client') return send(res, 403, { error: 'اطلب من حساب عميل' });
  const b = await readBody(req);
  const kind = b.kind === 'order' ? 'order' : 'ride';
  const lat = num(b.lat), lng = num(b.lng);
  if (lat == null || lng == null) return send(res, 400, { error: 'فعّل موقعك الأول عشان نلاقي سائق قريب' });
  if (db.requests.some(r => r.clientId === u.id && OPEN.includes(r.status))) return send(res, 409, { error: 'عندك طلب شغال بالفعل' });
  const dest = clean(b.dest, 120), items = clean(b.items, 300), address = clean(b.address, 160), note = clean(b.note, 200);
  if (kind === 'order' && items.length < 3) return send(res, 400, { error: 'اكتب الطلبات اللي عايزها' });
  if (kind === 'order' && address.length < 3) return send(res, 400, { error: 'اكتب عنوان التوصيل' });
  if (kind === 'ride' && dest.length < 2) return send(res, 400, { error: 'اكتب رايح فين' });
  let budget = num(b.budget);
  if (budget != null && (budget <= 0 || budget > ORDER_MAX_AMOUNT)) return send(res, 400, { error: 'الميزانية لازم تكون بين ١ و' + ORDER_MAX_AMOUNT + ' جنيه' });
  if (budget != null) budget = Math.round(budget);
  const targets = nearestFree(lat, lng);
  const waiting = !targets.length;
  const r = {
    id: nextId('r'), kind, clientId: u.id, clientName: u.name, lat, lng,
    dest, items, address, note, price: FARE, budget: kind === 'order' ? budget : null,
    invoice: null, approvedAmount: null, approvedAt: null,
    status: 'pending', targets: targets.map(t => t.u.id), waiting, driverId: null,
    offeredAt: Date.now(), clientStars: null, clientComment: '',
    createdAt: Date.now(), acceptedAt: null, closedAt: null, amount: null, stars: null, comment: ''
  };
  db.requests.push(r);
  if (db.requests.length > 800) db.requests = db.requests.slice(-600);
  saveNow();
  r.targets.forEach(did => pushTo(did, {
    title: kind === 'order' ? 'طلب شراء جديد' : 'مشوار جديد',
    body: (kind === 'order' ? items : dest) + (address ? ' — ' + address : ''),
    url: '/', tag: 'req-' + r.id
  }));
  send(res, 200, { request: viewRequest(r, u) });
});
const findRequest = reqId => db.requests.find(r => r.id === reqId);
function freeDriver(u) { if (u) u.driverStatus = 'free'; }

route('POST', /^\/api\/requests\/([a-z0-9]+)\/accept$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.role !== 'driver' || u.status !== 'active') return send(res, 403, { error: 'سائق غير مفعّل' });
  if (r.status !== 'pending') return send(res, 409, { error: 'الطلب اتاخد أو قفل' });
  if (!r.targets.includes(u.id)) return send(res, 403, { error: 'الطلب مش متاح لك' });
  if (db.requests.some(x => x.driverId === u.id && ['accepted', 'on_way', 'arrived'].includes(x.status))) return send(res, 409, { error: 'عندك مشوار شغال، خلصه الأول' });
  r.status = 'accepted'; r.driverId = u.id; r.acceptedAt = Date.now();
  r.code = String(1000 + crypto.randomInt(9000));
  u.driverStatus = 'busy';
  for (const x of db.requests) {
    if (x === r || x.status !== 'pending' || !Array.isArray(x.targets)) continue;
    if (!x.targets.includes(u.id)) continue;
    x.targets = x.targets.filter(t => t !== u.id);
    if (!x.targets.length) x.waiting = true;
  }
  saveNow();
  pushTo(r.clientId, { title: 'السائق قبل طلبك', body: u.name + ' جاي عليك', url: '/', tag: 'acc-' + r.id });
  send(res, 200, { request: viewRequest(r, u) });
});
route('POST', /^\/api\/requests\/([a-z0-9]+)\/decline$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r || u.role !== 'driver') return send(res, 404, { error: 'الطلب مش موجود' });
  if (r.status !== 'pending') return send(res, 409, { error: 'الطلب قفل' });
  r.targets = r.targets.filter(t => t !== u.id);
  r.declined = (Array.isArray(r.declined) ? r.declined : []).concat(u.id);
  if (!r.targets.length) r.waiting = true;
  saveNow();
  offerPending();
  send(res, 200, { ok: true });
});
/* فاتورة طلب الشراء: السائق يصوّرها ويحدد المبلغ، والعميل يوافق */
route('POST', /^\/api\/requests\/([a-z0-9]+)\/invoice$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.driverId) return send(res, 403, { error: 'مش طلبك' });
  if (r.kind !== 'order') return send(res, 400, { error: 'الفاتورة لطلبات الشراء بس' });
  if (!['accepted', 'on_way', 'arrived'].includes(r.status)) return send(res, 409, { error: 'الطلب مش شغال' });
  let b;
  try { b = await readBody(req, 900 * 1024); }
  catch (e) { return send(res, 413, { error: 'صورة الفاتورة كبيرة، صوّرها تاني' }); }
  const amount = num(b.amount);
  if (amount == null || amount <= 0 || amount > ORDER_MAX_AMOUNT) return send(res, 400, { error: 'اكتب مبلغ الفاتورة صح' });
  const photo = typeof b.photo === 'string' ? b.photo : '';
  if (photo && !/^data:image\/(jpeg|png|webp);base64,/.test(photo)) return send(res, 400, { error: 'صورة الفاتورة مش مقروءة، صوّرها تاني' });
  if (photo && photo.length > INV_MAX_PHOTO) return send(res, 400, { error: 'صورة الفاتورة كبيرة، صوّرها تاني' });
  r.invoice = { amount: Math.round(amount), photo, note: clean(b.note, 120), at: Date.now() };
  r.approvedAmount = null; r.approvedAt = null;
  saveNow();
  pushTo(r.clientId, {
    title: 'فاتورة طلبك جاهزة',
    body: 'السائق جاب الطلب بـ ' + Math.round(amount) + ' ج. راجع الفاتورة ووافق على المبلغ',
    url: '/', tag: 'inv-' + r.id
  });
  send(res, 200, { request: viewRequest(r, u) });
});
route('GET', /^\/api\/requests\/([a-z0-9]+)\/invoice$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.clientId && u.id !== r.driverId && !u.isAdmin) return send(res, 403, { error: 'مش طلبك' });
  if (!r.invoice) return send(res, 404, { error: 'مفيش فاتورة للطلب ده' });
  send(res, 200, { amount: r.invoice.amount, photo: r.invoice.photo || '', note: r.invoice.note || '', at: r.invoice.at });
});
route('POST', /^\/api\/requests\/([a-z0-9]+)\/approve$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.clientId) return send(res, 403, { error: 'مش طلبك' });
  if (!r.invoice) return send(res, 409, { error: 'مفيش فاتورة لسه' });
  if (r.approvedAmount != null) return send(res, 409, { error: 'وافقت على المبلغ قبل كده' });
  if (!['accepted', 'on_way', 'arrived'].includes(r.status)) return send(res, 409, { error: 'الطلب مش شغال' });
  r.approvedAmount = r.invoice.amount; r.approvedAt = Date.now();
  saveNow();
  if (r.driverId) pushTo(r.driverId, { title: 'العميل وافق على المبلغ', body: 'تقدر تسلّم الطلب وتخلص', url: '/', tag: 'appr-' + r.id });
  send(res, 200, { request: viewRequest(r, u) });
});
const NEXT = { accepted: ['on_way', 'arrived', 'completed'], on_way: ['arrived', 'completed'], arrived: ['completed'] };
route('POST', /^\/api\/requests\/([a-z0-9]+)\/status$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.driverId) return send(res, 403, { error: 'مش مشوارك' });
  const b = await readBody(req);
  const next = clean(b.status, 20);
  const allowed = NEXT[r.status] || [];
  if (!allowed.includes(next)) return send(res, 409, { error: 'مش مسموح' });
  if (next === 'on_way' && r.status === 'accepted' && r.code) {
    const given = String(b.code || '').replace(/\D/g, '');
    if (given !== r.code) return send(res, 409, { error: 'كود المشوار غلط، خده من العميل' });
  }
  if (next === 'completed' && r.kind === 'order') {
    if (!r.invoice) return send(res, 409, { error: 'صوّر فاتورة الطلب الأول' });
    if (r.approvedAmount == null) {
      if (Date.now() - r.invoice.at < ORDER_AUTO_APPROVE_MS) {
        return send(res, 409, { error: 'مستني موافقة العميل على المبلغ' });
      }
      r.approvedAmount = r.invoice.amount; r.approvedAt = Date.now(); r.approvedAuto = true;
    }
  }
  r.status = next;
  if (next === 'completed') {
    r.amount = r.kind === 'order' ? Number(r.approvedAmount) + FARE : FARE;
    r.closedAt = Date.now();
    freeDriver(u);
  }
  saveNow();
  const label = next === 'on_way' ? 'السائق في الطريق' : next === 'arrived' ? 'السائق وصل' : 'المشوار خلص';
  pushTo(r.clientId, { title: 'تحديث طلبك', body: label, url: '/', tag: 'st-' + r.id });
  send(res, 200, { request: viewRequest(r, u) });
});
route('POST', /^\/api\/requests\/([a-z0-9]+)\/cancel$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.clientId && !u.isAdmin) return send(res, 403, { error: 'مش طلبك' });
  if (!OPEN.includes(r.status)) return send(res, 409, { error: 'الطلب قفل' });
  r.status = 'cancelled'; r.closedAt = Date.now();
  freeDriver(db.users.find(x => x.id === r.driverId));
  saveNow();
  if (r.driverId) pushTo(r.driverId, { title: 'الطلب اتلغى', body: 'العميل لغى الطلب', url: '/', tag: 'can-' + r.id });
  send(res, 200, { request: viewRequest(r, u) });
});
route('POST', /^\/api\/requests\/([a-z0-9]+)\/rate$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.clientId) return send(res, 403, { error: 'مش طلبك' });
  if (r.status !== 'completed') return send(res, 409, { error: 'الطلب لسه مخلصش' });
  if (r.stars) return send(res, 409, { error: 'قيّمت المشوار ده قبل كده' });
  const b = await readBody(req);
  const stars = num(b.stars);
  if (!stars || stars < 1 || stars > 5) return send(res, 400, { error: 'اختار من ١ لـ٥ نجوم' });
  r.stars = Math.round(stars);
  r.comment = clean(b.comment, 200);
  saveNow();
  send(res, 200, { request: viewRequest(r, u) });
});

route('POST', /^\/api\/requests\/([a-z0-9]+)\/rate-client$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.driverId) return send(res, 403, { error: 'مش مشوارك' });
  if (r.status !== 'completed') return send(res, 409, { error: 'المشوار لسه مخلصش' });
  if (r.clientStars) return send(res, 409, { error: 'قيّمت العميل قبل كده' });
  const b = await readBody(req);
  const stars = num(b.stars);
  if (!stars || stars < 1 || stars > 5) return send(res, 400, { error: 'اختار من ١ لـ٥ نجوم' });
  r.clientStars = Math.round(stars);
  r.clientComment = clean(b.comment, 200);
  saveNow();
  send(res, 200, { request: viewRequest(r, u) });
});

/* ---------- الشات ---------- */
const CHAT_MAX = 60;
const MSG_MAX_TEXT = 600;
const MSG_MAX_AUDIO = 400000;
const CHAT_OPEN = ['accepted', 'on_way', 'arrived', 'completed'];

function chatParty(r, u) {
  if (u.isAdmin) return true;
  return u.id === r.clientId || u.id === r.driverId;
}
function viewMsg(m, viewerId) {
  return {
    id: m.id, from: m.from, at: m.at, text: m.text || '', audio: m.audio || '',
    mine: m.from === (viewerId === undefined ? '' : m.from) ? undefined : undefined,
    readAt: m.readAt || null
  };
}
route('GET', /^\/api\/requests\/([a-z0-9]+)\/chat$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (!chatParty(r, u)) return send(res, 403, { error: 'مش طلبك' });
  const since = Number(ctx.query.get('since') || 0);
  const all = (r.messages || []).filter(x => x.id > since);
  const role = u.id === r.clientId ? 'client' : u.id === r.driverId ? 'driver' : 'admin';
  send(res, 200, {
    role, status: r.status,
    open: CHAT_OPEN.includes(r.status) && r.status !== 'completed',
    readOnly: r.status === 'completed',
    messages: all.map(x => ({ id: x.id, from: x.from, at: x.at, text: x.text || '', audio: x.audio || '', readAt: x.readAt || null })),
    canSend: CHAT_OPEN.includes(r.status) && r.status !== 'completed',
    peerName: role === 'client' ? (r.driverName || '') : (r.clientName || '')
  });
});
route('POST', /^\/api\/requests\/([a-z0-9]+)\/chat$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.clientId && u.id !== r.driverId) return send(res, 403, { error: 'مش طلبك' });
  if (r.status === 'pending') return send(res, 409, { error: 'الشات بيفتح بعد ما السائق يقبل الطلب' });
  if (!CHAT_OPEN.includes(r.status) || r.status === 'completed') return send(res, 409, { error: 'الشات مقفول بعد إغلاق الطلب' });
  const b = await readBody(req);
  const text = clean(b.text, MSG_MAX_TEXT);
  const audio = typeof b.audio === 'string' ? b.audio : '';
  if (!text && !audio) return send(res, 400, { error: 'اكتب رسالة أو سجّل صوت' });
  if (audio && (!audio.startsWith('data:audio/') || audio.length > MSG_MAX_AUDIO)) return send(res, 400, { error: 'الرسالة الصوتية كبيرة، سجل مقطع أقصر' });
  r.messages = r.messages || [];
  const msg = { id: (r.msgSeq = (r.msgSeq || 0) + 1), from: u.id === r.clientId ? 'client' : 'driver', at: Date.now(), text, audio, readAt: null };
  r.messages.push(msg);
  if (r.messages.length > CHAT_MAX) r.messages = r.messages.slice(-CHAT_MAX);
  saveNow();
  const peerId = msg.from === 'client' ? r.driverId : r.clientId;
  const senderName = msg.from === 'client' ? (r.clientName || 'العميل') : (r.driverName || 'السائق');
  if (peerId) pushTo(peerId, { title: 'رسالة من ' + senderName, body: msg.text ? msg.text.slice(0, 80) : 'رسالة صوتية', url: '/', tag: 'chat-' + r.id });
  send(res, 200, { message: { id: msg.id, from: msg.from, at: msg.at, text: msg.text, audio: msg.audio, readAt: null } });
});
route('POST', /^\/api\/requests\/([a-z0-9]+)\/chat\/read$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (!chatParty(r, u)) return send(res, 403, { error: 'مش طلبك' });
  const me = u.id === r.clientId ? 'client' : 'driver';
  let changed = false;
  (r.messages || []).forEach(x => { if (x.from !== me && !x.readAt) { x.readAt = Date.now(); changed = true; } });
  if (changed) saveNow();
  send(res, 200, { ok: true });
});

function shareExpired(r) {
  if (!r.share) return true;
  const now = Date.now();
  if (!r.shareAt || now - r.shareAt > SHARE_MAX_MS) return true;
  if (!['accepted', 'on_way', 'arrived'].includes(r.status)) {
    if (r.closedAt && now - r.closedAt > SHARE_GRACE_MS) return true;
  }
  return false;
}
route('POST', /^\/api\/requests\/([a-z0-9]+)\/share$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.clientId && !u.isAdmin) return send(res, 403, { error: 'مش طلبك' });
  if (!['accepted', 'on_way', 'arrived'].includes(r.status)) return send(res, 409, { error: 'المشاركة بتبدأ بعد قبول السائق' });
  if (!r.share || shareExpired(r)) { r.share = crypto.randomBytes(9).toString('hex'); r.shareAt = Date.now(); saveNow(); }
  send(res, 200, { token: r.share, path: '/track?t=' + r.share, expiresAt: r.shareAt + SHARE_MAX_MS });
});
route('DELETE', /^\/api\/requests\/([a-z0-9]+)\/share$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.clientId && !u.isAdmin) return send(res, 403, { error: 'مش طلبك' });
  r.share = null; r.shareAt = null;
  saveNow();
  send(res, 200, { ok: true });
});
route('GET', /^\/api\/track\/([a-f0-9]{10,})$/, async (req, res, ctx, m) => {
  const r = db.requests.find(x => x.share === m[1]);
  if (!r) return send(res, 404, { error: 'لينك المشاركة مش صحيح أو انتهى' });
  if (shareExpired(r)) return send(res, 200, { closed: true, expired: true, status: r.status, kind: r.kind });
  if (!['accepted', 'on_way', 'arrived'].includes(r.status)) {
    return send(res, 200, { closed: true, status: r.status, kind: r.kind, dest: r.dest || r.address || '' });
  }
  const d = db.users.find(x => x.id === r.driverId);
  send(res, 200, {
    closed: false, status: r.status, kind: r.kind, dest: r.dest || r.address || '',
    driverName: d ? d.name : '', car: d ? (d.car || '') : '',
    rating: d ? driverStats(d.id).rating : null,
    lat: d && hasPos(d) ? Math.round(d.lat * 1000) / 1000 : null,
    lng: d && hasPos(d) ? Math.round(d.lng * 1000) / 1000 : null,
    locAt: d ? (d.locAt || 0) : 0, updatedAt: Date.now()
  });
});

/* ---------- admin ---------- */
function adminOnly(ctx, res) {
  if (!ctx.user || !ctx.user.isAdmin) { send(res, 403, { error: 'للإدارة بس' }); return false; }
  return true;
}
route('GET', /^\/api\/admin\/overview$/, async (req, res, ctx) => {
  if (!adminOnly(ctx, res)) return;
  send(res, 200, adminOverview(ctx.user));
});
route('POST', /^\/api\/admin\/user$/, async (req, res, ctx) => {
  if (!adminOnly(ctx, res)) return;
  const b = await readBody(req);
  const u = db.users.find(x => x.id === clean(b.userId, 20));
  if (!u) return send(res, 404, { error: 'مستخدم مش موجود' });
  if (u.id === ctx.user.id) return send(res, 400, { error: 'مش هتعمل كده في حسابك' });
  const action = clean(b.action, 20);
  if (action === 'approve' || action === 'unblock') u.status = 'active';
  else if (action === 'block') { u.status = 'blocked'; u.online = false; }
  else if (action === 'delete') { db.users = db.users.filter(x => x.id !== u.id); }
  else if (action === 'reset') {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let temp = '';
    for (let i = 0; i < 8; i++) temp += chars[crypto.randomInt(chars.length)];
    u.salt = crypto.randomBytes(16).toString('hex');
    u.pinHash = hashPin(temp, u.salt);
    for (const t of Object.keys(db.sessions)) { const v = db.sessions[t]; if ((typeof v === 'string' ? v : v && v.id) === u.id) delete db.sessions[t]; }
    (db.resets || []).forEach(r => { if (r.userId === u.id) r.status = 'done'; });
    saveNow();
    return send(res, 200, { ok: true, temp });
  }
  else return send(res, 400, { error: 'إجراء غلط' });
  saveNow();
  send(res, 200, { ok: true });
});
route('GET', /^\/api\/admin\/backup$/, async (req, res, ctx) => {
  if (!adminOnly(ctx, res)) return;
  let dump = db;
  if (!isOwner(ctx.user)) {
    dump = JSON.parse(JSON.stringify(db));
    dump.users = (dump.users || []).map(u => Object.assign({}, u, { phone: maskPhone(u.phone) }));
    dump.resets = (dump.resets || []).map(r => Object.assign({}, r, { phone: maskPhone(r.phone) }));
    dump.support = (dump.support || []).map(m => Object.assign({}, m, { phone: maskPhone(m.phone) }));
  }
  const body = Buffer.from(JSON.stringify(dump, null, 1), 'utf8');
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-disposition': 'attachment; filename="meshwar-backup.json"', 'content-length': body.length });
  res.end(body);
});

/* ---------- الدفتر: سجل وحسابات لكل طرف ---------- */
function moneyOf(r) {
  const total = Number(r.amount) || 0;
  const purchase = Number(r.approvedAmount) || 0;
  return { total, purchase, fee: r.kind === 'order' ? Math.max(0, total - purchase) : total };
}
function agg(rows) {
  return rows.reduce((a, r) => {
    const m = moneyOf(r);
    a.count++; a.money += m.total; a.purchase += m.purchase; a.fee += m.fee;
    return a;
  }, { count: 0, money: 0, purchase: 0, fee: 0 });
}
function partyName(r, side) {
  const id = side === 'driver' ? r.driverId : r.clientId;
  const u = db.users.find(x => x.id === id);
  return u ? u.name : '';
}
route('GET', /^\/api\/ledger$/, async (req, res, ctx) => {
  const u = ctx.user;
  const now = new Date();
  const day0 = new Date(now); day0.setHours(0, 0, 0, 0);
  const week0 = new Date(day0); week0.setDate(week0.getDate() - ((week0.getDay() + 1) % 7)); // الأسبوع بيبدأ السبت
  const month0 = new Date(day0.getFullYear(), day0.getMonth(), 1);
  const done = db.requests.filter(r => r.status === 'completed' && (u.isAdmin || r.clientId === u.id || r.driverId === u.id));
  const after = t => done.filter(r => (r.closedAt || r.createdAt) >= t.getTime());
  const side = u.role === 'driver' ? 'driver' : 'client';
  const items = done.slice().sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0)).slice(0, 40).map(r => {
    const m = moneyOf(r);
    return {
      id: r.id, at: r.closedAt || r.createdAt, kind: r.kind,
      label: r.kind === 'order' ? (r.items || 'طلب شراء') : (r.dest || 'مشوار'),
      other: u.isAdmin ? (partyName(r, 'client') + ' / ' + partyName(r, 'driver')) : partyName(r, side === 'driver' ? 'client' : 'driver'),
      total: m.total, purchase: m.purchase, fee: m.fee,
      auto: !!r.approvedAuto
    };
  });
  const out = {
    role: u.role, isAdmin: !!u.isAdmin, delivery: FARE,
    today: agg(after(day0)), week: agg(after(week0)), month: agg(after(month0)), all: agg(done),
    items
  };
  if (u.isAdmin) {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d0 = new Date(day0); d0.setDate(d0.getDate() - i);
      const d1 = new Date(d0); d1.setDate(d1.getDate() + 1);
      const sel = done.filter(r => (r.closedAt || 0) >= d0.getTime() && (r.closedAt || 0) < d1.getTime());
      days.push({ at: d0.getTime(), count: sel.length, money: sel.reduce((s, r) => s + (Number(r.amount) || 0), 0) });
    }
    out.days = days;
    out.drivers = db.users.filter(x => x.role === 'driver').map(d => {
      const own = done.filter(r => r.driverId === d.id);
      const a = agg(own);
      return {
        id: d.id, name: d.name, car: d.car || '', status: d.status,
        trips: a.count, total: a.money, fee: a.fee, purchase: a.purchase,
        today: agg(own.filter(r => (r.closedAt || 0) >= day0.getTime())).money,
        month: agg(own.filter(r => (r.closedAt || 0) >= month0.getTime())).money
      };
    }).sort((a, b) => b.month - a.month);
    out.clients = db.users.filter(x => x.role === 'client').map(c => {
      const own = done.filter(r => r.clientId === c.id);
      const a = agg(own);
      return { id: c.id, name: c.name, orders: a.count, spent: a.money, today: agg(own.filter(r => (r.closedAt || 0) >= day0.getTime())).money };
    }).sort((a, b) => b.spent - a.spent).slice(0, 30);
  }
  send(res, 200, out);
});

/* ---------- صفحة المؤسس: رسالة داخل البرنامج ---------- */
route('POST', /^\/api\/founder\/message$/, async (req, res, ctx) => {
  const u = ctx.user;
  const b = await readBody(req);
  const text = clean(b.text, 600);
  if (text.length < 5) return send(res, 400, { error: 'اكتب رسالتك الأول' });
  db.support = db.support || [];
  const recent = db.support.filter(m => m.userId === u.id && Date.now() - m.at < 60 * 60 * 1000);
  if (recent.length >= 5) return send(res, 429, { error: 'بعتت رسائل كتير، استنى شوية وجرب تاني' });
  const msg = { id: nextId('s'), at: Date.now(), userId: u.id, name: u.name, phone: u.phone, role: u.role, text, status: 'new' };
  db.support.push(msg);
  if (db.support.length > 400) db.support = db.support.slice(-300);
  saveNow();
  db.users.filter(x => x.isAdmin).forEach(a => pushTo(a.id, {
    title: 'رسالة للمؤسس', body: u.name + ': ' + text.slice(0, 80), url: '/', tag: 'sup-' + msg.id
  }));
  send(res, 200, { ok: true, id: msg.id });
});
route('POST', /^\/api\/admin\/support$/, async (req, res, ctx) => {
  if (!adminOnly(ctx, res)) return;
  const b = await readBody(req);
  const msg = (db.support || []).find(x => x.id === clean(b.id, 20));
  if (!msg) return send(res, 404, { error: 'الرسالة مش موجودة' });
  msg.status = clean(b.action, 10) === 'done' ? 'done' : 'new';
  saveNow();
  send(res, 200, { ok: true });
});

/* ---------- الاتصال من غير كشف الرقم ---------- */
route('POST', /^\/api\/requests\/([a-z0-9]+)\/call$/, async (req, res, ctx, m) => {
  const u = ctx.user, r = findRequest(m[1]);
  if (!r) return send(res, 404, { error: 'الطلب مش موجود' });
  if (u.id !== r.clientId && u.id !== r.driverId && !u.isAdmin) return send(res, 403, { error: 'مش طلبك' });
  let b = {};
  try { b = await readBody(req); } catch (e) { b = {}; }
  const who = clean(b.who, 10);
  let target = null;
  if (u.isAdmin) target = db.users.find(x => x.id === (who === 'driver' ? r.driverId : r.clientId));
  else if (u.id === r.clientId) target = db.users.find(x => x.id === r.driverId);
  else target = db.users.find(x => x.id === r.clientId);
  if (!target || !target.phone) return send(res, 404, { error: 'الرقم مش متاح' });
  const token = mintCallToken(target.phone);
  send(res, 200, { url: '/c/' + token, expiresIn: Math.round(CALL_TTL_MS / 1000), masked: maskPhone(target.phone) });
});
route('POST', /^\/api\/admin\/support\/call$/, async (req, res, ctx) => {
  if (!adminOnly(ctx, res)) return;
  const b = await readBody(req);
  const msg = (db.support || []).find(x => x.id === clean(b.id, 20));
  if (!msg) return send(res, 404, { error: 'الرسالة مش موجودة' });
  const u = db.users.find(x => x.id === msg.userId);
  if (!u || !u.phone) return send(res, 404, { error: 'الرقم مش متاح' });
  const token = mintCallToken(u.phone);
  send(res, 200, { url: '/c/' + token, expiresIn: Math.round(CALL_TTL_MS / 1000), masked: maskPhone(u.phone) });
});

/* ---------- router ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const pathname = url.pathname;
  if (/^\/c\/[a-f0-9]{16,}$/.test(pathname)) {
    const hit = callTokens.get(pathname.slice(3));
    if (!hit || Date.now() - hit.at > CALL_TTL_MS) {
      const body = Buffer.from('<!doctype html><meta charset="utf-8"><title>انتهى الرابط</title><body style="font-family:sans-serif;text-align:center;padding:40px">رابط الاتصال انتهى، ارجع للبرنامج ودوس اتصل تاني.', 'utf8');
      res.writeHead(410, { 'content-type': 'text/html; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-store' });
      return res.end(body);
    }
    callTokens.delete(pathname.slice(3));
    res.writeHead(302, { location: dialHref(hit.phone), 'cache-control': 'no-store' });
    return res.end();
  }
  if (pathname === '/track') {
    const html = TRACK_PAGE;
    const body = Buffer.from(html, 'utf8');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-cache' });
    return res.end(body);
  }
  if (pathname === '/manifest.webmanifest') {
    const body = Buffer.from(JSON.stringify(MANIFEST), 'utf8');
    res.writeHead(200, { 'content-type': 'application/manifest+json; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-cache' });
    return res.end(body);
  }
  if (pathname === '/healthz') return send(res, 200, { ok: true, store: storeKind, users: db.users.length, uptime: Math.round(process.uptime()) });
  if (!pathname.startsWith('/api/')) return serveStatic(res, pathname);
  const ctx = { user: auth(req), query: url.searchParams };
  for (const rt of routes) {
    if (rt.method !== req.method) continue;
    const m = pathname.match(rt.pattern);
    if (!m) continue;
    if (!/^\/api\/(register|login|forgot)$/.test(pathname) && !/^\/api\/track\//.test(pathname) && !ctx.user) return send(res, 401, { error: 'ادخل تاني من فضلك' });
    try { return await rt.handler(req, res, ctx, m); }
    catch (e) { console.error('handler error', e.message); return send(res, 400, { error: 'حصل خطأ، جرب تاني' }); }
  }
  send(res, 404, { error: 'مش موجود' });
});
initStore().then(() => {
  initPush();
  server.listen(PORT, () => console.log('meshwar qaha listening on ' + PORT + ' (store: ' + storeKind + ')'));
}).catch(e => { console.error('store init failed:', e.message); process.exit(1); });
process.on('SIGTERM', () => { saveNow(); process.exit(0); });
