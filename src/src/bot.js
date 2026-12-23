import { sha256 } from './core.js';

export const DEFAULT_WEB_URL = 'https://saliede11.github.io/aut-week-web/';
export const MENU_TITLE = 'برنامه هفتگی';

export async function hookSecret(token) { return (await sha256('aw-hook|' + token)).slice(0, 48); }
export async function hookOk(headerValue, token) {
  if (!token || !headerValue) return false;
  return (await sha256(String(headerValue))) === (await sha256(await hookSecret(token)));
}

const TEXT = {
  start: 'سلام! این برنامهٔ هفتگی دانشگاه است: رزروهای غذا، استخر و باشگاه، مهلت کتاب‌ها و تمرین‌ها را در یک برنامه نشان می‌دهد.\n\n🍽 همچنین سه‌شنبه‌ها به‌محض باز شدن منوی هفتهٔ آیندهٔ سلف‌ها، جدول مقایسهٔ ناهار و شام همهٔ سلف‌ها برایتان همین‌جا ارسال می‌شود.\n\nبرای شروع دکمهٔ زیر را بزنید.',
  help: 'راهنما:\n۱) دکمهٔ «باز کردن برنامه» را بزنید.\n۲) از «تنظیمات» ← «اتصال به سایت دانشگاه»، مراحل را دنبال کنید.\n۳) هر زمان بخواهید با /menu آخرین منوی هفتگی سلف‌ها را همین‌جا ببینید.\n\nبرنامه فقط می‌خواند و هیچ چیز را در حساب شما تغییر نمی‌دهد.',
  privacy: 'حریم خصوصی:\n• رمز دانشگاه شما به ربات یا سرور نمی‌رسد.\n• داده‌های دانشگاه روی گوشی شما می‌ماند و فقط رمزنگاری‌شده و موقت منتقل می‌شود.\n• چت با نام مستعار است و پیام‌ها بعد از ۲۴ ساعت پاک می‌شوند.\n• فقط اگر ارسال خودکار منو را فعال بگذارید شناسهٔ چت برای ارسال منو ذخیره می‌شود (/menu_off برای لغو).',
  menu_on: '✅ ارسال خودکار منوی هفتگی سلف‌ها فعال شد!\nهر سه‌شنبه به‌محض بارگذاری وعده‌های هفتهٔ آینده توسط دانشگاه، جدول مقایسهٔ ناهار و شام همهٔ سلف‌ها همین‌جا برایتان ارسال می‌شود.',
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
      if (res.errorCode === 403 || /blocked|deactivated|chat not found/i.test(res.description || '')) {
        blocked = true;
      }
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

export async function setup({ token, webUrl = DEFAULT_WEB_URL, hookUrl }, f = fetch) {
  const secret = await hookSecret(token);
  const calls = [
    ['setWebhook', { url: hookUrl, secret_token: secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true }],
    ['setMyCommands', { commands: [
      { command: 'start', description: 'شروع و باز کردن برنامه' },
      { command: 'menu', description: 'مشاهده آخرین منوی هفتگی سلف‌ها' },
      { command: 'menu_on', description: 'فعال‌سازی ارسال خودکار منو (سه‌شنبه‌ها)' },
      { command: 'menu_off', description: 'لغو ارسال خودکار منو' },
      { command: 'help', description: 'راهنمای کوتاه' },
      { command: 'privacy', description: 'حریم خصوصی' }
    ] }],
    ['setChatMenuButton', { menu_button: { type: 'web_app', text: MENU_TITLE, web_app: { url: webUrl } } }],
    ['setMyShortDescription', { short_description: 'برنامهٔ هفتگی دانشگاه و مقایسه منوی سلف‌ها در یک نگاه' }],
    ['setMyDescription', { description: 'رزروهای غذا، استخر و باشگاه، مهلت کتاب‌ها و تمرین‌ها + ارسال خودکار منوی هفتگی سلف‌ها سه‌شنبه‌ها در ربات.' }],
  ];
  const out = {};
  for (const [name, payload] of calls) out[name] = await tgApi(token, name, payload, f);
  return out;
}
