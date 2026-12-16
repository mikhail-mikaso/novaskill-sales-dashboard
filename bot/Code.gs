/**
 * Задача №2: Telegram-бот с автоматической записью e-mail в Google Таблицу (лист «Задача 2»)
 * + Автоматическое оформление листа «Задание №1» в этой же таблице.
 *
 * Архитектура: Google Apps Script + 24/7 облачный поллинг getUpdates (1-минутный триггер Google).
 * Надёжно обходит ограничение HTTP 302 Redirect у Google Apps Script Web App без внешних серверов.
 *
 * Быстрый запуск:
 * 1. Вставьте BOT_TOKEN (от @BotFather) в CONFIG ниже (или в Script Properties).
 * 2. Запустите setupSpreadsheet() — создадутся и оформятся листы «Задание №1» и «Задача 2».
 * 3. Запустите switchToPollingMode() — удалит старый вебхук и обработает текущую очередь.
 * 4. В разделе «Триггеры» добавьте триггер по времени для pollTelegramUpdates — «По минутам / Каждую минуту».
 */

const CONFIG = {
  BOT_TOKEN: 'PASTE_TELEGRAM_BOT_TOKEN_HERE',
  WEB_APP_URL: 'PASTE_WEB_APP_URL_HERE',

  SHEET_TASK_1: 'Задание №1',
  SHEET_TASK_2: 'Задача 2',
  TIMEZONE: 'Europe/Moscow',

  TASK_1_INFO: {
    liveUrl: 'https://mikhail-mikaso.github.io/novaskill-sales-dashboard/',
    sourceUrl: 'https://github.com/mikhail-mikaso/novaskill-sales-dashboard',
    summary:
      'Рекомендуется поэтапный переход на собственный отдел продаж за 6–8 недель вместо работы на аутсорсе. ' +
      'За июнь–август 2026 поток почти удвоился (92 → 176 тёплых и 9 → 18 горячих в день), но подрядчик при 12 менеджерах тратит 57 ч/день (+19% к нужным 48 ч) и даёт медиану ответа 8 ч 40 мин, оставляя 65% обращений на автоматике и теряя горячие заявки с конверсией 43% (в 6,1× выше тёплых, ~39% всех оплат). ' +
      'Для покрытия 48 полезных ч/день при графике 5/2 достаточно ядра из 12 штатных менеджеров (база 10 чел. + резерв при явке 85%) со схемой смен 10:00–19:00 и 14:00–23:00 под вечерний прайм 18:30–22:30 (плотность ×8,9), а 2-дневные пики запусков закрываются сдвигом выходных до 10–11 чел.',
    workTime: '~1,5 часа',
    tools:
      'Antigravity (Gemini / Claude), Nano Banana (серия 3D-иллюстраций высокого разрешения), 60fps GPU-анимации, ' +
      'HTML5 / CSS3 / Vanilla JS + SVG + Web Audio API (саундтрек и UI-звуки), ' +
      'Google Apps Script (24/7 обработчик Telegram-бота), Telegram Bot API, Google Sheets, GitHub Pages',
  },
};

const EMAIL_REGEX =
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+/g;

function extractEmails(text) {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(EMAIL_REGEX) || [];
  const seen = {};
  const result = [];

  for (let i = 0; i < matches.length; i++) {
    const cleaned = matches[i].trim().toLowerCase().replace(/^\.+|\.+$/g, '');
    if (!cleaned || cleaned.indexOf('..') !== -1) continue;
    const parts = cleaned.split('@');
    if (parts.length !== 2) continue;
    const tld = parts[1].split('.').pop();
    if (!tld || tld.length < 2) continue;
    if (!seen[cleaned]) {
      seen[cleaned] = true;
      result.push(cleaned);
    }
  }
  return result;
}

