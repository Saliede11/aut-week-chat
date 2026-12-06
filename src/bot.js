// The Telegram bot's own small part: it answers /start, /help and /privacy with a short message and an "open the app" button,
// and sets up its own menu, commands and description (one admin call), so nothing has to be done by hand in @BotFather.
// It keeps nothing: no chat id, no user id and no message text is stored or logged.
import { sha256 } from './core.js';

export const DEFAULT_WEB_URL = 'https://saliede11.github.io/aut-week-web/';
export const MENU_TITLE = 'برنامه هفتگی';

// Telegram sends this value back in a header with every update; only our own setup call knows it (it derives from the token)
export async function hookSecret(token) { return (await sha256('aw-hook|' + token)).slice(0, 48); }
export async function hookOk(headerValue, token) {
  if (!token || !headerValue) return false;
  return (await sha256(String(headerValue))) === (await sha256(await hookSecret(token)));
}

const TEXT = {
  start: 'سلام! این برنامهٔ هفتگی دانشگاه است: رزروهای غذا، استخر و باشگاه، مهلت کتاب‌ها و تمرین‌ها را در یک برنامه نشان می‌دهد.\n\nبرای شروع دکمهٔ زیر را بزنید. اتصال به سایت‌های دانشگاه را بعداً از بخش «تنظیمات» برنامه انجام می‌دهید.',
  help: 'راهنما:\n۱) دکمهٔ «باز کردن برنامه» را بزنید.\n۲) از «تنظیمات» ← «اتصال به سایت دانشگاه»، مراحل را دنبال کنید.\n۳) بعد از اتصال، رزروها و مهلت‌ها در برنامهٔ هفتگی دیده می‌شوند.\n\nبرنامه فقط می‌خواند و هیچ چیز را در حساب شما تغییر نمی‌دهد.',
  privacy: 'حریم خصوصی:\n• رمز دانشگاه شما به ربات یا سرور نمی‌رسد.\n• داده‌های دانشگاه روی گوشی شما می‌ماند و فقط رمزنگاری‌شده و موقت منتقل می‌شود.\n• چت با نام مستعار است و پیام‌ها بعد از ۲۴ ساعت پاک می‌شوند.\n• این ربات پیام‌های شما را ذخیره نمی‌کند.',
  other: 'برای باز کردن برنامه، دکمهٔ زیر را بزنید. دستورها: /help و /privacy',
};

// returns the message to send back, or null (groups, channels, edits and other updates are ignored)
export function reply(update, webUrl = DEFAULT_WEB_URL) {
  const m = update && update.message;
  if (!m || !m.chat || m.chat.type !== 'private' || typeof m.text !== 'string') return null;
  const cmd = (m.text.trim().split(/\s+/)[0] || '').split('@')[0].toLowerCase();
  const key = cmd === '/start' ? 'start' : cmd === '/help' ? 'help' : cmd === '/privacy' ? 'privacy' : 'other';
  return {
    chat_id: m.chat.id,
    text: TEXT[key],
    reply_markup: { inline_keyboard: [[{ text: 'باز کردن برنامه', web_app: { url: webUrl } }]] },
  };
}

export async function tgApi(token, method, payload, f = fetch) {
  try {
    const r = await f('https://api.telegram.org/bot' + token + '/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    return { ok: !!j.ok, description: j.ok ? '' : String(j.description || ('HTTP ' + r.status)).slice(0, 160) };
  } catch (e) {
    return { ok: false, description: 'network' };
  }
}

// one admin call that configures the bot: webhook, commands, menu button and texts
export async function setup({ token, webUrl = DEFAULT_WEB_URL, hookUrl }, f = fetch) {
  const secret = await hookSecret(token);
  const calls = [
    ['setWebhook', { url: hookUrl, secret_token: secret, allowed_updates: ['message'], drop_pending_updates: true }],
    ['setMyCommands', { commands: [{ command: 'start', description: 'شروع و باز کردن برنامه' }, { command: 'help', description: 'راهنمای کوتاه' }, { command: 'privacy', description: 'حریم خصوصی' }] }],
    ['setChatMenuButton', { menu_button: { type: 'web_app', text: MENU_TITLE, web_app: { url: webUrl } } }],
    ['setMyShortDescription', { short_description: 'برنامهٔ هفتگی دانشگاه: رزرو غذا، استخر، باشگاه، کتاب‌ها و درس‌ها در یک نگاه' }],
    ['setMyDescription', { description: 'رزروهای غذا، استخر و باشگاه و مهلت کتاب‌ها و تمرین‌ها را در یک برنامهٔ هفتگی ببینید. برنامه فقط می‌خواند و رمز شما را نمی‌گیرد.' }],
  ];
  const out = {};
  for (const [name, payload] of calls) out[name] = await tgApi(token, name, payload, f);
  return out;
}
