// Self-contained RTL Persian Admin Panel served at GET /admin (authenticated by ADMIN_KEY in sessionStorage)
export const ADMIN_HTML = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>پنل مدیریت PolyCobs</title>
<style>
@import url('https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css');
:root{--bg:#0a0b10;--s1:#151620;--s2:#1c1e2b;--ink:#f2f4fb;--mut:#8e95ad;--line:#282b3d;--acc:#a78bfa;--acc2:#7c5cfa;--ok:#34d399;--bad:#fb7185;--warn:#fbbf24}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:'Vazirmatn',system-ui,Tahoma,sans-serif;font-size:14px;line-height:1.65}
.wrap{max-width:960px;margin:0 auto;padding:18px 16px 48px;display:flex;flex-direction:column;gap:14px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:12px;border-bottom:1px solid var(--line)}
h1{margin:0;font-size:20px;font-weight:800;display:flex;align-items:center;gap:8px}
.dot{width:9px;height:9px;border-radius:50%;background:var(--ok);box-shadow:0 0 10px var(--ok)}
.card{background:var(--s1);border:1px solid var(--line);border-radius:18px;padding:16px;display:flex;flex-direction:column;gap:12px}
.card h2{margin:0;font-size:15.5px;font-weight:700}
.grid4{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px}
.stat{background:var(--s2);border:1px solid var(--line);border-radius:14px;padding:12px}
.stat small{display:block;font-size:11.5px;color:var(--mut)}
.stat strong{display:block;font-size:24px;font-weight:800;color:var(--acc);font-variant-numeric:tabular-nums}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
input,textarea,select,button{font-family:inherit;font-size:13.5px}
input,textarea,select{background:var(--s2);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:9px 12px;width:100%;min-width:0}
.btn{border:0;border-radius:999px;background:var(--acc);color:#120e24;font-weight:700;padding:8px 16px;min-height:38px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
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
.pill.bad{background:#3d1620;color:var(--bad)}
.pill.ok{background:#0b2d20;color:var(--ok)}
.pill.warn{background:#38290b;color:var(--warn)}
.self-box{background:var(--s2);border:1px solid var(--line);border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.chip{display:inline-flex;align-items:center;gap:7px;background:var(--s1);border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:12.5px;cursor:pointer;user-select:none;transition:border-color .15s,background .15s}
.chip:has(input:checked){background:#27214a;border-color:#7c5cfa;color:var(--ink)}
.chip input{width:auto;margin:0;accent-color:#a78bfa}
.msg{font-size:12.5px;min-height:1.2em;color:var(--mut)}
.msg.err{color:var(--bad)}.msg.ok{color:var(--ok)}.msg.warn{color:var(--warn)}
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
      <button type="button" data-t="bot">ربات و شبکه دانشگاه</button>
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
        <h2>راه‌اندازی خودکار ربات تلگرام (Bot Setup)</h2>
        <p class="msg">تنظیم Webhook، دکمه منو، دستورات و توضیحات ربات با یک کلیک (بعد از این آپدیت یک‌بار بزنید تا دستورات <code>/menu</code> و دکمه‌های اشتراک فعال شوند).</p>
        <form id="tgForm" class="row">
          <input id="webUrlInp" dir="ltr" placeholder="https://saliede11.github.io/aut-week-web/" style="flex:1">
          <button class="btn" type="submit">اعمال تنظیمات ربات</button>
        </form>
        <pre id="tgOut" dir="ltr" style="margin:0;font-size:11.5px;color:var(--mut);overflow-x:auto"></pre>
      </div>
      <div class="card">
        <h2>منوی هفتگی خودکار سلف‌ها (کارت شیشه‌ای تعاملی)</h2>
        <p class="msg">منوی هفتهٔ آینده در قالب <b>یک کارت شیشه‌ای تعاملی</b> با دکمهٔ جابه‌جایی روزها، فیلتر ناهار/شام و نمای تاشو «کل هفته» برای مشترکین ربات ارسال می‌شود.</p>
        <div class="grid4" id="menuStatsGrid"></div>
        <div class="self-box">
          <div class="row" style="justify-content:space-between">
            <strong style="font-size:13.5px">انتخاب سلف‌های مجاز برای ارسال</strong>
            <div class="row">
              <button class="btn sec sm" id="selvesAllBtn" type="button">انتخاب همه</button>
              <button class="btn sec sm" id="selvesNoneBtn" type="button">پاک کردن</button>
              <button class="btn sm" id="selvesSaveBtn" type="button">ذخیرهٔ سلف‌ها</button>
            </div>
          </div>
          <div class="chips" id="selvesList"><span class="msg">ابتدا یک‌بار «بررسی بدون ارسال (تست)» را بزنید تا فهرست سلف‌ها خوانده شود.</span></div>
          <div class="msg" id="selvesMsg">اگر هیچ سلفی انتخاب نشود، همهٔ سلف‌های خوانده‌شده ارسال می‌شوند. با انتخاب سلف‌های دلخواه می‌توانید سلف‌های برادران و خواهران را جدا کنید.</div>
        </div>
        <div class="row">
          <button class="btn" id="menuRunSendBtn" type="button">بررسی و ارسال الان</button>
          <button class="btn sec" id="menuRunTestBtn" type="button">بررسی بدون ارسال (تست)</button>
          <button class="btn sec" id="menuBroadcastBtn" type="button">ارسال مجدد آخرین منو</button>
        </div>
        <div class="msg" id="menuMsg"></div>
        <pre id="menuPreview" hidden style="margin:0;padding:12px;background:var(--s2);border:1px solid var(--line);border-radius:12px;font-family:inherit;font-size:12.5px;white-space:pre-wrap;max-height:320px;overflow-y:auto"></pre>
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
          <textarea id="botDmText" rows="4" maxlength="3800" placeholder="متن اطلاعیه را بنویسید... (مثلاً: مهلت رزرو سلف‌های هفته آینده تا چهارشنبه ساعت ۱۸ تمدید شد.)"></textarea>
          <div class="row" style="justify-content:space-between">
            <span class="msg" id="botDmCount">۰ / ۳۸۰۰ نویسه</span>
            <button class="btn" id="botDmSendBtn" type="submit">ارسال پیام به پی‌وی کاربران</button>
          </div>
          <div class="msg" id="botDmMsg"></div>
        </form>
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
let KEY=sessionStorage.getItem('pc_admin_key')||'',curTab='overview';

async function req(path,method,body){
  const r=await fetch(path,{method:method||'GET',headers:{'content-type':'application/json','authorization':'Bearer '+KEY},body:body?JSON.stringify(body):undefined});
  const j=await r.json().catch(()=>({}));
  if(r.status===401){sessionStorage.removeItem('pc_admin_key');KEY='';showLogin('کلید مدیریت نادرست است.');throw new Error('401');}
  return {ok:r.ok,status:r.status,body:j};
}
function showLogin(err){
  $('loginCard').hidden=false;$('panel').hidden=true;$('hdrAct').hidden=true;
  $('loginErr').textContent=err||'';
}
function fmtDate(ms){
  if(!ms)return '—';
  try{return new Intl.DateTimeFormat('fa-IR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(ms));}catch(_){return new Date(ms).toLocaleString();}
}
async function loadAll(){
  $('loginCard').hidden=true;$('panel').hidden=false;$('hdrAct').hidden=false;
  const [st,ms,dv,mn]=await Promise.all([req('/admin/stats'),req('/admin/messages'),req('/admin/devices'),req('/admin/menu-status')]);
  if(mn&&mn.ok){
    const m=mn.body;
    $('menuStatsGrid').innerHTML=[
      ['کل کاربران ربات',m.botUsers||0],
      ['مشترکین فعال منو',m.subscribers||0],
      ['آخرین هفتهٔ ارسالی',m.lastWeek||'—'],
      ['غذاهای انتخابی / کل',(m.filteredFoodCount||0)+' / '+(m.totalFoodCount||0)]
    ].map(x=>'<div class="stat"><small>'+x[0]+'</small><strong style="font-size:17px">'+esc(fa(x[1]))+'</strong></div>').join('');
    renderSelvesChips(m.availableSelves||[],m.selectedSelves||[]);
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
$('loginForm').onsubmit=async e=>{
  e.preventDefault();KEY=$('keyInp').value.trim();if(!KEY)return;
  sessionStorage.setItem('pc_admin_key',KEY);
  try{await loadAll();}catch(_){}
};
$('logoutBtn').onclick=()=>{sessionStorage.removeItem('pc_admin_key');KEY='';showLogin('');};
$('refreshBtn').onclick=()=>loadAll();
$('nav').onclick=e=>{
  const b=e.target.closest('button[data-t]');if(!b)return;curTab=b.dataset.t;
  document.querySelectorAll('#nav button').forEach(x=>x.classList.toggle('on',x===b));
  ['overview','messages','devices','bot'].forEach(t=>$('tab-'+t).hidden=t!==curTab);
};
$('annForm').onsubmit=async e=>{
  e.preventDefault();const text=$('annInp').value.trim();if(!text)return;
  const r=await req('/admin/announce','POST',{text});
  $('annMsg').className='msg '+(r.ok?'ok':'err');
  $('annMsg').textContent=r.ok?'اعلان با موفقیت در چت ارسال شد ✓':('خطا: '+(r.body.error||r.status));
  if(r.ok){$('annInp').value='';loadAll();}
};
$('clearMsgsBtn').onclick=async()=>{
  if(!confirm('آیا تمام پیام‌های فعال چت پاک شوند؟'))return;
  await req('/admin/clear-messages','POST',{});
  $('msgNotice').textContent='همه پیام‌ها پاک شدند.';loadAll();
};
document.addEventListener('click',async e=>{
  const del=e.target.closest('[data-delmsg]');if(del){await req('/admin/delete','POST',{id:Number(del.dataset.delmsg)});loadAll();return;}
  const ban=e.target.closest('[data-bandev]');if(ban){await req('/admin/ban','POST',{deviceId:ban.dataset.bandev});$('devNotice').textContent='کاربر مسدود شد.';loadAll();return;}
  const unb=e.target.closest('[data-unban]');if(unb){await req('/admin/unban','POST',{deviceId:unb.dataset.unban});$('devNotice').textContent='مسدودیت برداشته شد.';loadAll();return;}
  const rn=e.target.closest('[data-resetnick]');if(rn){await req('/admin/reset-nick','POST',{deviceId:rn.dataset.resetnick});$('devNotice').textContent='نام مستعار کاربر پاک شد تا نام جدید بسازد.';loadAll();}
});
$('tgForm').onsubmit=async e=>{
  e.preventDefault();$('tgOut').textContent='در حال ارسال به تلگرام...';
  const r=await req('/admin/tg-setup','POST',{webUrl:$('webUrlInp').value.trim()});
  $('tgOut').textContent=JSON.stringify(r.body,null,2);
};
$('probeBtn').onclick=async()=>{
  $('probeOut').textContent='در حال بررسی...';
  const r=await req('/admin/probe','POST',{url:$('probeUrlInp').value.trim()});
  $('probeOut').textContent=JSON.stringify(r.body,null,2);
};
$('syncUrlForm').onsubmit=async e=>{
  e.preventDefault();
  const u=$('syncUrlInp').value.trim().replace(/\\/+$/,'');
  $('syncUrlMsg').className='msg';$('syncUrlMsg').textContent='در حال ذخیره...';
  const r=await req('/admin/sync-url','POST',{syncUrl:u});
  $('syncUrlMsg').className='msg '+(r.ok?'ok':'err');
  $('syncUrlMsg').textContent=r.ok?(r.body.syncUrl?'آدرس برای همهٔ کاربران ذخیره و فعال شد ✓':'آدرس سرور پاک شد.'):('خطا: '+(r.body.error==='bad_url'?'آدرس باید با https:// معتبر شروع شود.':(r.body.error||r.status)));
  if(r.ok)$('syncUrlInp').value=r.body.syncUrl||'';
};
$('syncUrlClearBtn').onclick=async()=>{
  if(!confirm('آدرس سرور همگام‌سازی برای همهٔ کاربران پاک شود؟'))return;
  const r=await req('/admin/sync-url','POST',{syncUrl:''});
  $('syncUrlMsg').className='msg '+(r.ok?'ok':'err');
  $('syncUrlMsg').textContent=r.ok?'آدرس سرور همگام‌سازی پاک شد.':'خطا در پاک کردن آدرس';
  if(r.ok)$('syncUrlInp').value='';
};
$('syncCheckBtn').onclick=async()=>{
  const u=$('syncUrlInp').value.trim().replace(/\\/+$/,'');if(!u)return;
  $('syncUrlMsg').className='msg';$('syncUrlMsg').textContent='در حال تست...';
  try{const r=await fetch(u+'/health');const j=await r.json();$('syncUrlMsg').className='msg '+(j.ok?'ok':'err');$('syncUrlMsg').textContent=j.ok?'سرور همگام‌سازی سالم و فعال است ✓':'پاسخ نامعتبر';}
  catch(_){$('syncUrlMsg').className='msg err';$('syncUrlMsg').textContent='اتصال به سرور برقرار نشد (مطمئن شوید Start-Server.bat و تانل باز هستند).';}
};
let menuPollTimer=null;
function stopMenuPoll(){if(menuPollTimer){clearInterval(menuPollTimer);menuPollTimer=null;}}
function setMenuBtnsDisabled(dis){['menuRunSendBtn','menuRunTestBtn','menuBroadcastBtn'].forEach(id=>{const el=$(id);if(el)el.disabled=dis;});}
function mapMenuStatus(st){
  if(st==='sent')return {cls:'ok',txt:'بررسی انجام شد و منو برای مشترکین ارسال گردید ✓'};
  if(st==='preview_ok')return {cls:'ok',txt:'تست موفق بود ✓ پیش‌نمایش منوی استخراج‌شده در کادر زیر:'};
  if(st==='not_published')return {cls:'warn',txt:'منوی هفتهٔ بعد هنوز از سمت دانشگاه بارگذاری نشده است.'};
  if(st==='already_sent')return {cls:'ok',txt:'منوی این هفته قبلاً ارسال شده بود.'};
  if(st==='captcha_needed')return {cls:'err',txt:'ورود به سایت غذا نیاز به کپچا دارد؛ یک‌بار از داخل برنامه همگام‌سازی کنید و دوباره بزنید.'};
  if(st==='login_needed')return {cls:'err',txt:'نشست سایت غذا منقضی شده؛ یک‌بار از داخل برنامه وارد شوید.'};
  if(st==='no_vault')return {cls:'err',txt:'هیچ نشست ذخیره‌شده‌ای روی سرور لپ‌تاپ پیدا نشد؛ یک‌بار از داخل برنامه وصل شوید.'};
  if(st==='unconfigured')return {cls:'err',txt:'CHAT_SERVER_URL یا CHAT_ADMIN_KEY در فایل .env لپ‌تاپ تنظیم نشده است.'};
  return {cls:'err',txt:'خطا در بررسی منو: '+(st||'نامشخص')};
}
async function startMenuScan(dryRun){
  if(!dryRun&&!confirm('الان منوی هفتهٔ آینده از سایت غذا خوانده شده و برای همهٔ مشترکین فعال ربات ارسال شود؟'))return;
  stopMenuPoll();setMenuBtnsDisabled(true);
  $('menuPreview').hidden=true;
  $('menuMsg').className='msg';$('menuMsg').textContent='در حال ارسال فرمان به سرور لپ‌تاپ...';
  const r=await req('/admin/menu-trigger','POST',{force:true,dryRun:!!dryRun});
  if(!r.ok){
    setMenuBtnsDisabled(false);
    const err=r.body&&r.body.error;
    $('menuMsg').className='msg err';
    $('menuMsg').textContent=err==='no_sync_url'?'ابتدا در تب آمار و اعلان آدرس سرور لپ‌تاپ را ذخیره کنید.':err==='sync_unreachable'?'اتصال به سرور لپ‌تاپ برقرار نشد (Start-Server.bat و تانل باید باز باشند).':(r.status===401?'CHAT_ADMIN_KEY لپ‌تاپ با ADMIN_KEY کلودفلر برابر نیست.':('خطا: '+(err||r.status)));
    return;
  }
  $('menuMsg').textContent='در حال اسکن سلف‌ها روی لپ‌تاپ... (ممکن است ۲۰ تا ۵۰ ثانیه طول بکشد)';
  let tries=0;
  menuPollTimer=setInterval(async()=>{
    tries++;
    if(tries>40){stopMenuPoll();setMenuBtnsDisabled(false);$('menuMsg').className='msg err';$('menuMsg').textContent='زمان انتظار تمام شد؛ پنجرهٔ سرور لپ‌تاپ را بررسی کنید.';return;}
    try{
      const sr=await req('/admin/menu-remote-status');
      if(!sr.ok)return;
      const d=sr.body||{};
      if(d.running)return;
      stopMenuPoll();setMenuBtnsDisabled(false);
      const info=mapMenuStatus(d.lastStatus);
      $('menuMsg').className='msg '+info.cls;
      $('menuMsg').textContent=info.txt+(d.lastCount?' ('+fa(d.lastCount)+' مورد غذا)':'')+(d.lastError?' — '+d.lastError:'');
      if(d.lastPreview){$('menuPreview').textContent=d.lastPreview;$('menuPreview').hidden=false;}
      loadAll();
    }catch(_){}
  },2500);
}
function renderSelvesChips(available,selected){
  const box=$('selvesList');
  if(!available||!available.length){
    box.innerHTML='<span class="msg">ابتدا یک‌بار «بررسی بدون ارسال (تست)» را بزنید تا فهرست سلف‌ها خوانده شود.</span>';
    return;
  }
  const set=new Set(selected||[]);
  box.innerHTML=available.map(name=>'<label class="chip"><input type="checkbox" class="self-chk" value="'+esc(name)+'"'+(set.has(name)?' checked':'')+'><span>'+esc(name)+'</span></label>').join('');
}
$('selvesAllBtn').onclick=()=>{document.querySelectorAll('.self-chk').forEach(c=>c.checked=true);};
$('selvesNoneBtn').onclick=()=>{document.querySelectorAll('.self-chk').forEach(c=>c.checked=false);};
$('selvesSaveBtn').onclick=async()=>{
  const chosen=[...document.querySelectorAll('.self-chk:checked')].map(c=>c.value);
  $('selvesMsg').className='msg';$('selvesMsg').textContent='در حال ذخیره...';
  const r=await req('/admin/menu-selves','POST',{selectedSelves:chosen});
  $('selvesMsg').className='msg '+(r.ok?'ok':'err');
  $('selvesMsg').textContent=r.ok?(chosen.length?('ذخیره شد ✓ فقط '+fa(chosen.length)+' سلف انتخاب‌شده ارسال می‌شوند ('+fa(r.body.filteredFoodCount||0)+' مورد غذا).'):'ذخیره شد ✓ همهٔ سلف‌ها در ارسال لحاظ می‌شوند.'):('خطا در ذخیره: '+(r.body.error||r.status));
  if(r.ok)loadAll();
};
$('botDmText').addEventListener('input',()=>{
  const n=[...$('botDmText').value].length;
  $('botDmCount').textContent=fa(n)+' / ۳۸۰۰ نویسه';
});
$('botDmForm').onsubmit=async e=>{
  e.preventDefault();
  const text=$('botDmText').value.trim();
  if(!text){$('botDmMsg').className='msg err';$('botDmMsg').textContent='متن پیام را وارد کنید.';return;}
  const audience=$('botDmAudience').value;
  const label=audience==='menu_subs'?'فقط مشترکین فعال منو':'همهٔ کاربران ربات';
  if(!confirm('این پیام هم‌اکنون به پی‌وی تلگرام «'+label+'» ارسال شود؟'))return;
  $('botDmSendBtn').disabled=true;
  $('botDmMsg').className='msg';$('botDmMsg').textContent='در حال ارسال پیام‌ها در پی‌وی ربات...';
  try{
    const r=await req('/admin/bot-broadcast','POST',{text,audience,attachAppButton:$('botDmAppBtn').checked});
    $('botDmMsg').className='msg '+(r.ok?'ok':'err');
    if(r.ok){
      $('botDmMsg').textContent='ارسال انجام شد ✓ موفق: '+fa(r.body.sent||0)+' | ناموفق: '+fa(r.body.failed||0)+(r.body.removedBlocked?' | مسدودشده پاک‌شده: '+fa(r.body.removedBlocked):'');
      $('botDmText').value='';$('botDmCount').textContent='۰ / ۳۸۰۰ نویسه';
      loadAll();
    }else{
      const eCode=r.body&&r.body.error;
      $('botDmMsg').textContent='خطا: '+(eCode==='no_users'?'هنوز کاربری در ربات ثبت نشده است (یک‌بار /start بزنید).':(eCode||r.status));
    }
  }finally{$('botDmSendBtn').disabled=false;}
};
$('menuRunSendBtn').onclick=()=>startMenuScan(false);
$('menuRunTestBtn').onclick=()=>startMenuScan(true);
$('menuBroadcastBtn').onclick=async()=>{
  if(!confirm('آخرین منوی ذخیره‌شده (با فیلتر سلف‌های انتخاب‌شده) به‌صورت کارت شیشه‌ای برای مشترکین ارسال شود؟'))return;
  $('menuMsg').className='msg';$('menuMsg').textContent='در حال ارسال...';
  const r=await req('/admin/menu-broadcast','POST',{});
  $('menuMsg').className='msg '+(r.ok?'ok':'err');
  const eCode=r.body&&r.body.error;
  $('menuMsg').textContent=r.ok?('ارسال شد ✓ موفق: '+fa(r.body.sent||0)+' | ناموفق: '+fa(r.body.failed||0)+(r.body.mode==='interactive'?' (کارت شیشه‌ای)':'')):('خطا: '+(eCode==='no_menu'?'هنوز هیچ منویی ذخیره نشده است.':eCode==='empty_selected_selves'?'در سلف‌های انتخاب‌شده غذایی برای ارسال وجود ندارد.':(eCode||r.status)));
  if(r.ok)loadAll();
};
if(KEY)loadAll().catch(()=>{});
</script>
</body>
</html>`;
