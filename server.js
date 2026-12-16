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
const POS_STALE_MS = Number(process.env.POS_STALE_MS) || 15 * 60 * 1000; // بعد كده الموقع القديم مايتعرضش
const FARE = 10; // الأجرة الثابتة لكل مشوار بالجنيه
const SESSION_TTL_MS = 400 * 24 * 60 * 60 * 1000; // الجلسة بتفضل محفوظة أكتر من سنة
const SESSION_RENEW_MS = Number(process.env.SESSION_RENEW_MS) || 24 * 60 * 60 * 1000; // وبتتجدد لوحدها مع الاستخدام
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


const PAGE_CSS = `*{box-sizing:border-box}body{margin:0;font-family:'Cairo',system-ui,Tahoma,sans-serif;background:#F2F5F3;color:#0E1A16;line-height:1.9}
.bar{background:linear-gradient(180deg,#0E8A66,#0B6B4F);color:#fff;padding:18px 16px}.bar b{font-size:19px}.bar span{display:block;font-size:12.5px;color:#CFE6DC}
.wrap{max-width:720px;margin:0 auto;padding:14px}.card{background:#fff;border-radius:16px;padding:16px;margin:12px 0;box-shadow:0 8px 22px rgba(14,26,22,.07)}
h2{font-size:16px;margin:0 0 8px}h3{font-size:14px;margin:14px 0 4px}p,li{font-size:13.5px;color:#3E4C46}
ul{padding-inline-start:20px;margin:6px 0}ol{padding-inline-start:20px}
a{color:#0B6B4F;font-weight:700}.btn{display:block;text-align:center;background:linear-gradient(180deg,#0E8A66,#0B6B4F);color:#fff;text-decoration:none;font-weight:800;padding:14px;border-radius:14px;margin-top:12px}
.muted{color:#7A8A83;font-size:12px}.foot{text-align:center;font-size:12px;color:#7A8A83;padding:14px}`;