function processTelegramUpdate(update) {
  if (!update) return { ignored: 'empty_update' };

  const message = update.message || update.edited_message;
  if (!message || !message.chat || !message.chat.id) {
    return { ignored: 'non_message_update' };
  }

  const chatId = message.chat.id;
  const rawText = (message.text || message.caption || '').trim();

  if (/^\/(start|help)(\s|$|@)/i.test(rawText)) {
    sendTelegramMessage(
      chatId,
      '<b>Привет! Я бот для сбора e-mail в Google Таблицу.</b>\n\n' +
        'Отправьте любой e-mail (можно просто адресом или внутри сообщения) — я автоматически запишу его на лист <b>«' +
        CONFIG.SHEET_TASK_2 +
        '»</b>.\n\n' +
        'Пример: <code>ivan.petrov@novaskill.ru</code>'
    );
    return { handled: 'command' };
  }

  const emails = extractEmails(rawText);

  if (emails.length === 0) {
    sendTelegramMessage(
      chatId,
      '⚠️ Не нашёл корректный e-mail в сообщении.\n\n' +
        'Отправьте адрес в формате <code>name@example.com</code> — можно просто почту или текст, содержащий e-mail.'
    );
    return { handled: 'no_email' };
  }

  const savedStatuses = appendEmailsToSheet(emails, message, rawText);

  const listHtml = savedStatuses
    .map(function (item) {
      const mark = item.isRepeat ? ' <i>(повтор — также записан)</i>' : '';
      return '• <code>' + escapeHtml(item.email) + '</code>' + mark;
    })
    .join('\n');

  const title =
    savedStatuses.length === 1
      ? '✅ E-mail сохранён в Google Таблицу (лист «' + CONFIG.SHEET_TASK_2 + '»):'
      : '✅ Сохранено адресов: ' + savedStatuses.length + ' (лист «' + CONFIG.SHEET_TASK_2 + '»):';

  sendTelegramMessage(chatId, title + '\n' + listHtml);
  return { handled: 'saved', count: savedStatuses.length };
}

function pollTelegramUpdates() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    return;
  }

  try {
    const token = getBotToken();
    const props = PropertiesService.getScriptProperties();
    const lastIdStr = props.getProperty('TG_LAST_UPDATE_ID');
    const offset = lastIdStr ? Number(lastIdStr) + 1 : 0;

    let url =
      'https://api.telegram.org/bot' +
      token +
      '/getUpdates?timeout=0&limit=50&allowed_updates=' +
      encodeURIComponent('["message","edited_message"]');
    if (offset > 0) {
      url += '&offset=' + offset;
    }

    const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    const data = JSON.parse(resp.getContentText());

    if (!data.ok || !Array.isArray(data.result) || data.result.length === 0) {
      Logger.log('pollTelegramUpdates: новых сообщений нет (offset=' + offset + ')');
      return;
    }

    let maxUpdateId = lastIdStr ? Number(lastIdStr) : 0;
    let savedCount = 0;

    for (let i = 0; i < data.result.length; i++) {
      const upd = data.result[i];
      if (upd.update_id > maxUpdateId) {
        maxUpdateId = upd.update_id;
      }
      try {
        const res = processTelegramUpdate(upd);
        if (res && res.handled === 'saved') {
          savedCount += res.count || 1;
        }
      } catch (innerErr) {
        console.error('Update processing error:', innerErr);
      }
    }

    props.setProperty('TG_LAST_UPDATE_ID', String(maxUpdateId));
    Logger.log(
      'pollTelegramUpdates: обработано обновлений=' +
        data.result.length +
        ', сохранено e-mail=' +
        savedCount +
        ', last_update_id=' +
        maxUpdateId
    );
  } finally {
    lock.releaseLock();
  }
}

function switchToPollingMode() {
  const token = getBotToken();
  const delResp = UrlFetchApp.fetch(
    'https://api.telegram.org/bot' + token + '/deleteWebhook?drop_pending_updates=false',
    { muteHttpExceptions: true }
  );
  Logger.log('deleteWebhook: ' + delResp.getContentText());
  pollTelegramUpdates();
}

