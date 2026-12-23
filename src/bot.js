import { sha256 } from './core.js';

export const DEFAULT_WEB_URL = 'https://saliede11.github.io/aut-week-web/';
export const MENU_TITLE = 'برنامه هفتگی';

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const JALALI_MONTHS = ['', 'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const SHORT_DAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
const DAY_NAMES = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

const toFa = (s) => String(s == null ? '' : s).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
export const escapeHtml = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function fmtShortDate(dateStr) {
  const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(String(dateStr || '').trim());
  if (!m) return toFa(dateStr || '');
  return `${toFa(Number(m[3]))} ${JALALI_MONTHS[Number(m[2])] || toFa(m[2])}`;
}
function fmtDayTabLabel(day, active) {
  const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(String((day && day.date) || '').trim());
  const dName = (day && day.dayName) ? String(day.dayName).replace(/شنبه$/, '‌ش').replace(/^سه‌ش$/, 'س‌ش') : (SHORT_DAYS[day && day.dayIdx] || '');
  const base = day && day.dayName ? (day.dayName.length <= 6 ? day.dayName : dName) : dName;
  const num = m ? toFa(Number(m[3])) : '';
  const txt = [base, num].filter(Boolean).join(' ');
  return active ? `• ${txt} •` : txt;
}

export async function hookSecret(token) { return (await sha256('aw-hook|' + token)).slice(0, 48); }
export async function hookOk(headerValue, token) {
  if (!token || !headerValue) return false;
  return (await sha256(String(headerValue))) === (await sha256(await hookSecret(token)));
}

const TEXT = {
  start: 'سلام! این برنامهٔ هفتگی دانشگاه است: رزروهای غذا، استخر و باشگاه، مهلت کتاب‌ها و تمرین‌ها را در یک برنامه نشان می‌دهد.\n\n🍽 همچنین سه‌شنبه‌ها به‌محض باز شدن منوی هفتهٔ آیندهٔ سلف‌ها، یک کارت شیشه‌ای تعاملی برای مقایسهٔ ناهار و شام برایتان همین‌جا ارسال می‌شود.\n\nبرای شروع دکمهٔ زیر را بزنید.',
  help: 'راهنما:\n۱) دکمهٔ «باز کردن برنامه» را بزنید.\n۲) از «تنظیمات» ← «اتصال به سایت دانشگاه»، مراحل را دنبال کنید.\n۳) هر زمان بخواهید با /menu کارت شیشه‌ای آخرین منوی هفتگی سلف‌ها را باز کنید.\n\nبرنامه فقط می‌خواند و هیچ چیز را در حساب شما تغییر نمی‌دهد.',
  privacy: 'حریم خصوصی:\n• رمز دانشگاه شما به ربات یا سرور نمی‌رسد.\n• داده‌های دانشگاه روی گوشی شما می‌ماند و فقط رمزنگاری‌شده و موقت منتقل می‌شود.\n• چت با نام مستعار است و پیام‌ها بعد از ۲۴ ساعت پاک می‌شوند.\n• شناسهٔ چت فقط برای ارسال منوی هفتگی و اطلاعیه‌های مهم ربات ذخیره می‌شود (/menu_off برای لغو منوی خودکار).',
  menu_on: '✅ ارسال خودکار منوی هفتگی سلف‌ها فعال شد!\nهر سه‌شنبه به‌محض بارگذاری وعده‌های هفتهٔ آینده توسط دانشگاه، کارت شیشه‌ای مقایسهٔ ناهار و شام همین‌جا برایتان ارسال می‌شود.',
  menu_off: '🔕 ارسال خودکار منوی هفتگی غیرفعال شد.\nهر زمان دوباره خواستید می‌توانید با /menu_on فعالش کنید یا با /menu آخرین منو را دستی ببینید.',
  menu_empty: 'هنوز منوی هفتگی جدیدی ثبت نشده است. به‌محض باز شدن رزرو سلف‌های هفتهٔ آینده (معمولاً سه‌شنبه‌ها)، به‌صورت خودکار اینجا ارسال می‌شود.',
  other: 'برای باز کردن برنامه، دکمهٔ زیر را بزنید. دستورها: /menu ، /menu_on ، /menu_off ، /help و /privacy',
};

export function buildMenuKeyboard(webUrl = DEFAULT_WEB_URL, subscribed = true) {
  return {
    inline_keyboard: [
      [{ text: 'باز کردن برنامه', web_app: { url: webUrl } }],
      [subscribed
        ? { text: '🔕 لغو ارسال خودکار منو', callback_data: 'menu_unsub' }
        : { text: '🔔 فعال‌سازی ارسال خودکار منو', callback_data: 'menu_sub' }]
    ]
  };
}

export function parseMenuCallback(data) {
  const s = String(data || '').trim();
  const md = /^md:(w|\d{1,2}):([ald])$/.exec(s);
  if (md) {
    if (md[1] === 'w') return { kind: 'menu', view: 'week', dayIdx: 0, meal: 'a' };
    return { kind: 'menu', view: 'day', dayIdx: Number(md[1]), meal: md[2] };
  }
  const sub = /^menu_(sub|unsub)(?::(w|\d{1,2}):([ald]))?$/.exec(s);
  if (sub) {
    return {
      kind: 'sub',
      active: sub[1] === 'sub',
      hasMenuState: !!sub[2],
      view: sub[2] === 'w' ? 'week' : 'day',
      dayIdx: sub[2] && sub[2] !== 'w' ? Number(sub[2]) : 0,
      meal: sub[3] || 'a'
    };
  }
  return null;
}

export function buildInteractiveMenuView({ digest, filteredMenu, dayIdx = 0, meal = 'a', view = 'day', webUrl = DEFAULT_WEB_URL, subscribed = true }) {
  const days = Array.isArray(filteredMenu) ? filteredMenu : [];
  if (!days.length) return null;

  const safeMeal = (meal === 'l' || meal === 'd') ? meal : 'a';
  const safeView = view === 'week' ? 'week' : 'day';
  const safeIdx = Math.max(0, Math.min(days.length - 1, Number(dayIdx) || 0));
  const title = (digest && digest.title) ? digest.title : 'منوی هفتگی سلف‌ها';
  const note = (digest && digest.customNote) ? String(digest.customNote).trim() : '';

  const lines = [`🍽 <b>${escapeHtml(title)}</b>`];
  if (note) lines.push(`📌 <i>${escapeHtml(note)}</i>`);
  if (safeView === 'week') {
    lines.push('📋 <b>نمای خلاصهٔ کل هفته</b> (روی هر روز بزنید تا باز شود):');
    let usedLen = lines.join('\n').length;
    for (const d of days) {
      const dLabel = [d.dayName || DAY_NAMES[d.dayIdx] || '', fmtShortDate(d.date)].filter(Boolean).join(' ');
      const bodyLines = [];
      if (Array.isArray(d.lunch) && d.lunch.length) {
        bodyLines.push('☀️ <b>ناهار:</b>');
        for (const r of d.lunch) bodyLines.push(`▸ <b>${escapeHtml(r.self)}:</b> ${escapeHtml((r.foods || []).join(' | '))}`);
      }
      if (Array.isArray(d.dinner) && d.dinner.length) {
        bodyLines.push('🌙 <b>شام:</b>');
        for (const r of d.dinner) bodyLines.push(`▸ <b>${escapeHtml(r.self)}:</b> ${escapeHtml((r.foods || []).join(' | '))}`);
      }
      const block = `\n📅 <b>${escapeHtml(dLabel)}</b>\n<blockquote expandable>${bodyLines.join('\n')}</blockquote>`;
      if (usedLen + block.length > 3850) {
        lines.push('\n<i>... برای مشاهده کامل روزهای بعدی از دکمه‌های بالا استفاده کنید.</i>');
        break;
      }
      lines.push(block);
      usedLen += block.length;
    }
  } else {
    const d = days[safeIdx];
    const dLabel = [d.dayName || DAY_NAMES[d.dayIdx] || '', fmtShortDate(d.date)].filter(Boolean).join(' ');
    lines.push(`━━━━━━━━━━━━━━`);
    lines.push(`📅 <b>${escapeHtml(dLabel)}</b>`);

    const showLunch = safeMeal === 'a' || safeMeal === 'l';
    const showDinner = safeMeal === 'a' || safeMeal === 'd';
    let hasAny = false;

    if (showLunch && Array.isArray(d.lunch) && d.lunch.length) {
      hasAny = true;
      const rows = d.lunch.map((r) => `▸ <b>${escapeHtml(r.self)}:</b> ${escapeHtml((r.foods || []).join(' | '))}`);
      lines.push(`\n☀️ <b>ناهار</b>\n<blockquote>${rows.join('\n')}</blockquote>`);
    }
    if (showDinner && Array.isArray(d.dinner) && d.dinner.length) {
      hasAny = true;
      const rows = d.dinner.map((r) => `▸ <b>${escapeHtml(r.self)}:</b> ${escapeHtml((r.foods || []).join(' | '))}`);
      lines.push(`\n🌙 <b>شام</b>\n<blockquote>${rows.join('\n')}</blockquote>`);
    }
    if (!hasAny) {
      lines.push('\n<blockquote>برای این وعده غذایی در سلف‌های انتخاب‌شده ثبت نشده است.</blockquote>');
    }
    lines.push('\n<i>با دکمه‌های شیشه‌ای زیر روز یا وعده را جابه‌جا کنید.</i>');
  }

  // Build crisp glass inline keyboard
  const keyboard = [];
  const dayButtons = days.slice(0, 7).map((d, i) => ({
    text: fmtDayTabLabel(d, safeView === 'day' && i === safeIdx),
    callback_data: `md:${i}:${safeMeal}`
  }));
  // Split day buttons into balanced rows (3 or 4 per row)
  if (dayButtons.length <= 4) {
    keyboard.push(dayButtons);
  } else {
    const firstRow = Math.ceil(dayButtons.length / 2);
    keyboard.push(dayButtons.slice(0, firstRow));
    keyboard.push(dayButtons.slice(firstRow));
  }

  // Meal filter + full week summary toggle row
  keyboard.push([
    { text: (safeView === 'day' && safeMeal === 'a') ? '• همه •' : 'همه', callback_data: `md:${safeIdx}:a` },
    { text: (safeView === 'day' && safeMeal === 'l') ? '• ☀️ ناهار •' : '☀️ ناهار', callback_data: `md:${safeIdx}:l` },
    { text: (safeView === 'day' && safeMeal === 'd') ? '• 🌙 شام •' : '🌙 شام', callback_data: `md:${safeIdx}:d` },
    { text: safeView === 'week' ? '• 📋 کل هفته •' : '📋 کل هفته', callback_data: 'md:w:a' }
  ]);

  const subState = safeView === 'week' ? 'w:a' : `${safeIdx}:${safeMeal}`;
  keyboard.push([
    { text: '📱 باز کردن برنامه', web_app: { url: webUrl } },
    subscribed
      ? { text: '🔔 یادآور: روشن', callback_data: `menu_unsub:${subState}` }
      : { text: '🔕 یادآور: خاموش', callback_data: `menu_sub:${subState}` }
  ]);

  return {
    text: lines.join('\n').slice(0, 4090),
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    reply_markup: { inline_keyboard: keyboard }
  };
}

export function parseCommand(update) {
  const m = update && update.message;
  if (!m || !m.chat || m.chat.type !== 'private' || typeof m.text !== 'string') return null;
  const cmd = (m.text.trim().split(/\s+/)[0] || '').split('@')[0].toLowerCase();
  return { chatId: m.chat.id, cmd };
}

export function reply(update, webUrl = DEFAULT_WEB_URL, subscribed = true) {
  const parsed = parseCommand(update);
  if (!parsed) return null;
  const { chatId, cmd } = parsed;
  const key = cmd === '/start' ? 'start'
    : cmd === '/help' ? 'help'
    : cmd === '/privacy' ? 'privacy'
    : cmd === '/menu_on' ? 'menu_on'
    : cmd === '/menu_off' ? 'menu_off'
    : 'other';
  return {
    chat_id: chatId,
    text: TEXT[key],
    reply_markup: buildMenuKeyboard(webUrl, cmd === '/menu_off' ? false : (cmd === '/menu_on' ? true : subscribed)),
  };
}

export { TEXT as BOT_TEXT };

function isBlockedErr(res) {
  return res.errorCode === 403 || /blocked|deactivated|chat not found/i.test(res.description || '');
}

export async function tgApi(token, method, payload, f = fetch) {
  try {
    const r = await f('https://api.telegram.org/bot' + token + '/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    return { ok: !!j.ok, errorCode: j.error_code || r.status, description: j.ok ? '' : String(j.description || ('HTTP ' + r.status)).slice(0, 160) };
  } catch (e) {
    return { ok: false, errorCode: 0, description: 'network' };
  }
}

export async function sendMenuChunks(token, chatId, messages, webUrl = DEFAULT_WEB_URL, subscribed = true, f = fetch) {
  let blocked = false;
  let allOk = true;
  for (let i = 0; i < messages.length; i++) {
    const isLast = i === messages.length - 1;
    const payload = {
      chat_id: chatId,
      text: messages[i],
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(isLast ? { reply_markup: buildMenuKeyboard(webUrl, subscribed) } : {})
    };
    const res = await tgApi(token, 'sendMessage', payload, f);
    if (!res.ok) {
      allOk = false;
      if (isBlockedErr(res)) blocked = true;
      break;
    }
  }
  return { ok: allOk, blocked };
}

export async function broadcastMenuDigest(token, chatIds, messages, webUrl = DEFAULT_WEB_URL, f = fetch) {
  let sent = 0, failed = 0;
  const blockedIds = [];
  for (let i = 0; i < chatIds.length; i++) {
    const cid = chatIds[i];
    const r = await sendMenuChunks(token, cid, messages, webUrl, true, f);
    if (r.ok) sent++;
    else {
      failed++;
      if (r.blocked) blockedIds.push(cid);
    }
    if (i < chatIds.length - 1 && i % 20 === 19) {
      await new Promise((res) => setTimeout(res, 1000));
    }
  }
  return { sent, failed, blockedIds };
}

export async function broadcastInteractiveMenu(token, chatIds, viewPayload, f = fetch) {
  let sent = 0, failed = 0;
  const blockedIds = [];
  for (let i = 0; i < chatIds.length; i++) {
    const cid = chatIds[i];
    const res = await tgApi(token, 'sendMessage', { chat_id: cid, ...viewPayload }, f);
    if (res.ok) sent++;
    else {
      failed++;
      if (isBlockedErr(res)) blockedIds.push(cid);
    }
    if (i < chatIds.length - 1 && i % 20 === 19) {
      await new Promise((res) => setTimeout(res, 1000));
    }
  }
  return { sent, failed, blockedIds };
}

export async function broadcastAnnouncement(token, chatIds, rawText, { webUrl = DEFAULT_WEB_URL, attachAppButton = true, f = fetch } = {}) {
  const safe = escapeHtml(String(rawText || '').trim()).slice(0, 3850);
  const text = `📣 <b>اطلاعیهٔ مدیریت PolyCobs</b>\n\n${safe}`;
  const markup = attachAppButton ? { inline_keyboard: [[{ text: '📱 باز کردن برنامه', web_app: { url: webUrl } }]] } : undefined;
  let sent = 0, failed = 0;
  const blockedIds = [];
  for (let i = 0; i < chatIds.length; i++) {
    const cid = chatIds[i];
    const payload = {
      chat_id: cid,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(markup ? { reply_markup: markup } : {})
    };
    const res = await tgApi(token, 'sendMessage', payload, f);
    if (res.ok) sent++;
    else {
      failed++;
      if (isBlockedErr(res)) blockedIds.push(cid);
    }
    if (i < chatIds.length - 1 && i % 20 === 19) {
      await new Promise((res) => setTimeout(res, 1000));
    }
  }
  return { sent, failed, blockedIds };
}

export async function setup({ token, webUrl = DEFAULT_WEB_URL, hookUrl }, f = fetch) {
  const secret = await hookSecret(token);
  const calls = [
    ['setWebhook', { url: hookUrl, secret_token: secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true }],
    ['setMyCommands', { commands: [
      { command: 'start', description: 'شروع و باز کردن برنامه' },
      { command: 'menu', description: 'کارت شیشه‌ای منوی هفتگی سلف‌ها' },
      { command: 'menu_on', description: 'فعال‌سازی ارسال خودکار منو (سه‌شنبه‌ها)' },
      { command: 'menu_off', description: 'لغو ارسال خودکار منو' },
      { command: 'help', description: 'راهنمای کوتاه' },
      { command: 'privacy', description: 'حریم خصوصی' }
    ] }],
    ['setChatMenuButton', { menu_button: { type: 'web_app', text: MENU_TITLE, web_app: { url: webUrl } } }],
    ['setMyShortDescription', { short_description: 'برنامهٔ هفتگی دانشگاه و مقایسه شیشه‌ای منوی سلف‌ها' }],
    ['setMyDescription', { description: 'رزروهای غذا، استخر و باشگاه، مهلت کتاب‌ها و تمرین‌ها + کارت شیشه‌ای تعاملی منوی هفتگی سلف‌ها سه‌شنبه‌ها در ربات.' }],
  ];
  const out = {};
  for (const [name, payload] of calls) out[name] = await tgApi(token, name, payload, f);
  return out;
}