const PRIVACY_PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>سياسة الخصوصية · مشوار قها</title>
<meta name="theme-color" content="#0B6B4F"><style>${PAGE_CSS}</style></head><body>
<div class="bar"><b>مشوار قها</b><span>سياسة الخصوصية — آخر تحديث: ١٥ ديسمبر ٢٠٢٥</span></div>
<div class="wrap">
<div class="card"><h2>مين إحنا</h2><p>«مشوار قها» خدمة مشاوير وتوصيل في مدينة قها، القليوبية، مصر. صاحب الخدمة: مصطفى حبيب. للتواصل: <a href="https://wa.me/201024585571" target="_blank" rel="noopener">واتساب الدعم</a>.</p></div>
<div class="card"><h2>البيانات اللي بنجمعها</h2>
<ul>
<li><b>الاسم ورقم الموبايل</b> — عشان تعمل حساب وتدخل بيه، والسائق يقدر يوصلك.</li>
<li><b>الموقع (GPS)</b> — للسائق: عشان يظهر للعملاء القريبين ويستقبل الطلبات. للعميل: عشان نلاقي أقرب سائق. الموقع بيتبعت وقت ما الحالة شغالة بس.</li>
<li><b>بيانات الطلبات</b> — نوع الطلب، العنوان أو الوجهة، أصناف طلب الشراء، ومبلغ الفاتورة.</li>
<li><b>التقييمات</b> — تقييم السائق للعميل والعميل للسائق.</li>
<li><b>الرسائل</b> — الشات بين السائق والعميل جوّه الطلب (نص أو صوت) للتنسيق.</li>
</ul>
<h3>اللي مش بنجمعه</h3><p>مفيش دفع إلكتروني ولا بطاقات بنكية (الدفع كاش للسائق). مفيش إعلانات، ومفيش تتبع لتصفحك بره التطبيق، ومفيش بيع بيانات لأي طرف تالت.</p></div>
<div class="card"><h2>الأرقام والخصوصية</h2><p>أرقام الموبايل بتظهر مقنّعة (مثال: ٠١٠*****٤٤) لأي حد، والاتصال بيتم من زرار «اتصل» جوّه التطبيق.</p></div>
<div class="card"><h2>مدة الاحتفاظ</h2><p>بنحتفظ ببيانات حسابك وطلباتك طول ما الحساب شغّال. صور فواتير طلب الشراء بتتشال بعد ٣ أيام من إقفال الطلب. لو طلبت حذف الحساب، بنمسح بياناتك وطلباتك المرتبطة بيه.</p></div>
<div class="card"><h2>حقوقك</h2><ul><li>تعرف البيانات اللي عندنا عنك.</li><li>تصحّح اسمك أو رقمك.</li><li><b>تحذف حسابك وبياناتك</b> — من جوّه التطبيق (حسابي ← حذف حسابي) أو من <a href="/delete-account">صفحة حذف الحساب</a>.</li></ul></div>
<div class="card"><h2>الأمان</h2><p>البيانات بتتنقل مشفّرة (HTTPS)، والباسورد بيتحفظ مشفّر ومش بنشوفه. الوصول لبيانات الإدارة مقصور على صاحب الخدمة.</p></div>
<div class="card"><h2>الأطفال</h2><p>الخدمة مش موجهة لأقل من ١٨ سنة، ومابنسمحش بتسجيل حسابات أطفال.</p></div>
<div class="foot">مشوار قها · قها، القليوبية · <a href="/">رجوع للتطبيق</a></div></div></body></html>`;

const DELETE_PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>حذف الحساب · مشوار قها</title>
<meta name="theme-color" content="#0B6B4F"><style>${PAGE_CSS}</style></head><body>
<div class="bar"><b>حذف الحساب</b><span>مشوار قها</span></div>
<div class="wrap">
<div class="card"><h2>تحذف حسابك إزاي</h2>
<ol>
<li><b>من جوّه التطبيق (أسرع):</b> افتح «حسابي» ← «حذف حسابي» ← «ابعت طلب الحذف». الطلب بيوصل للإدارة على طول.</li>
<li><b>من غير ما تفتح التطبيق:</b> ابعت رسالة واتساب من نفس رقمك المسجل مكتوب فيها «أطلب حذف حسابي».</li>
</ol>
<a class="btn" href="https://wa.me/201024585571?text=%D8%A3%D8%B7%D9%84%D8%A8%20%D8%AD%D8%B0%D9%81%20%D8%AD%D8%B3%D8%A7%D8%A8%D9%8A%20%D9%85%D9%86%20%D9%85%D8%B4%D9%88%D8%A7%D8%B1%20%D9%82%D9%87%D8%A7" target="_blank" rel="noopener">اطلب الحذف على واتساب</a></div>
<div class="card"><h2>إيه اللي بيتمسح</h2>
<ul><li>حسابك: الاسم، رقم الموبايل، والباسورد المشفّر.</li>
<li>طلباتك السابقة وتفاصيلها (العناوين، الأصناف، المبالغ، التقييمات، والرسائل).</li>
<li>صور فواتير طلب الشراء المرتبطة بطلباتك.</li>
<li>موقعك المحفوظ، واشتراكات الإشعارات.</li></ul>
<p>مش بنحتفظ ببياناتك بعد الحذف إلا لو القانون بيلزمنا (مثلًا سجل مالي)، وبنمسحها خلال ٣٠ يوم من تأكيد الطلب.</p></div>
<div class="card"><h2>مدة التنفيذ</h2><p>بنأكد الطلب وبننفّذه خلال ٧ أيام عمل كحد أقصى، وبعدها حسابك بيتقفل ومش هتقدر تدخل بيه تاني.</p></div>
<div class="foot">مشوار قها · قها، القليوبية · <a href="/">رجوع للتطبيق</a></div></div></body></html>`;

