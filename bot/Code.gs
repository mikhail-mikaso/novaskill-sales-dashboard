/**
 * Задача №2: Telegram-бот с автоматической записью e-mail в Google Таблицу (лист «Задача 2»)
 * + Автоматическое оформление листа «Задание №1» в этой же таблице.
 *
 * Архитектура: Google Apps Script Web App -> Telegram Webhook (работает 24/7 бесплатно без сервера).
 *
 * Быстрый запуск:
 * 1. Вставьте BOT_TOKEN (от @BotFather) в CONFIG ниже (и ссылки на страницу/код для листа «Задание №1»).
 * 2. Запустите функцию setupSpreadsheet() — она создаст и оформит листы «Задание №1» и «Задача 2».
 * 3. Нажмите «Начать развёртывание» -> «Новое развёртывание» -> «Веб-приложение»:
 *      - Запуск от имени: Я (Me)
 *      - У кого есть доступ: Все (Anyone)
 * 4. Скопируйте URL веб-приложения (заканчивается на /exec), вставьте в CONFIG.WEB_APP_URL.
 * 5. Запустите функцию setWebhook() — бот готов и записывает каждый e-mail в «Задача 2».
 */

const CONFIG = {
  // Токен бота из @BotFather (формат username: @iloyou###bot)
  BOT_TOKEN: 'PASTE_TELEGRAM_BOT_TOKEN_HERE',

  // URL развёрнутого Web App (https://script.google.com/macros/s/.../exec)
  WEB_APP_URL: 'PASTE_WEB_APP_URL_HERE',

  // Точные названия листов по условию задания
  SHEET_TASK_1: 'Задание №1',
  SHEET_TASK_2: 'Задача 2',

  // Часовой пояс для штампа времени
  TIMEZONE: 'Europe/Moscow',

  // Метаданные для автоматического заполнения листа «Задание №1»
  TASK_1_INFO: {
    liveUrl: 'https://mikhail-mikaso.github.io/novaskill-sales-dashboard/',
    sourceUrl: 'https://github.com/mikhail-mikaso/novaskill-sales-dashboard',
    summary:
      'Рекомендуется поэтапный переход на собственный отдел продаж за 6–8 недель вместо работы на аутсорсе. ' +
      'За июнь–август 2026 поток почти удвоился (92 → 176 тёплых и 9 → 18 горячих в день), но подрядчик при 12 менеджерах тратит 57 ч/день (+19% к нужным 48 ч) и даёт медиану ответа 8 ч 40 мин, оставляя 65% обращений на автоматике и теряя горячие заявки с конверсией 43% (в 6,1× выше тёплых, ~39% всех оплат). ' +
      'Для покрытия 48 полезных ч/день при графике 5/2 достаточно ядра из 12 штатных менеджеров (база 10 чел. + резерв при явке 85%) со схемой смен 10:00–19:00 и 14:00–23:00 под вечерний прайм 18:30–22:30 (плотность ×8,9), а 2-дневные пики запусков закрываются сдвигом выходных до 10–11 чел.',
    workTime: '~1,5 часа',
    tools:
      'Antigravity (Gemini / Claude), Nano Banana (серия 3D-иллюстраций высокого разрешения), ' +
      'HTML5 / CSS3 / Vanilla JS + SVG + 60fps GPU-анимации + Web Audio API (саундтрек и UI-звуки), ' +
      'Google Apps Script (24/7 webhook-сервер для Telegram-бота), Telegram Bot API, Google Sheets, GitHub Pages',
  },
};

const EMAIL_REGEX =
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+/g;

/**
 * Извлекает все корректные e-mail из текста сообщения (в нижнем регистре, без дублей внутри одного сообщения).
 */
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

/**
 * Health-check GET endpoint (можно открыть Web App URL в браузере и убедиться, что сервис работает).
 */
function doGet() {
  return ContentService.createTextOutput(
    JSON.stringify({
      ok: true,
      service: 'NovaSkill Test Task — Telegram Email Collector',
      sheet: CONFIG.SHEET_TASK_2,
    })
  ).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Основной обработчик Telegram Webhook.
 * Всегда возвращает HTTP 200, чтобы Telegram не зацикливал повторные доставки.
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOk({ ignored: 'empty_post_data' });
    }

    const update = JSON.parse(e.postData.contents);

    // Защита от дублирующих ретраев Telegram по update_id
    if (update.update_id !== undefined) {
      const cache = CacheService.getScriptCache();
      const cacheKey = 'tg_upd_' + update.update_id;
      if (cache.get(cacheKey)) {
        return jsonOk({ ignored: 'duplicate_update_id' });
      }
      cache.put(cacheKey, '1', 600);
    }

    const message = update.message || update.edited_message;
    if (!message || !message.chat || !message.chat.id) {
      return jsonOk({ ignored: 'non_message_update' });
    }

    const chatId = message.chat.id;
    const rawText = (message.text || message.caption || '').trim();

    // Команды /start и /help
    if (/^\/(start|help)(\s|$|@)/i.test(rawText)) {
      sendTelegramMessage(
        chatId,
        '<b>Привет! Я бот для сбора e-mail в Google Таблицу.</b>\n\n' +
          'Отправьте любой e-mail (можно просто адресом или внутри сообщения) — я автоматически запишу его на лист <b>«' +
          CONFIG.SHEET_TASK_2 +
          '»</b>.\n\n' +
          'Пример: <code>ivan.petrov@novaskill.ru</code>'
      );
      return jsonOk({ handled: 'command' });
    }

    const emails = extractEmails(rawText);

    if (emails.length === 0) {
      sendTelegramMessage(
        chatId,
        '⚠️ Не нашёл корректный e-mail в сообщении.\n\n' +
          'Отправьте адрес в формате <code>name@example.com</code> — можно просто почту или текст, содержащий e-mail.'
      );
      return jsonOk({ handled: 'no_email' });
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
    return jsonOk({ handled: 'saved', count: savedStatuses.length });
  } catch (err) {
    console.error('doPost error:', err);
    return jsonOk({ error: String(err) });
  }
}

