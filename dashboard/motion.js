/**
 * NovaSkill — Моушен-движок:
 * 1) Интро-заставка с автопопыткой запуска музыки и плавным раскрытием Hero
 * 2) Счётчики цифр при появлении (data-count) и плавное перетекание при переключениях
 * 3) 3D-наклон и световой блик на видео-ячейках (data-tilt)
 * 4) Оптимизация видеоциклов: автопауза за пределами экрана через IntersectionObserver
 * 5) Каскадное появление секций и анимация шкал
 */
window.NovaMotion = (function () {
  'use strict';

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const activeTweens = new WeakMap();

  function formatCount(val, fmt, prefix = '', suffix = '') {
    let body = '';
    if (fmt === 'hm') {
      const totalMin = Math.round(val * 60);
      const h = Math.floor(totalMin / 60);
      const m = totalMin % 60;
      body = `${h} ч ${m} мин`;
    } else if (fmt === 'mult') {
      body = `×${val.toFixed(1).replace('.', ',')}`;
    } else if (fmt === 'dec1') {
      body = val.toFixed(1).replace('.', ',');
    } else if (fmt === 'ratio') {
      body = `${val.toFixed(1).replace('.', ',')} : 1`;
    } else if (fmt === 'approx') {
      body = `~${val.toFixed(1).replace('.', ',')}`;
    } else {
      body = String(Math.round(val));
    }
    return `${prefix}${body}${suffix}`;
  }

  function animateValue(el, toVal, formatter, duration = 420) {
    if (!el) return;
    if (prefersReduced) {
      el.textContent = formatter(toVal);
      el.dataset.numVal = String(toVal);
      return;
    }

    const prevRaf = activeTweens.get(el);
    if (prevRaf) cancelAnimationFrame(prevRaf);

    const fromVal = el.dataset.numVal !== undefined ? Number(el.dataset.numVal) : 0;
    if (!Number.isFinite(fromVal) || Math.abs(toVal - fromVal) < 0.001) {
      el.textContent = formatter(toVal);
      el.dataset.numVal = String(toVal);
      return;
    }

    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = formatter(fromVal + (toVal - fromVal) * eased);
      if (t < 1) {
        activeTweens.set(el, requestAnimationFrame(tick));
      } else {
        el.textContent = formatter(toVal);
        el.dataset.numVal = String(toVal);
        activeTweens.delete(el);
      }
    };
    activeTweens.set(el, requestAnimationFrame(tick));
  }

  function runCountersInside(root) {
    if (!root) return;
    root.querySelectorAll('[data-count]').forEach((el) => {
      if (el.dataset.counted) return;
      el.dataset.counted = '1';
      const target = Number(el.dataset.count);
      const fmt = el.dataset.format || 'int';
      const prefix = el.dataset.prefix || '';
      const suffix = el.dataset.suffix || '';
      el.dataset.numVal = '0';
      animateValue(el, target, (v) => formatCount(v, fmt, prefix, suffix), 750);
    });
  }

  /* 3D-параллакс наклон и световой блик */
  function initTiltFrames() {
    if (prefersReduced) return;
    const isFine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!isFine) return;

    document.querySelectorAll('[data-tilt]').forEach((card) => {
      let tx = 0, ty = 0, cx = 0, cy = 0, raf = null;
      const glare = card.querySelector('.art-frame__glare');

      const step = () => {
        cx += (tx - cx) * 0.14;
        cy += (ty - cy) * 0.14;
        card.style.transform = `perspective(950px) rotateX(${cx.toFixed(2)}deg) rotateY(${cy.toFixed(2)}deg) translateY(${tx || ty ? '-2px' : '0px'})`;
        if (Math.abs(tx - cx) > 0.03 || Math.abs(ty - cy) > 0.03) {
          raf = requestAnimationFrame(step);
        } else {
          raf = null;
        }
      };

      card.addEventListener('mousemove', (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        ty = (px - 0.5) * 8;
        tx = (0.5 - py) * 6;
        if (glare) {
          glare.style.opacity = '1';
          glare.style.background = `radial-gradient(circle 240px at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.34), transparent 72%)`;
        }
        if (!raf) raf = requestAnimationFrame(step);
      });

      card.addEventListener('mouseleave', () => {
        tx = 0; ty = 0;
        if (glare) glare.style.opacity = '0';
        if (!raf) raf = requestAnimationFrame(step);
      });
    });
  }

  /* Автопауза видеоциклов вне экрана для плавной работы и экономии батареи */
  function initVideoPlayback() {
    const videos = Array.from(document.querySelectorAll('video.loop-video'));
    if (!videos.length) return;
    if (prefersReduced) {
      videos.forEach((v) => v.pause());
      return;
    }

    if (typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const v = entry.target;
          if (entry.isIntersecting) {
            v.play().catch(() => {});
          } else {
            v.pause();
          }
        });
      },
      { threshold: 0.05 }
    );
    videos.forEach((v) => obs.observe(v));
  }

  /* Каскадные появления секций при скролле */
  function initScrollReveals() {
    const items = Array.from(document.querySelectorAll('[data-reveal]'));
    if (!items.length || prefersReduced || typeof IntersectionObserver === 'undefined') {
      items.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const vh = window.innerHeight || 900;
    const toObserve = [];
    items.forEach((el) => {
      if (el.getBoundingClientRect().top < vh * 0.96) {
        el.classList.add('is-visible');
      } else {
        el.classList.add('reveal-pending');
        toObserve.push(el);
      }
    });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.remove('reveal-pending');
            entry.target.classList.add('is-visible');
            runCountersInside(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );
    toObserve.forEach((el) => observer.observe(el));
  }

  /* Интро-заставка + автозапуск музыки (если разрешил браузер) */
  function initIntroGate() {
    const gate = document.getElementById('intro-gate');
    const playBtn = document.getElementById('intro-play');
    const skipBtn = document.getElementById('intro-skip');
    const sound = window.NovaSound;

    if (!gate) {
      document.body.classList.remove('intro-active');
      runCountersInside(document.querySelector('.hero-x'));
      return;
    }

    const closeGate = (withMusic) => {
      if (gate.classList.contains('is-hidden')) return;
      gate.classList.add('is-hidden');
      document.body.classList.remove('intro-active');

      if (withMusic && sound) {
        sound.playIntro();
        sound.startMusic();
        window.dispatchEvent(new CustomEvent('novasound:sync', { detail: { playing: true } }));
      }
      setTimeout(() => runCountersInside(document.querySelector('.hero-x')), 140);
    };

    // URL-параметр ?nointro=1 для мгновенного открытия без заставки
    const params = new URLSearchParams(window.location.search);
    if (params.get('nointro') === '1') {
      closeGate(false);
      return;
    }

    // Пробуем автозапуск музыки сразу при входе (если политика браузера разрешает)
    if (sound && typeof sound.tryAutoplay === 'function') {
      sound.tryAutoplay().then((started) => {
        if (started) {
          window.dispatchEvent(new CustomEvent('novasound:sync', { detail: { playing: true } }));
          closeGate(false);
        }
      });
    }

    if (playBtn) playBtn.addEventListener('click', () => closeGate(true));
    if (skipBtn) skipBtn.addEventListener('click', () => closeGate(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !gate.classList.contains('is-hidden')) {
        closeGate(false);
      }
    });
  }

  function pulseElement(el) {
    if (!el || prefersReduced) return;
    el.classList.remove('motion-pop');
    void el.offsetWidth;
    el.classList.add('motion-pop');
  }

  function init() {
    initIntroGate();
    initTiltFrames();
    initVideoPlayback();
    initScrollReveals();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  return { animateValue, pulseElement };
})();