/* ---------- أيقونات التطبيق (مدمجة عشان الرفع نصي بس) ---------- */
const ICON_ASSETS = {
  '/icon-192.png': 'data:image/png;base64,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',
  '/icon-512.png': 'data:image/png;base64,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',
  '/icon-maskable-512.png': 'data:image/png;base64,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',
  '/icon-144.png': 'data:image/png;base64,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',
  '/apple-touch-icon.png': 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAALQAAAC0CAMAAAAKE/YAAAAAwFBMVEX////9/v77/f33+/rz+ffr9fLj8e3V6uPA4Ne329Gq1cmczsCVybqTy7uGw7FzuqZtt6FjsZparZVPqI4/oIQ1m30sl3ghkHAbjm0VjGoRiGYOimYOiWYOiWUOiGUOiGQOh2QOh2MOhmMOhWMOhWINiWUNiGUNiGQNh2QNh2MNhmMNhWMNhWIOhGIOhGENhGINhGEOg2ENg2ENg2AOgmEOgmANgmAOgWAOgV8NgWANgV8OgF8NgF8NgF4Nf14Mf17UwiR6AAAEpElEQVR42tVYC1PiSBj8dB8oKs/wJiHE7IkcGERFySXe//9X15nM7rErIO9Mz1edRqus6m57JgkiR1/fL64KxVK5UrVq9WbH7qRrHz6m2rPvlzclq9E5+DqW4G/5otXqdLqYJJvD8nEEl2qdY64jJFzr/FB5dI/Gh1V8VU3+g0fH4RR/zVfbyOEUcyDFX/KVlt4l3ePzIRSfX5ab6Fuawin4AJovql34PyX2voFcWnbn1LNnMfK1rn362Wv33dTTjp0ae2i+rNtwnQV2f3ar4K872WDXZhRadnZrx1Ou3v2BHZEVdnrEKNvZrh2Oueum3XXg9y87K95+A1p25mvrc65hO/CaLbY8NIq27diZY7tq1ODTzh7baM43HduI2eLNpGzf4S9MwMaac/XUpeNkzxufGi147AF3BvCmdW47ymO6subNNN842qcZ2OiVqtiDPYOwyR2ljB45aZvM4A2OumrPMWw2uAv2nDsHXXLM4U9zrhmX86dJf6neOQM4TMYc/uTcqMBXT/szh9eLLia+esqjSbxWc0H7Mw3rNF8NHDNn3TNSG7ZcE7Hmu42WM+i5wMA4Xn1TacIVxnXN45WHndVLvQ0M5JUHh6s8pcs0XlXotvZm5Kz4tq7hmryWF7p6rz2ZycvfrlyXLulc24Ung7HsEbqu7Ay0LQN52aOde2/4LC2HS9dp694dumbj43dJ97BiOD7swga8mD4fd2Hf9UzHh1045Eva6veHrgcYzX/sQoac/0j6vNH3+p6XeDKafw/a5Uv6rD704CPxYjb/9p3BkDBpy9NeTMfie6E7RNcZsCC6SpKzt9DpXPIzx/wvuqx9DM3nxacOb+Rx4Jfo0tCj6/R5Ax5Y5teNhWYXLnS6POJL+msLn2+9v9EZAv75fOcRJl3F59sRnFCw/mq3TZj0tefDBw1S0bURX9I59IRp0nbcpj1ngRJdGd36Pn7ySVi90Da52qFuLjl/xDWq0gEyZ4KqNGHSZ40A+pmgTmnCpK997YGG1SkNHo0AFk5OaT8gG7y0uGyaA+zDwJ/4XMCblh8EARdEChOfbUTK44BtRCxoH3NBpDkOggkX5Nt4QjdyMQn0Zx6WK/CUDDjxxpMJGaQA7WwjJWh/0B5YGPcWwqTLU+hHuydELFXGpK0ptJNB6g/QTgap4zolgzQepnQj7Wm6HolYnh6hHWBiSbVzAUlD++PTIxMLW5+TJTMoZ0Pa6SfdFxJG0nyTdPqJDaRJz6B+hq4QMW3SdMOZ9AzK2cCaNN+S2YvWT8SkST8rD89MTNvpZ/AzE7MmPX9hA2fS4Wz+EkI9E8tsDulkkPCFb5Kk6QadhnYyyBzNZgNnp+ch33B2OtTqmTjp9Bx4ZWJJtXNBcH1lg6Taw5CJJXyN5myQkHBJFEavUQj9RCxhpOUTcZJ0GL2pKw2Luobp71g4SfotTj3QsEo60umzMJKGfjJIoj9SHnhY4jBWXWFiiQhXknQEhEycJB1rAzQs0P+mPBCxKP1kSJKmGyHUHMt7lEz8DxNLjE8x1DOxTpprkDQmVlcaJk6abH4mHTMxkn5/Z4P8G6f6mVjeCZcQ7sOYMun/AOlrafLZ3zCEAAAAAElFTkSuQmCC',
  '/favicon.svg': 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA0OCA0OCI+PHJlY3Qgd2lkdGg9IjQ4IiBoZWlnaHQ9IjQ4IiByeD0iMTQiIGZpbGw9IiMwQjZCNEYiLz48cGF0aCBkPSJNMTMgMzAuNWMwLTEuNCAxLjEtMi41IDIuNS0yLjVoMTdjMS40IDAgMi41IDEuMSAyLjUgMi41djJjMCAuOC0uNyAxLjUtMS41IDEuNWgtMS4yYTIuOCAyLjggMCAwIDEtNS42IDBoLTYuNGEyLjggMi44IDAgMCAxLTUuNiAwSDE0LjVjLS44IDAtMS41LS43LTEuNS0xLjV2LTJaIiBmaWxsPSIjZmZmIi8+PHBhdGggZD0iTTE1LjUgMjUuNmwxLjktNS4yQTMgMyAwIDAgMSAyMC4yIDE4aDcuNmEzIDMgMCAwIDEgMi44IDIuNGwxLjkgNS4yIiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iMi40IiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L3N2Zz4K',
};
function serveIcon(res, pathname) {
  const data = ICON_ASSETS[pathname];
  if (!data) return false;
  const i = data.indexOf(',');
  const mime = data.slice(5, data.indexOf(';'));
  const buf = Buffer.from(data.slice(i + 1), 'base64');
  res.writeHead(200, { 'content-type': mime, 'content-length': buf.length, 'cache-control': 'public, max-age=86400' });
  res.end(buf);
  return true;
}

