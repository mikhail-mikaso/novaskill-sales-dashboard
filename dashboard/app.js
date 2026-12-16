/**
 * NovaSkill — Интерактивная логика дашборда (Stripe / Linear Light Edition)
 * 4 рабочих интерактива:
 * 1) Переключатель периода (июнь / июль / август) + клик по столбцам SVG-графика
 * 2) Переключатель воронки (тёплые контакты / горячие заявки) с трапециями переходов
 * 3) Слайдер, пресеты и визуальные слоты сценария «менеджеров в смене»
 * 4) Кнопка «Показать рекомендацию» + доступное модальное окно
 */
(function () {
  'use strict';

  const DATA = window.NOVASKILL_DATA;
  const SOUND = window.NovaSound;
  const MOTION = window.NovaMotion;
  if (!DATA) return;

  const state = {
    period: 'august',
    funnel: 'warm',
    shiftReps: DATA.staffing.defaultShiftReps,
  };

  const PERIOD_INDEX = { june: 0, july: 1, august: 2 };

  const fmtNum = (val, decimals = 1) =>
    val.toFixed(decimals).replace('.', ',');

  /* ========================================================================
     Аудио-контроллер (Музыка + UI-звуки)
     ======================================================================== */
  const musicToggleBtn = document.getElementById('music-toggle');
  const heroMusicBtn = document.getElementById('hero-music-cta');
  const heroMusicLabel = document.getElementById('hero-music-label');
  const sfxToggleBtn = document.getElementById('sfx-toggle');

  function syncMusicButtons(playing) {
    [musicToggleBtn, heroMusicBtn].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle('is-playing', playing);
      btn.setAttribute('aria-pressed', String(playing));
    });
    if (heroMusicLabel) {
      heroMusicLabel.textContent = playing ? 'Пауза саундтрека' : 'Включить саундтрек';
    }
  }

  function handleMusicToggle() {
    if (!SOUND) return;
    const playing = SOUND.toggleMusic();
    syncMusicButtons(playing);
  }

  window.addEventListener('novasound:sync', (e) => {
    if (e.detail && typeof e.detail.playing === 'boolean') {
      syncMusicButtons(e.detail.playing);
    }
  });

  if (musicToggleBtn) musicToggleBtn.addEventListener('click', handleMusicToggle);
  if (heroMusicBtn) heroMusicBtn.addEventListener('click', handleMusicToggle);
  if (SOUND && SOUND.isMusicPlaying()) syncMusicButtons(true);

  if (sfxToggleBtn) {
    sfxToggleBtn.addEventListener('click', () => {
      if (!SOUND) return;
      const enabled = SOUND.toggleSfx();
      sfxToggleBtn.classList.toggle('is-active', enabled);
      sfxToggleBtn.setAttribute('aria-pressed', String(enabled));
    });
  }

  /* ========================================================================
     Интерактив №1: Период (Июнь / Июль / Август) + SVG-график с трендом
     ======================================================================== */

  const periodSwitcher = document.getElementById('period-switcher');
  const chartContainer = document.getElementById('dynamics-chart');

  function renderPeriodKPIs(animate = false) {
    const p = DATA.periods[state.period];
    const ratio = p.warmPerDay / p.hotPerDay;
    const paidWarm = p.warmPerDay * 0.07;
    const paidHot = p.hotPerDay * 0.43;
    const paidTotal = paidWarm + paidHot;

    const warmEl = document.getElementById('kpi-warm-val');
    const hotEl = document.getElementById('kpi-hot-val');
    const ratioEl = document.getElementById('kpi-ratio-val');
    const paidEl = document.getElementById('kpi-paid-val');

    if (animate && MOTION) {
      MOTION.animateValue(warmEl, p.warmPerDay, (v) => String(Math.round(v)));
      MOTION.animateValue(hotEl, p.hotPerDay, (v) => String(Math.round(v)));
      MOTION.animateValue(ratioEl, ratio, (v) => `${fmtNum(v, 1)} : 1`);
      MOTION.animateValue(paidEl, paidTotal, (v) => `~${fmtNum(v, 1)}`);
    } else {
      warmEl.textContent = String(p.warmPerDay);
      warmEl.dataset.numVal = String(p.warmPerDay);
      hotEl.textContent = String(p.hotPerDay);
      hotEl.dataset.numVal = String(p.hotPerDay);
      ratioEl.textContent = `${fmtNum(ratio, 1)} : 1`;
      ratioEl.dataset.numVal = String(ratio);
      paidEl.textContent = `~${fmtNum(paidTotal, 1)}`;
      paidEl.dataset.numVal = String(paidTotal);
    }

    document.getElementById('kpi-period-tag').textContent = p.fullLabel;
    document.getElementById('kpi-paid-split').textContent =
      `${fmtNum(paidWarm, 1)} тёпл. + ${fmtNum(paidHot, 1)} гор.`;

    const warmDeltaEl = document.getElementById('kpi-warm-delta');
    const hotDeltaEl = document.getElementById('kpi-hot-delta');

    if (p.warmDeltaVsJune) {
      warmDeltaEl.textContent = `${p.warmDeltaVsJune} к июню`;
      warmDeltaEl.className = 'badge badge--info';
      hotDeltaEl.textContent = `${p.hotDeltaVsJune} к июню`;
      hotDeltaEl.className = 'badge badge--ok';
    } else {
      warmDeltaEl.textContent = 'База июня';
      warmDeltaEl.className = 'badge badge--neutral';
      hotDeltaEl.textContent = 'База июня';
      hotDeltaEl.className = 'badge badge--neutral';
    }

    document.getElementById('period-note').textContent = p.note;

    periodSwitcher.querySelectorAll('[data-period]').forEach((btn) => {
      const active = btn.dataset.period === state.period;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderDynamicsChart() {
    const months = [
      DATA.periods.june,
      DATA.periods.july,
      DATA.periods.august,
    ];
    const peak = DATA.launchPeaks;

    const svgW = 540;
    const svgH = 198;
    const plotTop = 34;
    const plotBottom = 156;
    const plotH = plotBottom - plotTop;
    const maxRegular = 215;
    const maxPeak = 840;

    const yRegular = (v) => plotBottom - (v / maxRegular) * plotH;
    const yPeak = (v) => plotBottom - (v / maxPeak) * plotH;

    const gridVals = [0, 100, 200];
    let gridSvg = '';
    gridVals.forEach((gv) => {
      const y = yRegular(gv);
      gridSvg += `
        <line x1="30" y1="${y}" x2="362" y2="${y}" stroke="${gv === 0 ? '#CBD5E1' : '#E8EDF5'}" stroke-width="1" />
        <text x="25" y="${y + 3.5}" text-anchor="end" fill="#94A3B8" font-size="9.5" font-family="JetBrains Mono, monospace">${gv}</text>
      `;
    });

    const colPositions = [88, 196, 304];
    let barsSvg = '';
    months.forEach((m, idx) => {
      const cx = colPositions[idx];
      const isSelected = m.id === state.period;
      const warmH = (m.warmPerDay / maxRegular) * plotH;
      const warmY = plotBottom - warmH;
      const hotH = Math.max((m.hotPerDay / maxRegular) * plotH, 8);
      const hotY = plotBottom - hotH;

      const bgFill = isSelected ? 'url(#activeColBg)' : 'transparent';
      const bgStroke = isSelected ? '#C7D2FE' : 'transparent';
      const warmFill = isSelected ? 'url(#cobaltBarActive)' : 'url(#cobaltBarMuted)';
      const hotFill = isSelected ? 'url(#amberBarActive)' : 'url(#amberBarMuted)';

      barsSvg += `
        <g class="chart-bar-group" data-select-period="${m.id}" role="button" tabindex="0" aria-label="${m.fullLabel}: ${m.warmPerDay} тёплых, ${m.hotPerDay} горячих в день">
          <rect class="chart-col-bg" x="${cx - 44}" y="${plotTop - 10}" width="88" height="${plotH + 44}" rx="10" fill="${bgFill}" stroke="${bgStroke}" stroke-width="1.2" />
          <rect x="${cx - 30}" y="${warmY}" width="28" height="${warmH}" rx="5" fill="${warmFill}" />
          <text x="${cx - 16}" y="${warmY - 5}" text-anchor="middle" fill="${isSelected ? '#1E36B8' : '#475569'}" font-size="11" font-weight="700" font-family="JetBrains Mono, monospace">${m.warmPerDay}</text>
          <rect x="${cx + 3}" y="${hotY}" width="25" height="${hotH}" rx="5" fill="${hotFill}" />
          <text x="${cx + 15.5}" y="${hotY - 5}" text-anchor="middle" fill="${isSelected ? '#B45309' : '#64748B'}" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace">${m.hotPerDay}</text>
          <text x="${cx}" y="${plotBottom + 18}" text-anchor="middle" fill="${isSelected ? '#0F172A' : '#64748B'}" font-size="12" font-weight="${isSelected ? '800' : '600'}" font-family="Manrope, sans-serif">${m.label}</text>
          ${isSelected ? `<rect x="${cx - 12}" y="${plotBottom + 24}" width="24" height="3" rx="2" fill="#2B4DED" />` : ''}
        </g>
      `;
    });

    const peakAvgH = (peak.avgContacts / maxPeak) * plotH;
    const peakAvgY = plotBottom - peakAvgH;
    const peakMaxH = (peak.maxContacts / maxPeak) * plotH;
    const peakMaxY = plotBottom - peakMaxH;
    const peakHotH = Math.max((peak.maxHot / maxPeak) * plotH, 10);
    const peakHotY = plotBottom - peakHotH;

    const peakSvg = `
      <line x1="374" y1="${plotTop - 10}" x2="374" y2="${plotBottom + 30}" stroke="#CBD5E1" stroke-width="1.2" stroke-dasharray="4 4" />
      <text x="460" y="14" text-anchor="middle" fill="#475569" font-size="9.5" font-weight="700" font-family="JetBrains Mono, monospace">ЗАПУСК · 2 ДНЯ (×3,9)</text>
      <rect x="386" y="${plotTop - 10}" width="146" height="${plotH + 44}" rx="10" fill="url(#peakHatch)" stroke="#E2E8F0" />
      <rect x="398" y="${peakAvgY}" width="30" height="${peakAvgH}" rx="5" fill="#475569" />
      <text x="413" y="${peakAvgY - 5}" text-anchor="middle" fill="#475569" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace">${peak.avgContacts}</text>
      <text x="413" y="${plotBottom + 14}" text-anchor="middle" fill="#64748B" font-size="9.5" font-family="Inter, sans-serif">средн.</text>
      <rect x="444" y="${peakMaxY}" width="30" height="${peakMaxH}" rx="5" fill="#0F172A" />
      <text x="459" y="${peakMaxY - 5}" text-anchor="middle" fill="#0F172A" font-size="11" font-weight="800" font-family="JetBrains Mono, monospace">${peak.maxContacts}</text>
      <text x="459" y="${plotBottom + 14}" text-anchor="middle" fill="#0F172A" font-size="9.5" font-weight="700" font-family="Inter, sans-serif">пик</text>
      <rect x="490" y="${peakHotY}" width="30" height="${peakHotH}" rx="5" fill="#DC2626" />
      <text x="505" y="${peakHotY - 5}" text-anchor="middle" fill="#DC2626" font-size="10.5" font-weight="700" font-family="JetBrains Mono, monospace">${peak.maxHot}</text>
      <text x="505" y="${plotBottom + 14}" text-anchor="middle" fill="#DC2626" font-size="9.5" font-weight="600" font-family="Inter, sans-serif">гор.</text>
      <text x="460" y="${plotBottom + 27}" text-anchor="middle" fill="#64748B" font-size="8.5" font-family="JetBrains Mono, monospace">отдельная шкала до 690</text>
    `;

    chartContainer.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${svgW} ${svgH}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="activeColBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#EEF2FF" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#F8FAFF" stop-opacity="0.65"/>
          </linearGradient>
          <linearGradient id="cobaltBarActive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#4A6BFF"/>
            <stop offset="100%" stop-color="#2444DC"/>
          </linearGradient>
          <linearGradient id="cobaltBarMuted" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#A5B4FC"/>
            <stop offset="100%" stop-color="#8194F8"/>
          </linearGradient>
          <linearGradient id="amberBarActive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#F59E0B"/>
            <stop offset="100%" stop-color="#D97706"/>
          </linearGradient>
          <linearGradient id="amberBarMuted" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FCD34D"/>
            <stop offset="100%" stop-color="#F5B95B"/>
          </linearGradient>
          <pattern id="peakHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#F8FAFC"/>
            <line x1="0" y1="0" x2="0" y2="8" stroke="#E2E8F0" stroke-width="1.2"/>
          </pattern>
        </defs>
        <text x="30" y="14" fill="#64748B" font-size="9.5" font-weight="700" font-family="JetBrains Mono, monospace">КОНТАКТОВ В ДЕНЬ (ТЁПЛЫЕ / ГОРЯЧИЕ)</text>
        ${gridSvg}
        ${barsSvg}
        ${peakSvg}
      </svg>
    `;

    chartContainer.querySelectorAll('[data-select-period]').forEach((el) => {
      const select = () => {
        const nextPeriod = el.getAttribute('data-select-period');
        if (nextPeriod === state.period) return;
        state.period = nextPeriod;
        if (SOUND) SOUND.playPeriodClick(PERIOD_INDEX[nextPeriod]);
        renderPeriodKPIs(true);
        renderDynamicsChart();
      };
      el.addEventListener('click', select);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select();
        }
      });
    });
  }

  periodSwitcher.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-period]');
    if (!btn) return;
    state.period = btn.dataset.period;
    if (SOUND) SOUND.playPeriodClick(PERIOD_INDEX[state.period]);
    renderPeriodKPIs(true);
    renderDynamicsChart();
  });

  /* ========================================================================
     Интерактив №2: Воронка с полупрозрачными трапециями переходов
     ======================================================================== */

  const funnelSwitcher = document.getElementById('funnel-switcher');
  const funnelBarsEl = document.getElementById('funnel-bars');

  function renderFunnel() {
    const f = DATA.funnels[state.funnel];
    const isHot = state.funnel === 'hot';
    const fillClass = isHot ? 'funnel-fill--hot' : 'funnel-fill--warm';
    const connectorColor = isHot ? 'rgba(15, 123, 85, 0.14)' : 'rgba(43, 77, 237, 0.12)';
    const finalStep = f.steps[f.steps.length - 1];

    document.getElementById('funnel-card-title').textContent =
      `Воронка: ${f.label.toLowerCase()} (из ${f.base})`;
    document.getElementById('funnel-card-badge').textContent = f.badge;
    document.getElementById('funnel-final-rate').textContent =
      `${finalStep.count}% полных оплат`;
    document.getElementById('funnel-insight').textContent = f.insight;

    let html = '';
    f.steps.forEach((step, idx) => {
      html += `
        <div class="funnel-stage">
          <div class="funnel-stage__head">
            <span class="funnel-stage__name">${step.name}</span>
            <div class="funnel-stage__nums">
              <strong class="funnel-stage__count">${step.count}</strong>
              <span class="funnel-stage__hint">${step.hint}</span>
            </div>
          </div>
          <div class="funnel-track">
            <div class="funnel-fill ${fillClass}" style="width: ${step.fromStartPct}%">
              ${step.fromStartPct}%
            </div>
          </div>
        </div>
      `;

      // Добавляем трапецию перехода к следующему шагу
      if (idx < f.steps.length - 1) {
        const next = f.steps[idx + 1];
        const wTop = step.fromStartPct;
        const wBot = Math.max(next.fromStartPct, 8);
        const stepConv = fmtNum(next.fromPrevPct, 1);

        html += `
          <div class="funnel-connector" aria-hidden="true">
            <svg viewBox="0 0 100 22" preserveAspectRatio="none">
              <polygon points="0,0 ${wTop},0 ${wBot},22 0,22" fill="${connectorColor}" />
            </svg>
            <span class="funnel-connector__badge">↓ ${stepConv}% переход</span>
          </div>
        `;
      }
    });

    funnelBarsEl.innerHTML = html;

    funnelSwitcher.querySelectorAll('[data-funnel]').forEach((btn) => {
      const active = btn.dataset.funnel === state.funnel;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  funnelSwitcher.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-funnel]');
    if (!btn) return;
    state.funnel = btn.dataset.funnel;
    if (SOUND) SOUND.playFunnelSwitch(state.funnel);
    renderFunnel();
    if (MOTION) MOTION.pulseElement(document.getElementById('funnel-final-rate'));
  });

  /* ========================================================================
     Интерактив №3: Сценарий «Менеджеров в смене» + живые слоты
     ======================================================================== */

  const shiftSlider = document.getElementById('shift-slider');
  const presetBtns = document.querySelectorAll('.preset-btn[data-shift]');
  const slotsContainer = document.getElementById('sim-slots');

  function renderSimulator() {
    const s = DATA.staffing;
    const n = state.shiftReps;

    const capacityHours = n * s.usefulHoursPerShift;
    const gapHours = capacityHours - s.requiredHoursPerDay;
    const hoursPerRep = s.requiredHoursPerDay / n;
    const utilPct = Math.round((hoursPerRep / s.usefulHoursPerShift) * 100);

    const warmPerRep = s.augustWarm / n;
    const hotPerRep = s.augustHot / n;

    const headcount61 = Math.ceil((n * s.workDaysPerWeek) / s.shiftsPerWeek61);
    const headcount52Raw = (n * s.workDaysPerWeek) / s.shiftsPerWeek52;
    const headcount52 = Math.ceil(headcount52Raw);
    const headcountReserve = Math.ceil(headcount52Raw / s.attendanceRate);

    let statusKey = 'balance';
    let statusLabel = 'Баланс';
    let sliderColor = '#0F7B55';
    let statusDesc = '';

    if (n <= 6) {
      statusKey = 'deficit';
      statusLabel = 'Дефицит';
      sliderColor = '#DC2626';
      statusDesc =
        `Не хватает ${Math.abs(gapHours)} полезных ч/день: каждый менеджер перегружен (${fmtNum(hoursPerRep, 1)} ч при норме 7 ч). Очередь неизбежно уходит в ночь и повторяет провал аутсорса.`;
    } else if (n <= 8) {
      statusKey = 'balance';
      statusLabel = 'Баланс';
      sliderColor = '#0F7B55';
      statusDesc =
        `Оптимальный режим для базового потока (48 ч/день): нагрузка ${fmtNum(hoursPerRep, 1)} ч/чел (${utilPct}% от нормы), запас +${gapHours} ч/день. В вечерний прайм важно перекрывать 18:30–22:30.`;
    } else {
      statusKey = 'reserve';
      statusLabel = 'Резерв';
      sliderColor = '#2B4DED';
      statusDesc =
        `Профицит +${gapHours} ч/день (${fmtNum(hoursPerRep, 1)} ч базовой нагрузки на человека). Отличный режим для дней живого запуска (до 420–690 контактов) или агрессивного роста потока осенью.`;
    }

    // Обновляем живые слоты 1..13
    if (slotsContainer) {
      let slotsHtml = '';
      for (let i = 1; i <= s.maxShiftReps; i++) {
        const activeClass = i <= n ? `is-active is-${statusKey}` : '';
        const thresholdClass = i === 7 ? 'is-threshold' : '';
        slotsHtml += `<span class="shift-slot ${activeClass} ${thresholdClass}">${i}</span>`;
      }
      slotsContainer.innerHTML = slotsHtml;
    }

    // Обновляем слайдер и его динамическую заливку
    const sliderPct = ((n - s.minShiftReps) / (s.maxShiftReps - s.minShiftReps)) * 100;
    shiftSlider.value = String(n);
    shiftSlider.setAttribute('aria-valuenow', String(n));
    shiftSlider.style.setProperty('--slider-pct', `${sliderPct}%`);
    shiftSlider.style.setProperty('--slider-color', sliderColor);

    const outputEl = document.getElementById('shift-output');
    outputEl.textContent = `${n} чел.`;
    outputEl.style.color = sliderColor;

    const pill = document.getElementById('sim-status-pill');
    pill.className = `status-pill status-pill--${statusKey}`;
    document.getElementById('sim-status-text').textContent = statusLabel;

    document.getElementById('sim-capacity-hours').textContent = `${capacityHours} ч/день`;
    const gapText =
      gapHours > 0
        ? `+${gapHours} ч запас`
        : gapHours < 0
        ? `${gapHours} ч нехватка`
        : 'впритык';
    document.getElementById('sim-gap-hours').textContent = gapText;

    const maxCap = s.maxShiftReps * s.usefulHoursPerShift;
    const barPct = Math.min(100, Math.round((capacityHours / maxCap) * 100));
    const barEl = document.getElementById('sim-capacity-bar');
    barEl.style.width = `${barPct}%`;
    barEl.className = `capacity-meter__fill is-${statusKey}`;

    document.getElementById('sim-hours-per-rep').textContent = `${fmtNum(hoursPerRep, 1)} ч`;
    document.getElementById('sim-util-pct').textContent = `${utilPct}% от нормы 7,0 ч`;
    document.getElementById('sim-leads-per-rep').textContent =
      `${fmtNum(warmPerRep, 1)} + ${fmtNum(hotPerRep, 1)}`;
    document.getElementById('sim-headcount-52').textContent = `${headcount52} чел.`;
    document.getElementById('sim-headcount-61').textContent = `при 6/1: ${headcount61} чел.`;
    document.getElementById('sim-headcount-reserve').textContent = `${headcountReserve} чел.`;

    const verdictEl = document.getElementById('sim-status-desc');
    verdictEl.textContent = statusDesc;
    verdictEl.className = `simulator__verdict is-${statusKey}`;

    presetBtns.forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.shift) === n);
    });
  }

  shiftSlider.addEventListener('input', (e) => {
    state.shiftReps = Number(e.target.value);
    renderSimulator();
    if (SOUND) {
      const status = state.shiftReps <= 6 ? 'deficit' : state.shiftReps <= 8 ? 'balance' : 'reserve';
      SOUND.playSliderTick(state.shiftReps, status);
    }
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.shiftReps = Number(btn.dataset.shift);
      renderSimulator();
      if (SOUND) {
        const status = state.shiftReps <= 6 ? 'deficit' : state.shiftReps <= 8 ? 'balance' : 'reserve';
        SOUND.playSliderTick(state.shiftReps, status);
      }
      if (MOTION) MOTION.pulseElement(document.getElementById('sim-status-pill'));
    });
  });

  /* ========================================================================
     Интерактив №4: Модальное окно «Показать рекомендацию»
     ======================================================================== */

  const modal = document.getElementById('recommendation-modal');
  const openModalBtns = document.querySelectorAll('[data-open-modal="recommendation"]');
  const closeModalBtns = modal.querySelectorAll('[data-close-modal]');
  const jumpDecisionBtn = document.getElementById('modal-jump-decision');
  let lastFocusedEl = null;

  function openModal() {
    lastFocusedEl = document.activeElement;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    if (SOUND) SOUND.playModalOpen();
    const closeBtn = modal.querySelector('.modal__close');
    if (closeBtn) closeBtn.focus();
  }

  function closeModal() {
    if (modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('modal-open');
    if (SOUND) SOUND.playModalClose();
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
  }

  openModalBtns.forEach((btn) => btn.addEventListener('click', openModal));
  closeModalBtns.forEach((btn) => btn.addEventListener('click', closeModal));

  jumpDecisionBtn.addEventListener('click', () => {
    closeModal();
    const target = document.getElementById('decision');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) {
      closeModal();
    }
  });

  /* ========================================================================
     Инициализация
     ======================================================================== */
  renderPeriodKPIs();
  renderDynamicsChart();
  renderFunnel();
  renderSimulator();
})();
