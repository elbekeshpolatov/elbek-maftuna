/**
 * Elbek & Maftuna — taklifnoma backend + Telegram bot (Google Apps Script)
 *
 *  Sayt  → tilak/javob → Google Sheets → Telegram guruh
 *  Bot   → mehmon botga tilak yoki rasm yozadi → Sheets + Telegram guruh
 *
 * Script Properties:
 *   BOT_TOKEN      — @BotFather bergan token
 *   GROUP_CHAT_ID  — rasmlar guruhining ID si (findChatId bilan topiladi)
 *   RSVP_CHAT_ID   — (ixtiyoriy) "Kelaman / Bora olmayman" javoblari keladigan chat
 */
const PROPS = PropertiesService.getScriptProperties();

function doGet(e) {
  const sh = sheet_('Tilaklar');
  const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues() : [];
  const wishes = rows
    .filter(r => r[3] !== false && String(r[3]).toUpperCase() !== 'FALSE')
    .map(r => ({ time: new Date(r[0]).toISOString(), name: String(r[1]), text: String(r[2]) }))
    .reverse();
  return json_({ ok: true, wishes });
}

function doPost(e) {
  let d = {};
  try { d = JSON.parse((e.postData && e.postData.contents) || '{}'); } catch (x) {}
  if (d.update_id !== undefined) { handleTelegram_(d); return HtmlService.createHtmlOutput('ok'); }

  const lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    const name = clean_(d.name, 40);
    if (name.length < 2) return json_({ ok: false, error: 'name' });
    if (d.type === 'rsvp') {
      const answer = d.answer === 'Keladi' ? 'Keladi' : 'Kela olmaydi';
      sheet_('Javoblar').appendRow([new Date(), name, answer, 'sayt']);
      const chat = PROPS.getProperty('RSVP_CHAT_ID');
      if (chat) tg_('sendMessage', { chat_id: chat, text: (answer === 'Keladi' ? '✅ ' : '❌ ') + '<b>' + esc_(name) + '</b> — ' + answer });
      return json_({ ok: true });
    }
    if (d.type === 'wish') {
      const text = clean_(d.text, 400);
      if (text.length < 3) return json_({ ok: false, error: 'text' });
      saveWish_(name, text, 'sayt');
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'type' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- Telegram bot ---------------- */
function handleTelegram_(u) {
  const cache = CacheService.getScriptCache();
  if (cache.get('u' + u.update_id)) return;          // takror kelgan xabarni o'tkazib yuborish
  cache.put('u' + u.update_id, '1', 21600);

  const m = u.message;
  if (!m || !m.chat || m.chat.type !== 'private') return;
  const name = clean_([m.from.first_name, m.from.last_name].filter(Boolean).join(' '), 40) || 'Mehmon';
  const group = PROPS.getProperty('GROUP_CHAT_ID');

  if (m.text && /^\/start/.test(m.text)) {
    tg_('sendMessage', { chat_id: m.chat.id, text:
      "Assalomu alaykum! 🤍\n\n<b>Elbek &amp; Maftuna</b> nikoh to'yi botiga xush kelibsiz.\n\n" +
      "✍️ Kelin-kuyovga tilagingizni shu yerga yozing — u ismingiz bilan to'y guruhiga va taklifnoma saytiga yetkaziladi.\n" +
      "📷 To'y rasmlari va videolarini ham shu yerga yuborishingiz mumkin." });
    return;
  }
  if (m.text) {
    const text = clean_(m.text, 400);
    if (text.length < 3) return;
    saveWish_(name, text, 'bot');
    tg_('sendMessage', { chat_id: m.chat.id, text: "Rahmat! Tilagingiz kelin-kuyovga yetkazildi 🤍" });
    return;
  }
  if (group && (m.photo || m.video || m.document || m.voice || m.video_note)) {
    tg_('copyMessage', { chat_id: group, from_chat_id: m.chat.id, message_id: m.message_id,
      caption: '📷 <b>' + esc_(name) + '</b>' + (m.caption ? ': ' + esc_(clean_(m.caption, 300)) : '') });
    tg_('sendMessage', { chat_id: m.chat.id, text: "Rahmat! Rasmingiz guruhga yuborildi 📷" });
  }
}

function saveWish_(name, text, from) {
  sheet_('Tilaklar').appendRow([new Date(), name, text, true, from]);
  const group = PROPS.getProperty('GROUP_CHAT_ID');
  if (group) tg_('sendMessage', { chat_id: group, text: '💌 <b>' + esc_(name) + '</b> tilagi:\n\n' + esc_(text) });
}

/* ---------------- sozlash funksiyalari ---------------- */
function setup() { sheet_('Javoblar'); sheet_('Tilaklar'); Logger.log('Varaqlar tayyor.'); }

/** Botni guruhga qo'shib, guruhga xabar yozgach ishga tushiring — guruh ID si logga chiqadi */
function findChatId() {
  const r = UrlFetchApp.fetch(api_('deleteWebhook'), { muteHttpExceptions: true });
  const j = JSON.parse(UrlFetchApp.fetch(api_('getUpdates'), { muteHttpExceptions: true }).getContentText());
  const seen = {};
  (j.result || []).forEach(u => {
    const m = u.message || u.my_chat_member || u.channel_post || {};
    const c = m.chat;
    if (c && !seen[c.id]) { seen[c.id] = 1; Logger.log(c.id + '  —  ' + (c.title || c.username || c.first_name) + '  (' + c.type + ')'); }
  });
  if (!Object.keys(seen).length) Logger.log("Topilmadi: botni guruhga qo'shing, guruhga xabar yozing va qayta urining.");
}

/** Deploy qilingandan keyin bir marta ishga tushiring: bot xabarlarini shu skriptga ulaydi */
function setWebhook() {
  const url = 'https://script.google.com/macros/s/AKfycbzez9EnCXkyYKhlsVwvgqoor6r0ZRdhrYz6EigcF_iXYn7vSiUsjFkf6nm07_ADY9_b/exec';
  Logger.log(UrlFetchApp.fetch(api_('setWebhook') + '?drop_pending_updates=true&url=' + encodeURIComponent(url), { muteHttpExceptions: true }).getContentText());
}

function testTelegram() {
  tg_('sendMessage', { chat_id: PROPS.getProperty('GROUP_CHAT_ID'), text: "✨ Taklifnoma ulandi! Mehmonlar tilaklari shu yerga keladi." });
}

/* ---------------- yordamchilar ---------------- */
function api_(method) { return 'https://api.telegram.org/bot' + PROPS.getProperty('BOT_TOKEN') + '/' + method; }
function tg_(method, payload) {
  if (!PROPS.getProperty('BOT_TOKEN') || !payload.chat_id) return;
  payload.parse_mode = 'HTML';
  payload.chat_id = String(payload.chat_id);
  if (payload.from_chat_id !== undefined) payload.from_chat_id = String(payload.from_chat_id);
  if (payload.message_id !== undefined) payload.message_id = String(payload.message_id);
  const r = UrlFetchApp.fetch(api_(method), { method: 'post', muteHttpExceptions: true, payload: payload });
  if (r.getResponseCode() !== 200) console.log(method + ' ' + r.getContentText().slice(0, 300));
}
function sheet_(name) {
  const ss = SpreadsheetApp.openById('1KuVI51dI8wAkmXNFUsVh90DNpXBKg8EgrSTw-PCHjPk');
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(name === 'Tilaklar' ? ['Vaqt', 'Ism', 'Tilak', "Ko'rinsin", 'Qayerdan'] : ['Vaqt', 'Ism', 'Javob', 'Qayerdan']);
    sh.setFrozenRows(1);
    sh.getRange('1:1').setFontWeight('bold');
  }
  return sh;
}
function clean_(s, max) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max); }
function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function whInfo() { Logger.log(UrlFetchApp.fetch(api_('getWebhookInfo'), { muteHttpExceptions: true }).getContentText().replace(/bot\d+:[^/]+/,'bot…')); }
