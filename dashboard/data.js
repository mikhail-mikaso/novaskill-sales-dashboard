/**
 * NovaSkill — Исходные данные и расчётная модель (июнь–август 2026)
 * Все показатели согласованы между собой и с условиями кейса.
 */
window.NOVASKILL_DATA = {
  meta: {
    company: 'NovaSkill',
    periodLabel: 'Июнь–август 2026',
    scheduleLabel: '7 дней в неделю',
    sources: 'CRM, телефония и платформа курса',
  },

  periods: {
    june: {
      id: 'june',
      label: 'Июнь',
      fullLabel: 'Июнь 2026',
      warmPerDay: 92,
      hotPerDay: 9,
      warmDeltaVsJune: null,
      hotDeltaVsJune: null,
      note: 'Июнь (база): 92 тёплых + 9 горячих в день. Вечерний пик 18:30–22:30 уже даёт ~16 лидов/ч.',
    },
    july: {
      id: 'july',
      label: 'Июль',
      fullLabel: 'Июль 2026',
      warmPerDay: 127,
      hotPerDay: 14,
      warmDeltaVsJune: '+38%',
      hotDeltaVsJune: '+56%',
      note: 'Июль: тёплых +38%, горячих +56% к июню. Вечером ~23 лида/ч — автоответ забирает всё больше обращений.',
    },
    august: {
      id: 'august',
      label: 'Август',
      fullLabel: 'Август 2026',
      warmPerDay: 176,
      hotPerDay: 18,
      warmDeltaVsJune: '+91%',
      hotDeltaVsJune: '+100%',
      note: 'Август: 1 горячая на 9,8 тёплого. Вечером ~31 лид/ч (в запуск 2 дня — 67–110 лидов/ч, пик 690 и 86 горячих).',
    },
  },

  launchPeaks: {
    avgContacts: 420,
    maxContacts: 690,
    maxHot: 86,
    durationDays: 2,
    eveningSharePct: 64,
    eveningWindow: '18:30–22:30',
    workDaysPerWeek: 7,
  },

  outsource: {
    headcount: 12,
    avgOnShift: 9.2,
    callAttemptsPerRep: 96,
    messagesPerRep: 118,
    phoneMinutesPerRep: 128,
    activeHoursPerRep: 6.2,
    medianFirstTouch: '8 ч 40 мин',
    replyUnder15mPct: 6,
    replyUnder3hPct: 34,
    autoReplyOnlyPct: 65,
  },

  funnels: {
    warm: {
      id: 'warm',
      label: 'Тёплые контакты',
      shortLabel: 'Тёплые',
      base: 100,
      augustDailyVolume: 176,
      badge: 'Массовый поток · 176/день в августе',
      insight:
        'Из 100 тёплых контактов только 7 доходят до полной оплаты за 14 дней. Главный провал — переход из диалога в заказ (28,1%), усугублённый автоответом в 65% обращений и долгим первым касанием.',
      steps: [
        {
          name: 'Новые контакты',
          count: 100,
          fromStartPct: 100,
          fromPrevPct: null,
          hint: 'Регистрация / вход с вебинара',
        },
        {
          name: 'Начали диалог',
          count: 64,
          fromStartPct: 64,
          fromPrevPct: 64.0,
          hint: '−36 не вышли на связь',
        },
        {
          name: 'Оформили заказ / внесли деньги',
          count: 18,
          fromStartPct: 18,
          fromPrevPct: 28.1,
          hint: '28,1% от начавших диалог',
        },
        {
          name: 'Полностью оплатили за 14 дней',
          count: 7,
          fromStartPct: 7,
          fromPrevPct: 38.9,
          hint: '38,9% доходимость из заказа',
        },
      ],
    },
    hot: {
      id: 'hot',
      label: 'Горячие заявки',
      shortLabel: 'Горячие',
      base: 100,
      augustDailyVolume: 18,
      badge: 'Приоритет №1 · 18/день (до 86 в запуск)',
      insight:
        'Горячие заявки конвертируются в полную оплату в 6,1 раза лучше тёплых (43% против 7%). В августе при объёме всего ~9% от потока они приносят почти 39% всех полных оплат — каждая минута задержки напрямую стоит выручки.',
      steps: [
        {
          name: 'Горячие заявки',
          count: 100,
          fromStartPct: 100,
          fromPrevPct: null,
          hint: 'Запрос на покупку / оставили заявку',
        },
        {
          name: 'Начали диалог',
          count: 82,
          fromStartPct: 82,
          fromPrevPct: 82.0,
          hint: '−18 потеряно до первого касания',
        },
        {
          name: 'Оформили заказ / внесли деньги',
          count: 61,
          fromStartPct: 61,
          fromPrevPct: 74.4,
          hint: '74,4% от начавших диалог',
        },
        {
          name: 'Полностью оплатили за 14 дней',
          count: 43,
          fromStartPct: 43,
          fromPrevPct: 70.5,
          hint: '70,5% доходимость из заказа',
        },
      ],
    },
  },

  staffing: {
    requiredHoursPerDay: 48,
    usefulHoursPerShift: 7,
    workDaysPerWeek: 7,
    shiftsPerWeek61: 6,
    shiftsPerWeek52: 5,
    attendanceRate: 0.85, // Фактическая явка 85% (резерв ~18% на отпуска ~8% и болезни/адаптацию ~7%)
    augustWarm: 176,
    augustHot: 18,
    minShiftReps: 4,
    maxShiftReps: 13,
    defaultShiftReps: 7,
  },
};