function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({
      ok: true,
      service: 'NovaSkill Test Task — Telegram Email Collector',
      mode: 'polling_24_7',
      sheet: CONFIG.SHEET_TASK_2,
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOk({ ignored: 'empty_post_data' });
    }
    const update = JSON.parse(e.postData.contents);
    if (update.update_id !== undefined) {
      const cache = CacheService.getScriptCache();
      const cacheKey = 'tg_upd_' + update.update_id;
      if (cache.get(cacheKey)) {
        return jsonOk({ ignored: 'duplicate_update_id' });
      }
      cache.put(cacheKey, '1', 600);
    }
    return jsonOk(processTelegramUpdate(update));
  } catch (err) {
    console.error('doPost error:', err);
    return jsonOk({ error: String(err) });
  }
}

function appendEmailsToSheet(emails, message, rawText) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ensureTask2Sheet(ss);

  const lastRow = sheet.getLastRow();
  const existingSet = {};
  if (lastRow > 1) {
    const existingValues = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
    for (let i = 0; i < existingValues.length; i++) {
      const val = String(existingValues[i][0] || '').trim().toLowerCase();
      if (val) existingSet[val] = true;
    }
  }

  const from = message.from || {};
  const username = from.username ? '@' + from.username : '—';
  const fullName = [from.first_name || '', from.last_name || ''].join(' ').trim() || '—';
  const userId = from.id !== undefined ? String(from.id) : '—';
  const timestamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd.MM.yyyy HH:mm:ss');
  const safeRawText = rawText.length > 500 ? rawText.slice(0, 500) + '…' : rawText;

  const statuses = [];
  const rowsToAppend = [];

  for (let i = 0; i < emails.length; i++) {
    const email = emails[i];
    const isRepeat = Boolean(existingSet[email]);
    existingSet[email] = true;

    rowsToAppend.push([
      timestamp,
      email,
      username,
      fullName,
      userId,
      safeRawText,
      isRepeat ? 'Записан (повторный)' : 'Записан',
    ]);

    statuses.push({ email: email, isRepeat: isRepeat });
  }

  const startRow = sheet.getLastRow() + 1;
  const targetRange = sheet.getRange(startRow, 1, rowsToAppend.length, 7);
  targetRange.setValues(rowsToAppend);
  targetRange.setVerticalAlignment('middle');
  targetRange.setFontFamily('Inter');
  targetRange.setFontSize(10);

  for (let r = 0; r < rowsToAppend.length; r++) {
    const rowIndex = startRow + r;
    if (rowIndex % 2 === 1) {
      sheet.getRange(rowIndex, 1, 1, 7).setBackground('#F8F9FC');
    }
  }

  return statuses;
}

function sendTelegramMessage(chatId, htmlText) {
  const token = getBotToken();
  const url = 'https://api.telegram.org/bot' + token + '/sendMessage';

  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
    muteHttpExceptions: true,
  };

  const resp = UrlFetchApp.fetch(url, options);
  if (resp.getResponseCode() >= 400) {
    console.error('Telegram sendMessage error:', resp.getContentText());
  }
}

function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet1 = ensureTask1Sheet(ss);
  const sheet2 = ensureTask2Sheet(ss);

  ss.setActiveSheet(sheet1);
  ss.moveActiveSheet(1);
  ss.setActiveSheet(sheet2);
  ss.moveActiveSheet(2);

  const defaultNames = ['Лист1', 'Sheet1'];
  for (let i = 0; i < defaultNames.length; i++) {
    const def = ss.getSheetByName(defaultNames[i]);
    if (def && def.getLastRow() === 0 && ss.getSheets().length > 2) {
      ss.deleteSheet(def);
    }
  }

  Logger.log('Готово! Листы «' + CONFIG.SHEET_TASK_1 + '» и «' + CONFIG.SHEET_TASK_2 + '» настроены.');
}

