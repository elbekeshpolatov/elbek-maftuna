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
    if (d.type === 'visit') {
      sheet_('Tashriflar').appendRow([new Date(), clean_(d.vid, 40), d.dev === 'mobile' ? 'telefon' : 'kompyuter']);
      return json_({ ok: true });
    }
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

  if (m.text && /^\/stat/.test(m.text)) {
    if (String(m.chat.id) === String(PROPS.getProperty('OWNER_CHAT_ID'))) tg_('sendMessage', { chat_id: m.chat.id, text: statsText_() });
    return;
  }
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
    sh.appendRow(name === 'Tilaklar' ? ['Vaqt', 'Ism', 'Tilak', "Ko'rinsin", 'Qayerdan'] : name === 'Tashriflar' ? ['Vaqt', 'Mehmon ID', 'Qurilma'] : ['Vaqt', 'Ism', 'Javob', 'Qayerdan']);
    sh.setFrozenRows(1);
    sh.getRange('1:1').setFontWeight('bold');
  }
  return sh;
}
function clean_(s, max) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max); }
function esc_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function whInfo() { Logger.log(UrlFetchApp.fetch(api_('getWebhookInfo'), { muteHttpExceptions: true }).getContentText().replace(/bot\d+:[^/]+/,'bot…')); }

/* ---------------- statistika (faqat egasi uchun) ---------------- */
function stats_() {
  const rows = n => { const sh = sheet_(n); return sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues() : []; };
  const v = rows('Tashriflar'), j = rows('Javoblar'), t = rows('Tilaklar');
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const uniq = new Set(v.map(r => r[1]));
  const today = v.filter(r => new Date(r[0]) >= day);
  const last = {}; j.forEach(r => { last[String(r[1]).trim().toLowerCase()] = r[2]; });
  const ans = Object.values(last);
  return { views: v.length, visitors: uniq.size, todayViews: today.length, todayVisitors: new Set(today.map(r => r[1])).size,
           phone: v.filter(r => r[2] === 'telefon').length, yes: ans.filter(a => a === 'Keladi').length,
           no: ans.filter(a => a === 'Kela olmaydi').length, wishes: t.length };
}
function statsText_() {
  const s = stats_();
  return '📊 <b>Taklifnoma statistikasi</b>\n\n' +
    '👀 Jami ochilgan: <b>' + s.views + '</b> marta\n' +
    '👤 Necha kishi ko\'rgan: <b>' + s.visitors + '</b>\n' +
    '📅 Bugun: ' + s.todayViews + ' marta, ' + s.todayVisitors + ' kishi\n' +
    '📱 Telefondan: ' + s.phone + ' marta\n\n' +
    '✅ Keladi: <b>' + s.yes + '</b>\n' +
    '❌ Kela olmaydi: <b>' + s.no + '</b>\n' +
    '💌 Tilaklar: <b>' + s.wishes + '</b>';
}
/** Bir marta ishga tushiriladi: Statistika varag'i, egasi ID si, sinov qatorini o'chirish */
function setupStats() {
  PROPS.setProperty('OWNER_CHAT_ID', '5532914144');
  sheet_('Tashriflar');
  const ss = SpreadsheetApp.openById('1KuVI51dI8wAkmXNFUsVh90DNpXBKg8EgrSTw-PCHjPk');
  const j = sheet_('Javoblar');
  for (let r = j.getLastRow(); r >= 2; r--) if (j.getRange(r, 2).getValue() === 'Sinov (Claude)') j.deleteRow(r);
  let st = ss.getSheetByName('Statistika');
  if (!st) st = ss.insertSheet('Statistika', 0);
  st.clear();
  st.getRange(1, 1, 9, 2).setValues([
    ['Ko\'rsatkich', 'Qiymat'],
    ['Jami ochilgan (marta)', '=MAX(COUNTA(Tashriflar!A2:A),0)'],
    ['Necha kishi ko\'rgan', '=IFERROR(COUNTUNIQUE(Tashriflar!B2:B),0)'],
    ['Bugun ochilgan', '=COUNTIF(Tashriflar!A2:A,">="&TODAY())'],
    ['Telefondan ochilgan', '=COUNTIF(Tashriflar!C2:C,"telefon")'],
    ['Keladi (javoblar)', '=COUNTIF(Javoblar!C2:C,"Keladi")'],
    ['Kela olmaydi (javoblar)', '=COUNTIF(Javoblar!C2:C,"Kela olmaydi")'],
    ['Tilaklar', '=COUNTA(Tilaklar!B2:B)'],
    ['Yangilangan', '=NOW()']
  ]);
  st.getRange('A1:B1').setFontWeight('bold'); st.setColumnWidth(1, 240); st.setFrozenRows(1);
  Logger.log(statsText_());
}