/* ---------- Digital Asset Links (عشان تطبيق أندرويد يفتح من غير شريط المتصفح) ---------- */
const ANDROID_PACKAGE = 'com.meshwarqaha.app';
const ANDROID_SHA256 = ['42:81:D2:86:30:92:33:ED:2E:94:08:2E:0E:48:39:BA:F2:B8:09:11:AC:99:75:2C:4C:7D:10:99:28:A6:62:ED'];
function assetLinks() {
  return JSON.stringify([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: ANDROID_PACKAGE, sha256_cert_fingerprints: ANDROID_SHA256 }
  }]);
}

const MANIFEST = {
  id: "/?src=pwa",
  name: "مشوار قها — توصيل وطلبات",
  short_name: "مشوار قها",
  description: "سواقين وطلبات قها على الخريطة: مشوار ب١٠ جنيه أو طلب شراء يوصلك.",
  start_url: "/?src=pwa",
  scope: "/",
  display: "standalone",
  display_override: ["standalone"],
  orientation: "portrait",
  background_color: "#0B6B4F",
  theme_color: "#0B6B4F",
  lang: "ar",
  dir: "rtl",
  categories: ["travel", "shopping", "business"],
  prefer_related_applications: false,
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }
  ],
  shortcuts: [
    { name: "اطلب مشوار", short_name: "مشوار", url: "/?src=shortcut&do=ride", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    { name: "اطلب طلب شراء", short_name: "طلب شراء", url: "/?src=shortcut&do=order", icons: [{ src: "/icon-192.png", sizes: "192x192" }] }
  ]
};
const STATIC_FILES = new Set(['/index.html', '/app.js', '/style.css', '/manifest.webmanifest', '/favicon.svg', '/sw.js',
  '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/icon-144.png', '/apple-touch-icon.png']);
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
  if (Date.now() - at > SESSION_RENEW_MS) {
    v.at = Date.now();
    save();
    req._renewCookie = token; // هنبعت كوكي جديد مع الرد عشان الجلسة تفضل مفتوحة
  }
  if (Date.now() - (v.seen || 0) > 60000) { v.seen = Date.now(); save(); }
  return db.users.find(u => u.id === id) || null;
}
function sessionId(v) { return typeof v === 'string' ? v : (v && v.id) || ''; }
function startSession(user, req) {
  const token = newToken();
  db.sessions[token] = {
    id: user.id, at: Date.now(), seen: Date.now(),
    ua: String((req && req.headers && req.headers['user-agent']) || '').slice(0, 200)
  };
  // كل مستخدم: بنسيب آخر ٨ جلسات بس (الأجهزة القديمة بتتقفل، الحالية لأ)
  const mine = Object.keys(db.sessions).filter(k => sessionId(db.sessions[k]) === user.id)
    .sort((a, b) => (db.sessions[b].at || 0) - (db.sessions[a].at || 0));
  mine.slice(8).forEach(k => { delete db.sessions[k]; });
  // وكمان بنشيل الجلسات اللي عدّت السنة، مش اللي شغالة
  const now = Date.now();
  for (const k of Object.keys(db.sessions)) {
    const v = db.sessions[k];
    const at = typeof v === 'string' ? 0 : v.at;
    if (!at || now - at > SESSION_TTL_MS) delete db.sessions[k];
  }
  return token;
}
const isOwner = u => !!u && u.phone === OWNER_PHONE;
const hasPos = u => u.lat != null && u.lng != null;
const locFresh = u => hasPos(u) && (Date.now() - (u.locAt || 0)) < DRIVER_FRESH_MS;
/* السائق المتاح = اللي هو فتح حالته بنفسه. قفل التطبيق مش بيقفله. */
const onlineDrivers = () => db.users.filter(u => u.role === 'driver' && u.status === 'active' && u.online);
const activeDrivers = () => onlineDrivers().filter(u => (u.driverStatus || 'free') !== 'break');
const isLive = d => hasPos(d) && (Date.now() - (d.locAt || 0)) < DRIVER_FRESH_MS;
function driverState(d) {
  if (!d.online) return 'offline';
  const st = d.driverStatus || 'free';
  if (st === 'busy') return 'busy';
  if (st === 'break') return 'break';
  return 'free';
}
const freeDrivers = () => activeDrivers().filter(u => (u.driverStatus || 'free') === 'free');
function nearestFree(lat, lng) {
  const now = Date.now();
  const fresh = [], old = [];
  for (const u of freeDrivers()) {
    if (!hasPos(u)) continue;
    if (now - (u.locAt || 0) <= POS_STALE_MS) fresh.push({ u, d: distanceM(lat, lng, u.lat, u.lng) });
    else old.push({ u, d: null });
  }
  fresh.sort((a, b) => a.d - b.d);
  // الطازة الأول حسب القرب، واللي موقعه قديم بيتبعتله برضه عشان الطلب ما يعلقش
  return fresh.filter(x => x.d <= OFFER_RADIUS_M).concat(old).slice(0, MAX_TARGETS);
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
  const extra = {};
  if (res.req && res.req._renewCookie && !(headers && headers['set-cookie'])) {
    extra['set-cookie'] = sessionCookie(res.req, res.req._renewCookie, Math.round(SESSION_TTL_MS / 1000));
  }
  res.writeHead(code, Object.assign({
    ...extra,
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
  const token = startSession(user, req);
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
  const token = startSession(user, req);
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

route('POST', /^\/api\/me\/delete$/, async (req, res, ctx) => {
  const u = ctx.user;
  db.deletions = db.deletions || [];
  if (db.deletions.some(d => d.userId === u.id && d.status === 'open')) return send(res, 200, { ok: true, already: true });
  const row = { id: nextId('d'), at: Date.now(), userId: u.id, name: u.name, role: u.role, status: 'open' };
  db.deletions.push(row);
  if (db.deletions.length > 200) db.deletions = db.deletions.slice(-150);
  saveNow();
  db.users.filter(x => x.isAdmin).forEach(a => pushTo(a.id, { title: 'طلب حذف حساب', body: u.name + ' طلب حذف حسابه', url: '/', tag: 'del-' + row.id }));
  send(res, 200, { ok: true, id: row.id });
});
route('POST', /^\/api\/me\/password$/,  async (req, res, ctx) => {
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
function reqToken(req) {
  const m = (req.headers.authorization || '').match(/^Bearer\s+([a-f0-9]{32,})$/i);
  if (m) return m[1];
  return readCookie(req, SESSION_COOKIE);
}
const sidOf = t => crypto.createHash('sha256').update(String(t)).digest('hex').slice(0, 12);
function deviceLabel(ua) {
  const s = String(ua || '');
  if (!s) return 'جهاز مش معروف';
  const os = /iPhone/i.test(s) ? 'آيفون' : /iPad/i.test(s) ? 'آيباد' : /Android/i.test(s) ? 'أندرويد'
    : /Windows/i.test(s) ? 'كمبيوتر ويندوز' : /Macintosh|Mac OS/i.test(s) ? 'ماك' : /Linux/i.test(s) ? 'لينكس' : 'جهاز';
  const br = /Edg\//i.test(s) ? 'إيدج' : /OPR\/|Opera/i.test(s) ? 'أوبرا' : /Chrome\/|CriOS/i.test(s) ? 'كروم'
    : /Firefox\/|FxiOS/i.test(s) ? 'فايرفوكس' : /Safari\//i.test(s) ? 'سفاري' : 'المتصفح';
  return os + ' · ' + br;
}
function mySessions(u, current) {
  return Object.keys(db.sessions).filter(t => sessionId(db.sessions[t]) === u.id).map(t => {
    const v = db.sessions[t];
    return { sid: sidOf(t), device: deviceLabel(v.ua), current: t === current, at: v.at || 0, seen: v.seen || v.at || 0 };
  }).sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || b.seen - a.seen);
}
route('GET', /^\/api\/sessions$/, async (req, res) => {
  const u = auth(req);
  if (!u) return send(res, 401, { error: 'ادخل تاني' });
  send(res, 200, { sessions: mySessions(u, reqToken(req)) });
});
route('POST', /^\/api\/sessions\/revoke$/, async (req, res) => {
  const u = auth(req);
  if (!u) return send(res, 401, { error: 'ادخل تاني' });
  const b = await readBody(req);
  const want = String(b.sid || '');
  if (!want) return send(res, 400, { error: 'اختار الجهاز' });
  const cur = reqToken(req);
  let killed = 0, killedCurrent = false;
  for (const t of Object.keys(db.sessions)) {
    if (sessionId(db.sessions[t]) !== u.id) continue;
    if (sidOf(t) !== want) continue;
    delete db.sessions[t]; killed++;
    if (t === cur) killedCurrent = true;
  }
  save();
  const headers = killedCurrent ? { 'set-cookie': SESSION_COOKIE + '=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' } : {};
  send(res, 200, { ok: true, killed, current: killedCurrent }, headers);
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
    const stale = !viewer.isAdmin && (now - (d.locAt || 0)) > POS_STALE_MS;
    return {
      id: d.id, name: d.name, car: d.car || '', area: d.area || '',
      status: driverState(d), lastSeen: d.locAt || 0, online: !!d.online, live: isLive(d), stale,
      lat: stale ? null : (viewer.isAdmin ? d.lat : Math.round(d.lat * 1000) / 1000),
      lng: stale ? null : (viewer.isAdmin ? d.lng : Math.round(d.lng * 1000) / 1000),
      fresh: now - (d.locAt || 0) < 3 * 60 * 1000,
      trips: viewer.isAdmin ? st.trips : undefined, rating: st.rating,
      dist: (!stale && lat != null && lng != null) ? distanceM(lat, lng, d.lat, d.lng) : null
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
      locAt: u.locAt || 0, stats: driverStats(u.id), live: isLive(u), available: !!u.online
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
          targets: (r.targets || []).length,
          targetDrivers: (r.targets || []).map(tid => {
            const d = db.users.find(x => x.id === tid);
            if (!d) return null;
            return { id: d.id, name: d.name, phone: full ? d.phone : '', live: isLive(d), lastSeen: d.locAt || 0 };
          }).filter(Boolean)
        };
      }),
    deletions: (db.deletions || []).filter(d => d.status === 'open'),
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
  if (action === 'to-driver') {
    if (u.role === 'driver') return send(res, 400, { error: 'الحساب سائق بالفعل' });
    u.role = 'driver';
    u.status = 'active';
    u.driverStatus = 'free';
    u.online = false;
    if (!u.car) u.car = '';
    saveNow();
    pushTo(u.id, { title: 'حسابك بقى سائق', body: 'افتح التطبيق وشغّل حالتك عشان يوصلك طلبات', url: '/', tag: 'role-' + u.id });
    return send(res, 200, { ok: true, user: publicUser(u, true) });
  }
  if (action === 'to-client') {
    if (u.role === 'client') return send(res, 400, { error: 'الحساب عميل بالفعل' });
    u.role = 'client';
    u.status = 'active';
    u.online = false;
    u.driverStatus = 'free';
    saveNow();
    return send(res, 200, { ok: true, user: publicUser(u, true) });
  }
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
  if (pathname === '/.well-known/assetlinks.json') {
    const body = Buffer.from(assetLinks(), 'utf8');
    res.writeHead(200, { 'content-type': 'application/json', 'content-length': body.length, 'cache-control': 'no-cache' });
    return res.end(body);
  }
  if (pathname === '/privacy' || pathname === '/delete-account') {
    const body = Buffer.from(pathname === '/privacy' ? PRIVACY_PAGE : DELETE_PAGE, 'utf8');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': body.length, 'cache-control': 'no-cache' });
    return res.end(body);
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
  if (!pathname.startsWith('/api/')) { if (serveIcon(res, pathname)) return; return serveStatic(res, pathname); }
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