/**
 * Потокобезопасная запись e-mail в лист «Задача 2».
 */
function appendEmailsToSheet(emails, message, rawText) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ensureTask2Sheet(ss);

    // Проверяем ранее записанные адреса для информативного статуса (при этом всегда добавляем новую строку!)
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

    // Лёгкая зебра для читаемости таблицы
    for (let r = 0; r < rowsToAppend.length; r++) {
      const rowIndex = startRow + r;
      if (rowIndex % 2 === 1) {
        sheet.getRange(rowIndex, 1, 1, 7).setBackground('#F8F9FC');
      }
    }

    return statuses;
  } finally {
    lock.releaseLock();
  }
}

/**
 * Отправка сообщения через Telegram Bot API.
 */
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

/**
 * ЗАПУСТИТЬ 1 РАЗ: создаёт и красиво оформляет оба листа («Задание №1» и «Задача 2»).
 */
function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const sheet1 = ensureTask1Sheet(ss);
  const sheet2 = ensureTask2Sheet(ss);

  // Переставляем листы в правильный порядок
  ss.setActiveSheet(sheet1);
  ss.moveActiveSheet(1);
  ss.setActiveSheet(sheet2);
  ss.moveActiveSheet(2);

  // Удаляем пустой стандартный лист (Лист1 / Sheet1), если он остался
  const defaultNames = ['Лист1', 'Sheet1'];
  for (let i = 0; i < defaultNames.length; i++) {
    const def = ss.getSheetByName(defaultNames[i]);
    if (def && def.getLastRow() === 0 && ss.getSheets().length > 2) {
      ss.deleteSheet(def);
    }
  }

  Logger.log('Готово! Листы «' + CONFIG.SHEET_TASK_1 + '» и «' + CONFIG.SHEET_TASK_2 + '» настроены.');
}

/**
 * Создаёт и оформляет лист «Задание №1».
 */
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

  // Заголовок листа
  sheet.getRange('A1:B1').merge()
    .setBackground('#141923')
    .setFontColor('#FFFFFF')
    .setFontFamily('Manrope')
    .setFontSize(13)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 42);

  // Шапка таблицы
  sheet.getRange('A2:B2')
    .setBackground('#2546D4')
    .setFontColor('#FFFFFF')
    .setFontFamily('Inter')
    .setFontSize(10)
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(2, 30);

  // Строки данных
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
  sheet.setRowHeight(5, 105);
  sheet.setRowHeight(6, 32);
  sheet.setRowHeight(7, 56);
  sheet.setFrozenRows(2);

  return sheet;
}

/**
 * Гарантирует существование и корректную шапку листа «Задача 2» (БД для Telegram-бота).
 */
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

/**
 * ЗАПУСТИТЬ ПОСЛЕ РАЗВЁРТЫВАНИЯ WEB APP: привязывает Telegram Webhook к этому скрипту.
 */
function setWebhook() {
  const token = getBotToken();
  const webAppUrl = CONFIG.WEB_APP_URL;

  if (!webAppUrl || webAppUrl.indexOf('https://script.google.com/macros/s/') !== 0) {
    throw new Error('Укажите корректный CONFIG.WEB_APP_URL (должен начинаться с https://script.google.com/macros/s/...)');
  }

  const url =
    'https://api.telegram.org/bot' +
    token +
    '/setWebhook?url=' +
    encodeURIComponent(webAppUrl) +
    '&drop_pending_updates=true';

  const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  Logger.log('setWebhook response: ' + response.getContentText());
}

/**
 * Проверка текущего статуса Webhook (для диагностики).
 */
function getWebhookInfo() {
  const token = getBotToken();
  const response = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/getWebhookInfo');
  Logger.log('getWebhookInfo: ' + response.getContentText());
}

/**
 * Локальная проверка записи без Telegram (опционально, добавляет тестовую строку).
 */
function testRecordLocally() {
  const res = appendEmailsToSheet(
    ['test.check@novaskill.ru'],
    { from: { id: 100001, username: 'local_test', first_name: 'Test', last_name: 'User' } },
    'Тестовая проверка: test.check@novaskill.ru'
  );
  Logger.log('Test record result: ' + JSON.stringify(res));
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
