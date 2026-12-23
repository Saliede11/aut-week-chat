// Self-contained RTL Persian Admin Panel served at GET /admin (authenticated by ADMIN_KEY in sessionStorage)
export const ADMIN_HTML = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>پنل مدیریت PolyCobs</title>
<style>
@import url('https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css');
:root{--bg:#0a0b10;--s1:#151620;--s2:#1c1e2b;--s3:#232638;--ink:#f2f4fb;--mut:#8e95ad;--line:#282b3d;--acc:#a78bfa;--acc2:#7c5cfa;--ok:#34d399;--bad:#fb7185;--warn:#fbbf24;--tg:#182533;--tg2:#2b5278;--tgbtn:rgba(43,82,120,.38);--tgq:rgba(167,139,250,.11)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:'Vazirmatn',system-ui,Tahoma,sans-serif;font-size:14px;line-height:1.65}
.wrap{max-width:1160px;margin:0 auto;padding:18px 16px 56px;display:flex;flex-direction:column;gap:14px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--line)}
h1{margin:0;font-size:20px;font-weight:800;display:flex;align-items:center;gap:8px}
.dot{width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 10px var(--ok)}
.card{background:var(--s1);border:1px solid var(--line);border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:12px}
.card h2{margin:0;font-size:15.5px;font-weight:700}
.grid4{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}
.stat{background:var(--s2);border:1px solid var(--line);border-radius:14px;padding:11px 13px}
.stat small{display:block;font-size:11.5px;color:var(--mut)}
.stat strong{display:block;font-size:22px;font-weight:800;color:var(--acc);font-variant-numeric:tabular-nums}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
input,textarea,select,button{font-family:inherit;font-size:13px}
input,textarea,select{background:var(--s2);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:8px 12px;width:100%;min-width:0}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--acc2)}
.btn{border:0;border-radius:999px;background:var(--acc);color:#120e24;font-weight:700;padding:8px 16px;min-height:38px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;transition:opacity .15s,transform .1s}
.btn:active{transform:scale(.98)}
.btn.sec{background:var(--s2);color:var(--ink);border:1px solid var(--line)}
.btn.bad{background:#3d1620;color:var(--bad);border:1px solid #6b2234}
.btn.ok{background:#0b2d20;color:var(--ok);border:1px solid #185c42}
.btn.sm{min-height:30px;padding:4px 11px;font-size:12px}
.btn:disabled{opacity:.5;cursor:default}
.tabs{display:flex;gap:6px;flex-wrap:wrap}
.tabs button{border:1px solid var(--line);background:var(--s1);color:var(--mut);border-radius:999px;padding:6px 14px;cursor:pointer;font-weight:600}
.tabs button.on{background:#27214a;border-color:#6e58d6;color:var(--acc)}
.list{display:flex;flex-direction:column;gap:8px}
.item{background:var(--s2);border:1px solid var(--line);border-radius:14px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}
.item-top{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:12px;color:var(--mut)}
.pill{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11px;font-weight:700;background:#27214a;color:var(--acc)}
.pill.bad{background:#3d1620;color:var(--bad)}.pill.ok{background:#0b2d20;color:var(--ok)}.pill.warn{background:#38290b;color:var(--warn)}
.msg{font-size:12.5px;min-height:1.2em;color:var(--mut)}
.msg.err{color:var(--bad)}.msg.ok{color:var(--ok)}.msg.warn{color:var(--warn)}
.self-box{background:var(--s2);border:1px solid var(--line);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px}
.chips{display:flex;flex-wrap:wrap;gap:7px}
.chip{display:inline-flex;align-items:center;gap:6px;background:var(--s1);border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:12.5px;cursor:pointer;user-select:none;transition:border-color .15s,background .15s}
.chip:has(input:checked){background:#27214a;border-color:#7c5cfa;color:var(--ink)}
.chip input{width:auto;margin:0;accent-color:#a78bfa}
.studio{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(300px,.95fr);gap:14px;align-items:start}
@media(max-width:900px){.studio{grid-template-columns:1fr}}
.day-tabs{display:flex;gap:6px;flex-wrap:wrap}
.day-tab{border:1px solid var(--line);background:var(--s2);color:var(--mut);border-radius:12px;padding:5px 10px;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.day-tab.on{background:#27214a;border-color:#7c5cfa;color:var(--ink);font-weight:700}
.day-tab.off{opacity:.45;text-decoration:line-through}
.day-card{background:var(--s2);border:1px solid var(--line);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px}
.day-card.off{opacity:.52}
.meal-blk{display:flex;flex-direction:column;gap:7px;padding-top:6px;border-top:1px dashed var(--line)}
.self-row{background:var(--s1);border:1px solid var(--line);border-radius:12px;padding:9px 10px;display:flex;flex-direction:column;gap:7px}
.self-row.dim{opacity:.48}
.food-chip{display:inline-flex;align-items:center;gap:4px;background:var(--s3);border:1px solid #353954;border-radius:9px;padding:3px 7px;font-size:12px;max-width:100%}
.food-chip .ftxt{cursor:pointer;padding:0 2px}
.food-chip .ftxt:hover{color:var(--acc)}
.food-chip .fx{border:0;background:transparent;color:var(--bad);cursor:pointer;font-size:14px;line-height:1;padding:0 3px}
.food-add{display:inline-flex;gap:4px;align-items:center}
.food-add input{width:140px;padding:4px 8px;font-size:12px;border-radius:9px;background:var(--s2)}
.tg-wrap{position:sticky;top:14px;background:linear-gradient(180deg,#0f1722,#0b111a);border:1px solid #243447;border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:10px}
.tg-head{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#8fa6bd}
.tg-bubble{background:var(--tg);border-radius:16px 16px 4px 16px;padding:12px 13px;font-size:13px;line-height:1.7;color:#eef3f8;display:flex;flex-direction:column;gap:8px;box-shadow:0 6px 20px rgba(0,0,0,.35)}
.tg-quote{background:var(--tgq);border-right:3px solid #a78bfa;border-radius:6px 4px 4px 6px;padding:7px 10px;font-size:12.5px}
.tg-exp{background:var(--tgq);border-right:3px solid #60a5fa;border-radius:6px 4px 4px 6px;padding:5px 10px;font-size:12.5px}
.tg-exp summary{cursor:pointer;font-weight:700;color:#dbeafe}
.tg-kb{display:flex;flex-direction:column;gap:4px}
.tg-kbr{display:flex;gap:4px}
.tg-btn{flex:1;border:0;border-radius:8px;background:var(--tgbtn);color:#eef3f8;padding:7px 6px;font-size:11.5px;cursor:pointer;text-align:center;transition:background .15s}
.tg-btn:hover{background:rgba(66,118,168,.55)}
.tg-btn.on{background:rgba(124,92,250,.55);font-weight:700}
.tg-meta{font-size:11px;color:#7d95ad;text-align:left}
.save-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;background:var(--s2);border:1px solid var(--line);border-radius:14px;padding:10px 12px}
table{width:100%;border-collapse:collapse;font-size:12.5px}
th,td{padding:8px 6px;border-bottom:1px solid var(--line);text-align:start}
th{color:var(--mut);font-weight:600}
[hidden]{display:none!important}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1><span class="dot"></span>پنل مدیریت ربات و چت PolyCobs</h1>
    <div class="row" id="hdrAct" hidden>
      <button class="btn sec sm" id="refreshBtn" type="button">به‌روزرسانی</button>
      <button class="btn bad sm" id="logoutBtn" type="button">خروج</button>
    </div>
  </header>

  <section class="card" id="loginCard">
    <h2>ورود مدیر</h2>
    <p class="msg">کلید مدیریت (<b>ADMIN_KEY</b>) تنظیم‌شده در Cloudflare Secrets را وارد کنید.</p>
    <form id="loginForm" class="row">
      <input id="keyInp" type="password" dir="ltr" placeholder="ADMIN_KEY" autocomplete="current-password" style="flex:1">
      <button class="btn" type="submit">ورود به پنل</button>
    </form>
    <div class="msg err" id="loginErr"></div>
  </section>

  <main id="panel" hidden>
    <div class="tabs" id="nav">
      <button type="button" data-t="overview" class="on">آمار و اعلان</button>
      <button type="button" data-t="messages">مدیریت پیام‌ها</button>
      <button type="button" data-t="devices">دستگاه‌ها و مسدودسازی</button>
      <button type="button" data-t="bot">ربات و استودیوی منو</button>
    </div>

    <section id="tab-overview" class="list">
      <div class="grid4" id="statsGrid"></div>
      <div class="card">
        <h2>آدرس سرور همگام‌سازی مستقیم (برای همهٔ کاربران)</h2>
        <p class="msg">آدرس تانل یا سرور (مثلاً <code>https://xxxx-8787.inc1.devtunnels.ms</code>) را اینجا ذخیره کنید تا همهٔ کاربران خودکار و بدون تنظیم دستی به آن وصل شوند.</p>
        <form id="syncUrlForm" class="row">
          <input id="syncUrlInp" dir="ltr" type="url" placeholder="https://xxxx-8787.inc1.devtunnels.ms" style="flex:1">
          <button class="btn" id="syncUrlSaveBtn" type="submit">ذخیره برای همه</button>
          <button class="btn sec" id="syncCheckBtn" type="button">تست /health</button>
          <button class="btn bad" id="syncUrlClearBtn" type="button">حذف آدرس</button>
        </form>
        <div class="msg" id="syncUrlMsg"></div>
      </div>
      <div class="card">
        <h2>ارسال اعلان رسمی در چت</h2>
        <p class="msg">پیام با برچسب «مدیریت» در چت و نوار پیش‌نمایش صفحه هفته نمایش داده می‌شود (تا ۲۴۰ نویسه).</p>
        <form id="annForm" class="row">
          <input id="annInp" maxlength="240" placeholder="مثلاً: اطلاعیه مهم درباره ساعت سلف یا بروزرسانی برنامه..." style="flex:1">
          <button class="btn" type="submit">ارسال اعلان</button>
        </form>
        <div class="msg" id="annMsg"></div>
      </div>
      <div class="card">
        <h2>تفکیک پلتفرم و نسخه اپ</h2>
        <div id="breakdown" class="row"></div>
      </div>
    </section>

    <section id="tab-messages" class="card" hidden>
      <div class="row" style="justify-content:space-between">
        <h2>پیام‌های فعال و گزارش‌ها (۲۴ ساعت اخیر)</h2>
        <button class="btn bad sm" id="clearMsgsBtn" type="button">پاکسازی همه پیام‌ها</button>
      </div>
      <div class="msg" id="msgNotice"></div>
      <div class="list" id="msgList"></div>
    </section>

    <section id="tab-devices" class="card" hidden>
      <h2>دستگاه‌ها و اکانت‌ها (بدون ذخیره نام واقعی یا شماره دانشجویی)</h2>
      <div class="msg" id="devNotice"></div>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>شناسه</th><th>پلتفرم / سیستم‌عامل</th><th>آخرین فعالیت</th><th>وضعیت</th><th>عملیات</th></tr></thead>
          <tbody id="devBody"></tbody>
        </table>
      </div>
    </section>

    <section id="tab-bot" class="list" hidden>
      <div class="card">
        <div class="row" style="justify-content:space-between">
          <div>
            <h2>استودیوی ویرایش و ارسال منوی هفتگی (کارت شیشه‌ای تلگرام)</h2>
            <p class="msg">همهٔ روزها و سلف‌ها را قبل از ارسال ویرایش کنید و خروجی دقیق کارت شیشه‌ای تلگرام را زنده ببینید.</p>
          </div>
          <span class="pill warn" id="dirtyPill" hidden>تغییرات ذخیره‌نشده</span>
        </div>
        <div class="grid4" id="menuStatsGrid"></div>
        <div class="row">
          <button class="btn sec" id="menuRunTestBtn" type="button">🔄 خواندن همهٔ سلف‌ها (تست بدون ارسال)</button>
          <button class="btn" id="menuRunSendBtn" type="button">⚡ خواندن و ارسال الان</button>
          <button class="btn sec" id="menuBroadcastBtn" type="button">📤 ارسال مجدد نسخهٔ ذخیره‌شده</button>
        </div>
        <div class="msg" id="menuMsg"></div>

        <div class="self-box">
          <div class="row" style="justify-content:space-between">
            <strong style="font-size:13.5px">فیلتر سریع سلف‌ها (پیش‌نمایش زنده)</strong>
            <div class="row">
              <button class="btn sec sm" id="selvesAllBtn" type="button">همه</button>
              <button class="btn sec sm" id="selvesBoysBtn" type="button">پسران</button>
              <button class="btn sec sm" id="selvesGirlsBtn" type="button">دختران</button>
              <button class="btn sec sm" id="selvesNoneBtn" type="button">پاک کردن</button>
            </div>
          </div>
          <div class="chips" id="selvesList"><span class="msg">ابتدا یک‌بار «خواندن همهٔ سلف‌ها» را بزنید.</span></div>
        </div>

        <div class="studio">
          <div class="list">
            <div class="row">
              <div style="flex:1;min-width:200px"><small class="msg">عنوان کارت تلگرام</small><input id="edTitle" maxlength="140" placeholder="منوی هفتگی سلف‌ها"></div>
              <div style="flex:1;min-width:220px"><small class="msg">یادداشت ویژهٔ بالای کارت (اختیاری)</small><input id="edNote" maxlength="300" placeholder="مثلاً: مهلت رزرو تا چهارشنبه ساعت ۱۸"></div>
            </div>
            <div class="day-tabs" id="edDayTabs"></div>
            <div class="list" id="edDaysWrap"><div class="msg">هنوز منویی بارگذاری نشده است.</div></div>
            <div class="save-bar">
              <div class="row">
                <button class="btn ok sm" id="edSaveBtn" type="button">💾 ذخیرهٔ ویرایش‌ها</button>
                <button class="btn sec sm" id="edResetBtn" type="button">↩ بازگردانی به اسکن خام</button>
              </div>
              <button class="btn sm" id="edSaveSendBtn" type="button">🚀 ذخیره و ارسال کارت شیشه‌ای</button>
            </div>
          </div>

          <div class="tg-wrap">
            <div class="tg-head"><span>پیش‌نمایش زندهٔ پیام تلگرام</span><span id="tgCharCount">۰ / ۴۰۹۶</span></div>
            <div class="tg-bubble" id="tgBubble">
              <div class="msg">پس از خواندن سلف‌ها، کارت شیشه‌ای دقیقاً همان‌طور که کاربران می‌بینند اینجا نمایش داده می‌شود.</div>
            </div>
            <div class="tg-kb" id="tgKb"></div>
            <div class="tg-meta">PolyCobs Bot · ۱۲:۰۰ ✓✓</div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>ارسال پیام مستقیم (پی‌وی ربات) برای کاربران</h2>
        <p class="msg">اطلاعیه‌های مهم را مستقیم در گفت‌وگوی خصوصی ربات تلگرام برای کاربران ارسال کنید (بدون ذخیرهٔ تاریخچهٔ پیام روی سرور).</p>
        <form id="botDmForm" class="list">
          <div class="row">
            <select id="botDmAudience" style="flex:1;min-width:220px">
              <option value="all">همهٔ کاربران ربات (حتی اگر منوی هفتگی را خاموش کرده باشند)</option>
              <option value="menu_subs">فقط مشترکین فعال منوی هفتگی</option>
            </select>
            <label class="chip" style="padding:7px 12px"><input id="botDmAppBtn" type="checkbox" checked> افزودن دکمهٔ باز کردن برنامه</label>
          </div>
          <textarea id="botDmText" rows="4" maxlength="3800" placeholder="متن اطلاعیه را بنویسید..."></textarea>
          <div class="row" style="justify-content:space-between">
            <span class="msg" id="botDmCount">۰ / ۳۸۰۰ نویسه</span>
            <button class="btn" id="botDmSendBtn" type="submit">ارسال پیام به پی‌وی کاربران</button>
          </div>
          <div class="msg" id="botDmMsg"></div>
        </form>
      </div>

      <div class="card">
        <h2>راه‌اندازی خودکار ربات تلگرام (Bot Setup)</h2>
        <p class="msg">تنظیم Webhook، دکمه منو، دستورات و توضیحات ربات با یک کلیک.</p>
        <form id="tgForm" class="row">
          <input id="webUrlInp" dir="ltr" placeholder="https://saliede11.github.io/aut-week-web/" style="flex:1">
          <button class="btn" type="submit">اعمال تنظیمات ربات</button>
        </form>
        <pre id="tgOut" dir="ltr" style="margin:0;font-size:11.5px;color:var(--mut);overflow-x:auto"></pre>
      </div>

      <div class="card">
        <h2>بررسی دسترسی شبکه به سامانه‌های دانشگاه</h2>
        <div class="row">
          <input id="probeUrlInp" dir="ltr" value="https://food.aut.ac.ir/" style="flex:1">
          <button class="btn sec" id="probeBtn" type="button">تست اتصال</button>
        </div>
        <pre id="probeOut" dir="ltr" style="margin:0;font-size:11.5px;color:var(--mut);overflow-x:auto"></pre>
      </div>
    </section>
  </main>
</div>

<script>
const $=id=>document.getElementById(id);
const fa=s=>String(s).replace(/\\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]);
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const JMO=['','فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const fmtJ=d=>{const m=/^(\\d{4})\\/(\\d{2})\\/(\\d{2})$/.exec(String(d||''));return m?(fa(Number(m[3]))+' '+(JMO[Number(m[2])]||fa(m[2]))):fa(d||'');};
let KEY=sessionStorage.getItem('pc_admin_key')||'',curTab='overview';

// Menu Studio state
let ST={rawMenu:[],availableSelves:[],selectedSelves:[],title:'',customNote:'',hasOriginal:false,dirty:false,edDay:'all',pvDay:0,pvMeal:'a',pvView:'day'};
let menuPollTimer=null;

async function req(path,method,body){
  const r=await fetch(path,{method:method||'GET',headers:{'content-type':'application/json','authorization':'Bearer '+KEY},body:body?JSON.stringify(body):undefined});
  const j=await r.json().catch(()=>({}));
  if(r.status===401){sessionStorage.removeItem('pc_admin_key');KEY='';showLogin('کلید مدیریت نادرست است.');throw new Error('401');}
  return {ok:r.ok,status:r.status,body:j};
}
function showLogin(err){$('loginCard').hidden=false;$('panel').hidden=true;$('hdrAct').hidden=true;$('loginErr').textContent=err||'';}
function fmtDate(ms){if(!ms)return '—';try{return new Intl.DateTimeFormat('fa-IR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(ms));}catch(_){return new Date(ms).toLocaleString();}}
function markDirty(v){ST.dirty=!!v;$('dirtyPill').hidden=!ST.dirty;}
function getFiltered(){
  const allow=ST.selectedSelves.length?new Set(ST.selectedSelves):null;
  return (ST.rawMenu||[]).filter(d=>!d.disabled).map(d=>{
    const keep=r=>r&&!r.disabled&&Array.isArray(r.foods)&&r.foods.length&&(!allow||allow.has(r.self));
    return {...d,lunch:(d.lunch||[]).filter(keep),dinner:(d.dinner||[]).filter(keep)};
  }).filter(d=>d.lunch.length||d.dinner.length);
}
function countFoods(arr){let n=0;(arr||[]).forEach(d=>{if(d.disabled)return;['lunch','dinner'].forEach(m=>(d[m]||[]).forEach(r=>{if(!r.disabled)n+=(r.foods||[]).length;}));});return n;}

function renderStudio(){
  renderSelvesChips();
  $('edTitle').value=ST.title||'';
  $('edNote').value=ST.customNote||'';
  $('edResetBtn').disabled=!ST.hasOriginal;
  renderEditor();
  renderTgPreview();
  const filtN=countFoods(getFiltered()),allN=countFoods(ST.rawMenu);
  const stEl=$('statFoods');if(stEl)stEl.textContent=fa(filtN+' / '+allN);
}

function renderSelvesChips(){
  const box=$('selvesList');
  const set=new Set(ST.selectedSelves||[]);
  if(!ST.availableSelves.length){box.innerHTML='<span class="msg">ابتدا یک‌بار «خواندن همهٔ سلف‌ها» را بزنید.</span>';return;}
  box.innerHTML=ST.availableSelves.map(n=>'<label class="chip"><input type="checkbox" class="self-chk" value="'+esc(n)+'"'+(set.has(n)?' checked':'')+'><span>'+esc(n)+'</span></label>').join('');
}

function renderEditor(){
  const days=ST.rawMenu||[];
  if(!days.length){$('edDayTabs').innerHTML='';$('edDaysWrap').innerHTML='<div class="msg">هنوز منویی بارگذاری نشده است.</div>';return;}
  const allow=ST.selectedSelves.length?new Set(ST.selectedSelves):null;
  const dayCnt=d=>{if(d.disabled)return 0;let n=0;['lunch','dinner'].forEach(m=>(d[m]||[]).forEach(r=>{if(!r.disabled&&(!allow||allow.has(r.self)))n+=(r.foods||[]).length;}));return n;};
  $('edDayTabs').innerHTML=
    '<button type="button" class="day-tab'+(ST.edDay==='all'?' on':'')+'" data-eday="all">همهٔ روزها ('+fa(days.length)+')</button>'+
    days.map((d,i)=>'<button type="button" class="day-tab'+(ST.edDay===String(i)?' on':'')+(d.disabled?' off':'')+'" data-eday="'+i+'">'+esc(d.dayName)+' '+esc(fmtJ(d.date).split(' ')[0]||'')+' <span class="pill" style="padding:0 5px;font-size:10px">'+fa(dayCnt(d))+'</span></button>').join('');
  const idxs=ST.edDay==='all'?days.map((_,i)=>i):[Number(ST.edDay)];
  $('edDaysWrap').innerHTML=idxs.filter(i=>days[i]).map(di=>{
    const d=days[di];
    const mealHtml=(mk,label,icon)=>{
      const rows=d[mk]||[];
      const rowsHtml=rows.length?rows.map((r,ri)=>{
        const filteredOut=allow&&!allow.has(r.self);
        const dim=r.disabled||filteredOut;
        const foods=(r.foods||[]).map((f,fi)=>'<span class="food-chip"><span class="ftxt" data-efood="'+di+':'+mk+':'+ri+':'+fi+'" title="کلیک برای ویرایش">'+esc(f)+'</span><button type="button" class="fx" data-delfood="'+di+':'+mk+':'+ri+':'+fi+'" title="حذف">×</button></span>').join('');
        return '<div class="self-row'+(dim?' dim':'')+'">'+
          '<div class="row" style="justify-content:space-between"><label class="chip" style="padding:3px 9px;font-size:12px"><input type="checkbox" data-trow="'+di+':'+mk+':'+ri+'"'+(r.disabled?'':' checked')+'><strong>'+esc(r.self)+'</strong></label>'+(filteredOut?'<span class="pill warn">فیلترشده در بالا</span>':r.disabled?'<span class="pill bad">مخفی</span>':'')+'</div>'+
          '<div class="chips">'+foods+'<span class="food-add"><input placeholder="+ افزودن غذا" data-addinp="'+di+':'+mk+':'+ri+'"><button type="button" class="btn sec sm" data-addbtn="'+di+':'+mk+':'+ri+'">+</button></span></div></div>';
      }).join(''):'<span class="msg">موردی ثبت نشده.</span>';
      return '<div class="meal-blk"><div class="row" style="justify-content:space-between"><strong style="font-size:12.5px">'+icon+' '+label+'</strong></div>'+rowsHtml+'</div>';
    };
    return '<div class="day-card'+(d.disabled?' off':'')+'">'+
      '<div class="row" style="justify-content:space-between"><strong>📅 '+esc(d.dayName)+' '+esc(fmtJ(d.date))+'</strong>'+
      '<label class="chip" style="padding:3px 10px;font-size:12px"><input type="checkbox" data-tday="'+di+'"'+(d.disabled?'':' checked')+'> نمایش این روز</label></div>'+
      mealHtml('lunch','ناهار','☀️')+mealHtml('dinner','شام','🌙')+'</div>';
  }).join('');
}

function renderTgPreview(){
  const days=getFiltered();
  if(!days.length){
    $('tgBubble').innerHTML='<div class="msg">در سلف‌ها و روزهای انتخاب‌شده هیچ غذایی فعال نیست.</div>';
    $('tgKb').innerHTML='';$('tgCharCount').textContent='۰ / ۴۰۹۶';return;
  }
  if(ST.pvDay>=days.length)ST.pvDay=0;
  let html='<div>🍽 <b>'+esc(ST.title||'منوی هفتگی سلف‌ها')+'</b></div>';
  if(ST.customNote)html+='<div>📌 <i>'+esc(ST.customNote)+'</i></div>';
  let plainLen=(ST.title||'').length+(ST.customNote||'').length+20;

  if(ST.pvView==='week'){
    html+='<div style="font-size:12px;color:#b6c9dc">📋 <b>نمای خلاصهٔ کل هفته</b> (کلیک برای باز/بسته شدن):</div>';
    days.forEach(d=>{
      let b='';
      if(d.lunch.length){b+='<div>☀️ <b>ناهار:</b></div>'+d.lunch.map(r=>'<div>▸ <b>'+esc(r.self)+':</b> '+esc(r.foods.join(' | '))+'</div>').join('');}
      if(d.dinner.length){b+='<div>🌙 <b>شام:</b></div>'+d.dinner.map(r=>'<div>▸ <b>'+esc(r.self)+':</b> '+esc(r.foods.join(' | '))+'</div>').join('');}
      plainLen+=b.replace(/<[^>]+>/g,'').length+30;
      html+='<details class="tg-exp"><summary>📅 '+esc(d.dayName)+' '+esc(fmtJ(d.date))+'</summary>'+b+'</details>';
    });
  }else{
    const d=days[ST.pvDay];
    html+='<div style="color:#6d869e;font-size:11px">━━━━━━━━━━━━━━</div><div>📅 <b>'+esc(d.dayName)+' '+esc(fmtJ(d.date))+'</b></div>';
    const shL=ST.pvMeal==='a'||ST.pvMeal==='l',shD=ST.pvMeal==='a'||ST.pvMeal==='d';
    let any=false;
    if(shL&&d.lunch.length){any=true;const t=d.lunch.map(r=>'<div>▸ <b>'+esc(r.self)+':</b> '+esc(r.foods.join(' | '))+'</div>').join('');plainLen+=t.replace(/<[^>]+>/g,'').length;html+='<div class="tg-quote"><div>☀️ <b>ناهار</b></div>'+t+'</div>';}
    if(shD&&d.dinner.length){any=true;const t=d.dinner.map(r=>'<div>▸ <b>'+esc(r.self)+':</b> '+esc(r.foods.join(' | '))+'</div>').join('');plainLen+=t.replace(/<[^>]+>/g,'').length;html+='<div class="tg-quote"><div>🌙 <b>شام</b></div>'+t+'</div>';}
    if(!any)html+='<div class="tg-quote">برای این وعده غذایی فعال نیست.</div>';
    html+='<div style="font-size:11px;color:#8fa6bd"><i>با دکمه‌های شیشه‌ای زیر روز یا وعده را جابه‌جا کنید.</i></div>';
  }
  $('tgBubble').innerHTML=html;
  $('tgCharCount').textContent=fa(plainLen)+' / ۴۰۹۶';
  $('tgCharCount').style.color=plainLen>3900?'var(--bad)':'#8fa6bd';

  const dBtns=days.slice(0,7).map((d,i)=>'<button type="button" class="tg-btn'+(ST.pvView==='day'&&i===ST.pvDay?' on':'')+'" data-pvday="'+i+'">'+esc(d.dayName)+' '+esc(fmtJ(d.date).split(' ')[0]||'')+'</button>');
  let kb='';
  if(dBtns.length<=4)kb+='<div class="tg-kbr">'+dBtns.join('')+'</div>';
  else{const mid=Math.ceil(dBtns.length/2);kb+='<div class="tg-kbr">'+dBtns.slice(0,mid).join('')+'</div><div class="tg-kbr">'+dBtns.slice(mid).join('')+'</div>';}
  kb+='<div class="tg-kbr">'+
    '<button type="button" class="tg-btn'+(ST.pvView==='day'&&ST.pvMeal==='a'?' on':'')+'" data-pvmeal="a">همه</button>'+
    '<button type="button" class="tg-btn'+(ST.pvView==='day'&&ST.pvMeal==='l'?' on':'')+'" data-pvmeal="l">☀️ ناهار</button>'+
    '<button type="button" class="tg-btn'+(ST.pvView==='day'&&ST.pvMeal==='d'?' on':'')+'" data-pvmeal="d">🌙 شام</button>'+
    '<button type="button" class="tg-btn'+(ST.pvView==='week'?' on':'')+'" data-pvmeal="w">📋 کل هفته</button></div>';
  kb+='<div class="tg-kbr"><span class="tg-btn">📱 باز کردن برنامه</span><span class="tg-btn">🔔 یادآور: روشن</span></div>';
  $('tgKb').innerHTML=kb;
}

async function loadAll(){
  $('loginCard').hidden=true;$('panel').hidden=false;$('hdrAct').hidden=false;
  const [st,ms,dv,mn]=await Promise.all([req('/admin/stats'),req('/admin/messages'),req('/admin/devices'),req('/admin/menu-status')]);
  if(mn&&mn.ok){
    const m=mn.body;
    $('menuStatsGrid').innerHTML=[
      ['کل کاربران ربات',m.botUsers||0,''],
      ['مشترکین فعال منو',m.subscribers||0,''],
      ['آخرین هفتهٔ ارسالی',m.lastWeek||'—',''],
      ['غذاهای فعال / کل',(m.filteredFoodCount||0)+' / '+(m.totalFoodCount||0),'statFoods']
    ].map(x=>'<div class="stat"><small>'+x[0]+'</small><strong'+(x[2]?' id="'+x[2]+'"':'')+' style="font-size:17px">'+esc(fa(x[1]))+'</strong></div>').join('');
    if(!ST.dirty){
      ST.rawMenu=Array.isArray(m.rawMenu)?m.rawMenu:[];
      ST.availableSelves=Array.isArray(m.availableSelves)?m.availableSelves:[];
      ST.selectedSelves=Array.isArray(m.selectedSelves)?m.selectedSelves:[];
      ST.title=m.lastTitle||'';
      ST.customNote=m.customNote||'';
      ST.hasOriginal=!!m.hasOriginal;
      renderStudio();
    }
  }
  if(st.ok){
    const s=st.body;
    $('statsGrid').innerHTML=[
      ['کل اکانت‌ها',s.devices],['فعال ۲۴ ساعت',s.activeToday],['فعال ۷ روز',s.active7d],
      ['دارای نام مستعار',s.withNick],['پیام‌های فعال',s.messagesNow],['مجموع لایک‌ها',s.likesNow||0],
      ['پیام گزارش‌شده',s.reportedMessages||0],['مسدودشده‌ها',s.banned]
    ].map(x=>'<div class="stat"><small>'+x[0]+'</small><strong>'+fa(x[1])+'</strong></div>').join('');
    if(!$('webUrlInp').value&&s.webUrl)$('webUrlInp').value=s.webUrl;
    if(document.activeElement!==$('syncUrlInp'))$('syncUrlInp').value=s.syncUrl||'';
    $('breakdown').innerHTML=[...(s.byPlatform||[]).map(x=>['پلتفرم: '+(x.k||'—'),x.n]),...(s.byOs||[]).slice(0,8).map(x=>[x.k||'—',x.n])]
      .map(x=>'<span class="pill">'+esc(x[0])+' ('+fa(x[1])+')</span>').join('')||'<span class="msg">داده‌ای نیست</span>';
  }
  if(ms.ok){
    const list=ms.body.messages||[];
    $('msgList').innerHTML=list.length?list.map(m=>
      '<div class="item"><div class="item-top"><span><b>'+esc(m.nick)+'</b>'+(m.isAdmin?' <span class="pill ok">مدیریت</span>':'')+' · شناسه کاربر: <code>'+esc(m.dev)+'</code></span><span>'+fmtDate(m.ts)+' · ❤️ '+fa(m.likes||0)+(m.reports?' · <span class="pill bad">🚩 '+fa(m.reports)+' گزارش</span>':'')+'</span></div>'+
      '<div>'+esc(m.text)+'</div>'+
      '<div class="row"><button class="btn bad sm" data-delmsg="'+m.id+'" type="button">حذف پیام</button>'+(!m.isAdmin?'<button class="btn sec sm" data-bandev="'+esc(m.dev)+'" type="button">مسدود کردن کاربر</button><button class="btn sec sm" data-resetnick="'+esc(m.dev)+'" type="button">ریست نام مستعار</button>':'')+'</div></div>'
    ).join(''):'<div class="msg">هیچ پیام فعالی در ۲۴ ساعت اخیر نیست.</div>';
  }
  if(dv.ok){
    const list=dv.body.devices||[];
    $('devBody').innerHTML=list.map(d=>
      '<tr><td><code>'+esc(d.id)+'</code></td><td>'+esc((d.platform||'—')+' · '+(d.os||'—'))+'</td><td>'+fmtDate(d.lastSeen)+'</td>'+
      '<td>'+(d.banned?'<span class="pill bad">مسدود</span>':'<span class="pill ok">آزاد</span>')+'</td>'+
      '<td class="row">'+(d.banned?'<button class="btn ok sm" data-unban="'+esc(d.id)+'" type="button">رفع مسدودیت</button>':'<button class="btn bad sm" data-bandev="'+esc(d.id)+'" type="button">مسدود</button>')+
      '<button class="btn sec sm" data-resetnick="'+esc(d.id)+'" type="button">حذف نام مستعار</button></td></tr>'
    ).join('');
  }
}

async function saveMenuEdits(){
  $('menuMsg').className='msg';$('menuMsg').textContent='در حال ذخیرهٔ ویرایش‌ها...';
  const r=await req('/admin/menu-save','POST',{title:ST.title,customNote:ST.customNote,selectedSelves:ST.selectedSelves,rawMenu:ST.rawMenu});
  if(r.ok){
    ST.rawMenu=r.body.rawMenu||ST.rawMenu;ST.availableSelves=r.body.availableSelves||ST.availableSelves;
    markDirty(false);renderStudio();
    $('menuMsg').className='msg ok';$('menuMsg').textContent='تغییرات ذخیره شد ✓ ('+fa(r.body.filteredFoodCount||0)+' مورد غذا برای ارسال آماده است)';
    return true;
  }
  $('menuMsg').className='msg err';$('menuMsg').textContent='خطا در ذخیره: '+(r.body.error||r.status);
  return false;
}

$('loginForm').onsubmit=async e=>{e.preventDefault();KEY=$('keyInp').value.trim();if(!KEY)return;sessionStorage.setItem('pc_admin_key',KEY);try{await loadAll();}catch(_){}};
$('logoutBtn').onclick=()=>{sessionStorage.removeItem('pc_admin_key');KEY='';showLogin('');};
$('refreshBtn').onclick=()=>{if(ST.dirty&&!confirm('تغییرات ذخیره‌نشده دارید؛ بازخوانی شوند؟'))return;markDirty(false);loadAll();};
$('nav').onclick=e=>{const b=e.target.closest('button[data-t]');if(!b)return;curTab=b.dataset.t;document.querySelectorAll('#nav button').forEach(x=>x.classList.toggle('on',x===b));['overview','messages','devices','bot'].forEach(t=>$('tab-'+t).hidden=t!==curTab);};
$('annForm').onsubmit=async e=>{e.preventDefault();const text=$('annInp').value.trim();if(!text)return;const r=await req('/admin/announce','POST',{text});$('annMsg').className='msg '+(r.ok?'ok':'err');$('annMsg').textContent=r.ok?'اعلان با موفقیت در چت ارسال شد ✓':('خطا: '+(r.body.error||r.status));if(r.ok){$('annInp').value='';loadAll();}};
$('clearMsgsBtn').onclick=async()=>{if(!confirm('آیا تمام پیام‌های فعال چت پاک شوند؟'))return;await req('/admin/clear-messages','POST',{});$('msgNotice').textContent='همه پیام‌ها پاک شدند.';loadAll();};
$('tgForm').onsubmit=async e=>{e.preventDefault();$('tgOut').textContent='در حال ارسال به تلگرام...';const r=await req('/admin/tg-setup','POST',{webUrl:$('webUrlInp').value.trim()});$('tgOut').textContent=JSON.stringify(r.body,null,2);};
$('probeBtn').onclick=async()=>{$('probeOut').textContent='در حال بررسی...';const r=await req('/admin/probe','POST',{url:$('probeUrlInp').value.trim()});$('probeOut').textContent=JSON.stringify(r.body,null,2);};
$('syncUrlForm').onsubmit=async e=>{e.preventDefault();const u=$('syncUrlInp').value.trim().replace(/\\/+$/,'');$('syncUrlMsg').className='msg';$('syncUrlMsg').textContent='در حال ذخیره...';const r=await req('/admin/sync-url','POST',{syncUrl:u});$('syncUrlMsg').className='msg '+(r.ok?'ok':'err');$('syncUrlMsg').textContent=r.ok?(r.body.syncUrl?'آدرس برای همهٔ کاربران ذخیره و فعال شد ✓':'آدرس سرور پاک شد.'):('خطا: '+(r.body.error==='bad_url'?'آدرس باید با https:// معتبر شروع شود.':(r.body.error||r.status)));if(r.ok)$('syncUrlInp').value=r.body.syncUrl||'';};
$('syncUrlClearBtn').onclick=async()=>{if(!confirm('آدرس سرور همگام‌سازی برای همهٔ کاربران پاک شود؟'))return;const r=await req('/admin/sync-url','POST',{syncUrl:''});$('syncUrlMsg').className='msg '+(r.ok?'ok':'err');$('syncUrlMsg').textContent=r.ok?'آدرس سرور همگام‌سازی پاک شد.':'خطا در پاک کردن آدرس';if(r.ok)$('syncUrlInp').value='';};
$('syncCheckBtn').onclick=async()=>{const u=$('syncUrlInp').value.trim().replace(/\\/+$/,'');if(!u)return;$('syncUrlMsg').className='msg';$('syncUrlMsg').textContent='در حال تست...';try{const r=await fetch(u+'/health');const j=await r.json();$('syncUrlMsg').className='msg '+(j.ok?'ok':'err');$('syncUrlMsg').textContent=j.ok?'سرور همگام‌سازی سالم و فعال است ✓':'پاسخ نامعتبر';}catch(_){$('syncUrlMsg').className='msg err';$('syncUrlMsg').textContent='اتصال به سرور برقرار نشد (مطمئن شوید Start-Server.bat و تانل باز هستند).';}};

// Live Menu Studio events
$('edTitle').addEventListener('input',()=>{ST.title=$('edTitle').value;markDirty(true);renderTgPreview();});
$('edNote').addEventListener('input',()=>{ST.customNote=$('edNote').value;markDirty(true);renderTgPreview();});
$('selvesList').addEventListener('change',e=>{
  if(!e.target.classList.contains('self-chk'))return;
  ST.selectedSelves=[...document.querySelectorAll('.self-chk:checked')].map(c=>c.value);
  markDirty(true);renderEditor();renderTgPreview();
  const sEl=$('statFoods');if(sEl)sEl.textContent=fa(countFoods(getFiltered())+' / '+countFoods(ST.rawMenu));
});
const applySelvesPreset=fn=>{ST.selectedSelves=ST.availableSelves.filter(fn);markDirty(true);renderStudio();};
$('selvesAllBtn').onclick=()=>applySelvesPreset(()=>true);
$('selvesNoneBtn').onclick=()=>{ST.selectedSelves=[];markDirty(true);renderStudio();};
$('selvesBoysBtn').onclick=()=>applySelvesPreset(n=>!/(خواهران|دختران)/.test(n));
$('selvesGirlsBtn').onclick=()=>applySelvesPreset(n=>!/(برادران|پسران)/.test(n));
$('edSaveBtn').onclick=()=>saveMenuEdits();
$('edResetBtn').onclick=async()=>{
  if(!confirm('تمام ویرایش‌های دستی حذف و آخرین اسکن خام دانشگاه بازگردانی شود؟'))return;
  const r=await req('/admin/menu-reset','POST',{});
  if(r.ok){ST.rawMenu=r.body.rawMenu||[];ST.customNote='';ST.title=r.body.title||ST.title;ST.availableSelves=r.body.availableSelves||ST.availableSelves;markDirty(false);renderStudio();$('menuMsg').className='msg ok';$('menuMsg').textContent='نسخهٔ خام اسکن بازگردانی شد ✓';}
};
const doBroadcast=async()=>{
  $('menuMsg').className='msg';$('menuMsg').textContent='در حال ارسال کارت شیشه‌ای...';
  const r=await req('/admin/menu-broadcast','POST',{});
  $('menuMsg').className='msg '+(r.ok?'ok':'err');
  const eCode=r.body&&r.body.error;
  $('menuMsg').textContent=r.ok?('ارسال شد ✓ موفق: '+fa(r.body.sent||0)+' | ناموفق: '+fa(r.body.failed||0)+(r.body.mode==='interactive'?' (کارت شیشه‌ای)':'')):('خطا: '+(eCode==='no_menu'?'هنوز منویی ذخیره نشده.':eCode==='empty_selected_selves'?'در سلف‌های انتخاب‌شده غذایی فعال نیست.':(eCode||r.status)));
  if(r.ok)loadAll();
};
$('edSaveSendBtn').onclick=async()=>{if(!confirm('تغییرات ذخیره شده و کارت شیشه‌ای برای همهٔ مشترکین فعال ارسال شود؟'))return;if(await saveMenuEdits())await doBroadcast();};
$('menuBroadcastBtn').onclick=async()=>{if(!confirm('آخرین نسخهٔ ذخیره‌شده به‌صورت کارت شیشه‌ای برای مشترکین ارسال شود؟'))return;await doBroadcast();};

document.addEventListener('click',async e=>{
  const del=e.target.closest('[data-delmsg]');if(del){await req('/admin/delete','POST',{id:Number(del.dataset.delmsg)});loadAll();return;}
  const ban=e.target.closest('[data-bandev]');if(ban){await req('/admin/ban','POST',{deviceId:ban.dataset.bandev});$('devNotice').textContent='کاربر مسدود شد.';loadAll();return;}
  const unb=e.target.closest('[data-unban]');if(unb){await req('/admin/unban','POST',{deviceId:unb.dataset.unban});$('devNotice').textContent='مسدودیت برداشته شد.';loadAll();return;}
  const rn=e.target.closest('[data-resetnick]');if(rn){await req('/admin/reset-nick','POST',{deviceId:rn.dataset.resetnick});$('devNotice').textContent='نام مستعار کاربر پاک شد.';loadAll();return;}
  const edT=e.target.closest('[data-eday]');if(edT){ST.edDay=edT.dataset.eday;renderEditor();return;}
  const pvD=e.target.closest('[data-pvday]');if(pvD){ST.pvView='day';ST.pvDay=Number(pvD.dataset.pvday);renderTgPreview();return;}
  const pvM=e.target.closest('[data-pvmeal]');if(pvM){const v=pvM.dataset.pvmeal;if(v==='w'){ST.pvView='week';}else{ST.pvView='day';ST.pvMeal=v;}renderTgPreview();return;}
  const dF=e.target.closest('[data-delfood]');if(dF){const [di,mk,ri,fi]=dF.dataset.delfood.split(':');ST.rawMenu[+di][mk][+ri].foods.splice(+fi,1);markDirty(true);renderStudio();return;}
  const eF=e.target.closest('[data-efood]');if(eF){
    const [di,mk,ri,fi]=eF.dataset.efood.split(':');const cur=ST.rawMenu[+di][mk][+ri].foods[+fi];
    const next=prompt('ویرایش نام غذا:',cur);if(next==null)return;const c=next.trim();
    if(!c)ST.rawMenu[+di][mk][+ri].foods.splice(+fi,1);else ST.rawMenu[+di][mk][+ri].foods[+fi]=c;
    markDirty(true);renderStudio();return;
  }
  const aB=e.target.closest('[data-addbtn]');if(aB){
    const key=aB.dataset.addbtn;const inp=document.querySelector('[data-addinp="'+key+'"]');const val=(inp&&inp.value||'').trim();if(!val)return;
    const [di,mk,ri]=key.split(':');ST.rawMenu[+di][mk][+ri].foods.push(val);markDirty(true);renderStudio();return;
  }
});
document.addEventListener('change',e=>{
  const td=e.target.closest('[data-tday]');if(td){ST.rawMenu[+td.dataset.tday].disabled=!td.checked;markDirty(true);renderStudio();return;}
  const tr=e.target.closest('[data-trow]');if(tr){const [di,mk,ri]=tr.dataset.trow.split(':');ST.rawMenu[+di][mk][+ri].disabled=!tr.checked;markDirty(true);renderStudio();}
});

// Scan controls
function stopMenuPoll(){if(menuPollTimer){clearInterval(menuPollTimer);menuPollTimer=null;}}
function setMenuBtnsDisabled(dis){['menuRunSendBtn','menuRunTestBtn','menuBroadcastBtn','edSaveSendBtn'].forEach(id=>{const el=$(id);if(el)el.disabled=dis;});}
function mapMenuStatus(st){
  if(st==='sent')return {cls:'ok',txt:'اسکن انجام شد و کارت شیشه‌ای برای مشترکین ارسال گردید ✓'};
  if(st==='preview_ok')return {cls:'ok',txt:'خواندن کامل همهٔ سلف‌ها موفق بود ✓ می‌توانید در استودیوی زیر همهٔ روزها را ویرایش و ذخیره کنید.'};
  if(st==='not_published')return {cls:'warn',txt:'منوی هفتهٔ بعد هنوز از سمت دانشگاه بارگذاری نشده است.'};
  if(st==='already_sent')return {cls:'ok',txt:'منوی این هفته قبلاً ارسال شده بود.'};
  if(st==='captcha_needed')return {cls:'err',txt:'ورود به سایت غذا نیاز به کپچا دارد؛ یک‌بار از داخل برنامه همگام‌سازی کنید.'};
  if(st==='login_needed')return {cls:'err',txt:'نشست سایت غذا منقضی شده؛ یک‌بار از داخل برنامه وارد شوید.'};
  if(st==='no_vault')return {cls:'err',txt:'نشست ذخیره‌شده‌ای روی سرور لپ‌تاپ پیدا نشد.'};
  if(st==='unconfigured')return {cls:'err',txt:'CHAT_SERVER_URL یا CHAT_ADMIN_KEY در .env لپ‌تاپ تنظیم نشده.'};
  return {cls:'err',txt:'خطا در بررسی منو: '+(st||'نامشخص')};
}
async function startMenuScan(dryRun){
  if(!dryRun&&!confirm('الان همهٔ سلف‌ها اسکن شده و مستقیم برای همهٔ مشترکین ارسال شود؟'))return;
  stopMenuPoll();setMenuBtnsDisabled(true);
  $('menuMsg').className='msg';$('menuMsg').textContent='در حال ارسال فرمان به سرور لپ‌تاپ...';
  const r=await req('/admin/menu-trigger','POST',{force:true,dryRun:!!dryRun});
  if(!r.ok){setMenuBtnsDisabled(false);const err=r.body&&r.body.error;$('menuMsg').className='msg err';$('menuMsg').textContent=err==='no_sync_url'?'ابتدا در تب آمار و اعلان آدرس سرور لپ‌تاپ را ذخیره کنید.':err==='sync_unreachable'?'اتصال به سرور لپ‌تاپ برقرار نشد.':('خطا: '+(err||r.status));return;}
  $('menuMsg').textContent='در حال اسکن کامل همهٔ گروه‌ها و سلف‌ها روی لپ‌تاپ... (۳۰ تا ۹۰ ثانیه)';
  let tries=0;
  menuPollTimer=setInterval(async()=>{
    tries++;
    if(tries>55){stopMenuPoll();setMenuBtnsDisabled(false);$('menuMsg').className='msg err';$('menuMsg').textContent='زمان انتظار تمام شد؛ پنجرهٔ سرور لپ‌تاپ را بررسی کنید.';return;}
    try{
      const sr=await req('/admin/menu-remote-status');if(!sr.ok)return;
      const d=sr.body||{};if(d.running)return;
      stopMenuPoll();setMenuBtnsDisabled(false);
      const info=mapMenuStatus(d.lastStatus);
      $('menuMsg').className='msg '+info.cls;
      $('menuMsg').textContent=info.txt+(d.lastCount?' ('+fa(d.lastCount)+' مورد غذا)':'')+(d.lastError?' — '+d.lastError:'');
      markDirty(false);await loadAll();
    }catch(_){}
  },2500);
}
$('menuRunSendBtn').onclick=()=>startMenuScan(false);
$('menuRunTestBtn').onclick=()=>startMenuScan(true);

$('botDmText').addEventListener('input',()=>{$('botDmCount').textContent=fa([...$('botDmText').value].length)+' / ۳۸۰۰ نویسه';});
$('botDmForm').onsubmit=async e=>{
  e.preventDefault();const text=$('botDmText').value.trim();
  if(!text){$('botDmMsg').className='msg err';$('botDmMsg').textContent='متن پیام را وارد کنید.';return;}
  const audience=$('botDmAudience').value;
  if(!confirm('این پیام به پی‌وی تلگرام «'+(audience==='menu_subs'?'فقط مشترکین فعال منو':'همهٔ کاربران ربات')+'» ارسال شود؟'))return;
  $('botDmSendBtn').disabled=true;$('botDmMsg').className='msg';$('botDmMsg').textContent='در حال ارسال پیام‌ها در پی‌وی ربات...';
  try{
    const r=await req('/admin/bot-broadcast','POST',{text,audience,attachAppButton:$('botDmAppBtn').checked});
    $('botDmMsg').className='msg '+(r.ok?'ok':'err');
    $('botDmMsg').textContent=r.ok?('ارسال انجام شد ✓ موفق: '+fa(r.body.sent||0)+' | ناموفق: '+fa(r.body.failed||0)+(r.body.removedBlocked?' | مسدودشده پاک‌شده: '+fa(r.body.removedBlocked):'')):('خطا: '+(r.body.error==='no_users'?'هنوز کاربری در ربات ثبت نشده است.':(r.body.error||r.status)));
    if(r.ok){$('botDmText').value='';$('botDmCount').textContent='۰ / ۳۸۰۰ نویسه';loadAll();}
  }finally{$('botDmSendBtn').disabled=false;}
};
if(KEY)loadAll().catch(()=>{});
</script>
</body>
</html>`;