function ensureTask1Sheet(ss) {
  let sheet = ss.getSheetByName(CONFIG.SHEET_TASK_1);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_TASK_1);
  }

  sheet.clear();
  sheet.setHiddenGridlines(false);

  const info = CONFIG.TASK_1_INFO;
  const rows = [
    ['NovaSkill — Тестовое задание: Интерактивный управленческий дашборд', ''],
    ['Параметр', 'Значение'],
    ['Опубликованная веб-страница (прямая ссылка)', info.liveUrl],
    ['Исходный код / архив проекта', info.sourceUrl],
    ['Краткий управленческий вывод (2–4 предложения)', info.summary],
    ['Фактическое время работы', info.workTime],
    ['Использованные AI-инструменты и технологии', info.tools],
  ];

  sheet.getRange(1, 1, rows.length, 2).setValues(rows);

  sheet.getRange('A1:B1').merge()
    .setBackground('#141923')
    .setFontColor('#FFFFFF')
    .setFontFamily('Manrope')
    .setFontSize(13)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 42);

  sheet.getRange('A2:B2')
    .setBackground('#2546D4')
    .setFontColor('#FFFFFF')
    .setFontFamily('Inter')
    .setFontSize(10)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(2, 30);

  const bodyRange = sheet.getRange('A3:B7');
  bodyRange
    .setFontFamily('Inter')
    .setFontSize(10)
    .setVerticalAlignment('top')
    .setWrap(true)
    .setBorder(true, true, true, true, true, true, '#D9DCE3', SpreadsheetApp.BorderStyle.SOLID);

  sheet.getRange('A3:A7').setFontWeight('bold').setBackground('#F4F6FB');
  sheet.getRange('B3:B7').setBackground('#FFFFFF');

  sheet.setColumnWidth(1, 310);
  sheet.setColumnWidth(2, 680);
  sheet.setRowHeights(3, 2, 32);
  sheet.setRowHeight(5, 115);
  sheet.setRowHeight(6, 32);
  sheet.setRowHeight(7, 64);
  sheet.setFrozenRows(2);

  return sheet;
}

function ensureTask2Sheet(ss) {
  let sheet = ss.getSheetByName(CONFIG.SHEET_TASK_2);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_TASK_2);
  }

  const headers = [
    'Дата и время (МСК)',
    'E-mail',
    'Telegram @username',
    'Имя отправителя',
    'Telegram User ID',
    'Исходное сообщение',
    'Статус',
  ];

  const firstCell = String(sheet.getRange(1, 1).getValue() || '').trim();
  if (firstCell !== headers[0]) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground('#141923')
      .setFontColor('#FFFFFF')
      .setFontFamily('Inter')
      .setFontSize(10)
      .setFontWeight('bold')
      .setVerticalAlignment('middle');

    sheet.setRowHeight(1, 34);
    sheet.setFrozenRows(1);

    const widths = [165, 240, 165, 185, 130, 320, 145];
    for (let i = 0; i < widths.length; i++) {
      sheet.setColumnWidth(i + 1, widths[i]);
    }
  }

  return sheet;
}

function getBotInfo() {
  const token = getBotToken();
  const response = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getMe');
  Logger.log('getMe: ' + response.getContentText());
}

function getWebhookInfo() {
  const token = getBotToken();
  const response = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getWebhookInfo');
  Logger.log('getWebhookInfo: ' + response.getContentText());
}

function getBotToken() {
  const propToken = PropertiesService.getScriptProperties().getProperty('BOT_TOKEN');
  const token = propToken || CONFIG.BOT_TOKEN;
  if (!token || token === 'PASTE_TELEGRAM_BOT_TOKEN_HERE') {
    throw new Error('Не задан BOT_TOKEN в CONFIG или Script Properties');
  }
  return token;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function jsonOk(payload) {
  return ContentService.createTextOutput(JSON.stringify(Object.assign({ ok: true }, payload)))
    .setMimeType(ContentService.MimeType.JSON);
}
