/* ==========================================================================
   Wrapped Daily 2026 — Minimal Slideshow Controller (EN)
   - Only top progress bar (zero header clutter)
   - Linear slideshow (no skipping ahead), capture-phase ArrowLeft/ArrowRight
   - Silent drag-and-drop JSON replacement & automatic wrapped-data.json load
   ========================================================================== */
(function () {
  window.WRAPPED = window.WRAPPED || {};

  const app = {
    geoWorldIndex: null,
    geoBelgiumIndex: null,
    state: null,
    loadedChallenges: [],
    isCustomData: false,
    selectedPlayerId: null,
    deck: [],
    currentIndex: 0,
    lastDir: 'next'
  };

  const $ = (id) => document.getElementById(id);
  const elProgress = $('progressTrack');
  const elViewport = $('slideViewport');
  const elBtnPrev = $('btnPrev');
  const elBtnNext = $('btnNext');
  const elCounter = $('slideCounter');
  const elFileInput = $('jsonFileInput');
  const elDropOverlay = $('dropOverlay');
  const elToast = $('toast');

  let toastTimer = null;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), 3200);
  }

  function rebuildDeck(keepSlideId) {
    app.deck = window.WRAPPED.Slides.buildDeck(app.state, app.selectedPlayerId);
    if (keepSlideId) {
      const idx = app.deck.findIndex(s => s.id === keepSlideId);
      app.currentIndex = idx >= 0 ? idx : 0;
    } else if (app.currentIndex >= app.deck.length) {
      app.currentIndex = Math.max(0, app.deck.length - 1);
    }
    renderChrome();
    renderCurrentSlide();
  }

  function renderChrome() {
    const activeSlide = app.deck[app.currentIndex];
    const activeChapter = activeSlide ? activeSlide.chapter : 'welcome';
    document.documentElement.setAttribute('data-chapter', activeChapter);

    elProgress.innerHTML = app.deck.map((s, i) => {
      const cls = i === app.currentIndex ? 'active' : (i < app.currentIndex ? 'done' : '');
      return `<div class="progress-seg ${cls}" aria-label="Slide ${i + 1}: ${s.title}"></div>`;
    }).join('');

    elBtnPrev.disabled = app.currentIndex <= 0;
    elBtnNext.disabled = app.currentIndex >= app.deck.length - 1;
    elCounter.textContent = `${app.currentIndex + 1} / ${app.deck.length}`;
  }

  function renderCurrentSlide() {
    window.WRAPPED.MapViews.cleanupMaps();
    elViewport.innerHTML = '';

    const slideDef = app.deck[app.currentIndex];
    if (!slideDef) return;

    window.WRAPPED.Slides.renderSlide(elViewport, slideDef, {
      state: app.state,
      selectedPlayerId: app.selectedPlayerId,
      geoWorld: app.geoWorldIndex.geojson,
      geoBelgium: app.geoBelgiumIndex.geojson,
      actions: {
        next: () => goToIndex(app.currentIndex + 1),
        prev: () => goToIndex(app.currentIndex - 1),
        goToIndex,
        jumpToSlide,
        selectPlayer,
        toast: showToast
      }
    });

    const slideEl = elViewport.querySelector('.slide');
    if (slideEl) {
      slideEl.classList.add(app.lastDir === 'prev' ? 'dir-prev' : 'dir-next');
      animateSlideEntrance(slideEl, slideDef.id);
    }
    if (document.activeElement && document.activeElement !== document.body && slideDef.id !== 'picker') {
      try { document.activeElement.blur(); } catch (_) {}
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function animateSlideEntrance(slideEl, slideId) {
    // 1. Staggered reveal on cards & rows
    const staggerTargets = slideEl.querySelectorAll('.kpi-card, .champ-card, .award-card, .spot-card, .mini-row, .nemesis-strip');
    staggerTargets.forEach((el, idx) => {
      el.style.setProperty('--stagger-i', Math.min(idx, 10));
      el.classList.add('wrapped-stagger');
    });

    // 2. Smooth Spotify-Wrapped count-up on primary numeric KPI values
    slideEl.querySelectorAll('.kpi-value').forEach((el) => {
      if (el.children.length > 0) return; // skip complex multi-span values
      const raw = (el.textContent || '').trim();
      const match = raw.match(/^([^0-9-]*)([0-9][0-9,.]*)(.*)$/);
      if (!match) return;
      const prefix = match[1];
      const numStr = match[2];
      const suffix = match[3];
      const target = Number(numStr.replace(/,/g, ''));
      if (!Number.isFinite(target) || target <= 0) return;
      const hasDecimals = numStr.includes('.');
      const decimals = hasDecimals ? (numStr.split('.')[1] || '').length : 0;
      const duration = 620;
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const val = target * eased;
        const formatted = hasDecimals
          ? val.toFixed(decimals)
          : Math.round(val).toLocaleString('en-US');
        el.textContent = prefix + formatted + suffix;
        if (t < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    // 3. Belgian confetti celebrations on Finale Share Card & Chapter Intros!
    if (slideId === 'finale-share') {
      launchConfettiBurst('full');
      playSound('chime');
    } else if (slideId && slideId.endsWith('-intro')) {
      launchConfettiBurst('mini');
      playSound('chime');
    } else {
      playSound('whoosh');
    }
  }

  // ---------- Lightweight Web Audio Sound FX (Zero external files, muteable) ----------
  let audioCtx = null;
  let soundMuted = false;

  function getAudioCtx() {
    if (soundMuted) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (_) { return null; }
  }

  function playSound(type) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    try {
      if (type === 'whoosh') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(210, now);
        osc.frequency.exponentialRampToValueAtTime(420, now + 0.08);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.1);
      } else if (type === 'reveal') {
        [330, 440, 554.37, 659.25].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.06);
          gain.gain.setValueAtTime(0.06, now + i * 0.06);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.35);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(now + i * 0.06); osc.stop(now + i * 0.06 + 0.38);
        });
      } else if (type === 'chime') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.055);
          gain.gain.setValueAtTime(0.05, now + i * 0.055);
          gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.45);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(now + i * 0.055); osc.stop(now + i * 0.055 + 0.48);
        });
      }
    } catch (_) {}
  }

  window.WRAPPED.FX = {
    play: playSound,
    confetti: launchConfettiBurst
  };

  // Inject subtle mute/unmute pill in bottom-right corner
  (function mountSoundToggle() {
    if (document.getElementById('soundToggleBtn')) return;
    const btn = document.createElement('button');
    btn.id = 'soundToggleBtn';
    btn.type = 'button';
    btn.title = 'Toggle sound effects';
    btn.textContent = '🔊';
    Object.assign(btn.style, {
      position: 'fixed', bottom: '18px', right: '18px', zIndex: '950',
      width: '38px', height: '38px', borderRadius: '50%',
      background: 'rgba(20, 17, 23, 0.85)', color: '#fdda24',
      border: '1px solid rgba(253, 218, 36, 0.32)', cursor: 'pointer',
      fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center',
      backdropFilter: 'blur(8px)'
    });
    btn.addEventListener('click', () => {
      soundMuted = !soundMuted;
      btn.textContent = soundMuted ? '🔇' : '🔊';
      btn.style.opacity = soundMuted ? '0.55' : '1';
      if (!soundMuted) playSound('whoosh');
    });
    document.body.appendChild(btn);
  })();

  function launchConfettiBurst(size) {
    const existing = document.getElementById('wrappedConfettiCanvas');
    if (existing) existing.remove();
    const canvas = document.createElement('canvas');
    canvas.id = 'wrappedConfettiCanvas';
    Object.assign(canvas.style, {
      position: 'fixed', inset: '0', width: '100vw', height: '100vh',
      pointerEvents: 'none', zIndex: '9999'
    });
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const isMini = size === 'mini';
    const count = isMini ? 32 : 76;
    const maxMs = isMini ? 1650 : 2400;
    const colors = ['#fdda24', '#ef3340', '#fff8e7', '#ff9f1c', '#ffe66d'];
    const particles = Array.from({ length: count }, () => ({
      x: canvas.width * (0.12 + Math.random() * 0.76),
      y: -10 - Math.random() * (isMini ? 80 : 140),
      vx: (Math.random() - 0.5) * 4.4,
      vy: 2.5 + Math.random() * 4.2,
      size: 5 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.24,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));
    const t0 = performance.now();
    const draw = (now) => {
      const elapsed = now - t0;
      if (elapsed > maxMs) { canvas.remove(); return; }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const fadeStart = maxMs - 650;
      const alpha = elapsed > fadeStart ? Math.max(0, 1 - (elapsed - fadeStart) / 650) : 1;
      ctx.globalAlpha = alpha;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.rot += p.vrot;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
        ctx.restore();
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  }

  function goToIndex(targetIdx) {
    if (targetIdx < 0 || targetIdx >= app.deck.length || targetIdx === app.currentIndex) return;
    if (targetIdx >= 2 && !app.selectedPlayerId && app.state) {
      app.selectedPlayerId = '__GROUP__';
      app.deck = window.WRAPPED.Slides.buildDeck(app.state, app.selectedPlayerId);
      targetIdx = Math.min(targetIdx, app.deck.length - 1);
    }
    app.lastDir = targetIdx < app.currentIndex ? 'prev' : 'next';
    app.currentIndex = targetIdx;
    renderChrome();
    renderCurrentSlide();
  }

  function jumpToSlide(slideId) {
    const idx = app.deck.findIndex(s => s.id === slideId);
    if (idx >= 0) goToIndex(idx);
  }

  function selectPlayer(playerId, advanceToStory) {
    app.selectedPlayerId = playerId;
    app.lastDir = 'next';
    app.deck = window.WRAPPED.Slides.buildDeck(app.state, app.selectedPlayerId);
    app.currentIndex = advanceToStory ? Math.min(2, app.deck.length - 1) : Math.min(app.currentIndex, app.deck.length - 1);
    renderChrome();
    renderCurrentSlide();
  }

  function ingestRawJson(rawJson, sourceLabel, mergeWithExisting) {
    const DE = window.WRAPPED.DataEngine;
    const incoming = DE.extractChallengesFromJson(rawJson);
    if (!incoming.length) {
      showToast('Invalid JSON: no valid challenges or entries found.');
      return false;
    }

    const isDemoPayload = Boolean(rawJson && rawJson.meta && rawJson.meta.isDemo) && !sourceLabel;
    if (mergeWithExisting && app.isCustomData && app.loadedChallenges.length) {
      app.loadedChallenges = DE.mergeChallengesByToken(app.loadedChallenges, incoming);
    } else {
      app.loadedChallenges = incoming;
    }
    app.isCustomData = Boolean(sourceLabel) || !isDemoPayload;

    const mergedPayload = {
      meta: {
        year: (rawJson && rawJson.meta && rawJson.meta.year) || 2026,
        exportedAt: (rawJson && (rawJson.exportedAt || (rawJson.meta && rawJson.meta.exportedAt))) || null,
        isDemo: isDemoPayload
      },
      challenges: app.loadedChallenges
    };

    app.state = DE.buildWrappedState(
      mergedPayload,
      app.geoWorldIndex,
      app.geoBelgiumIndex
    );

    if (app.selectedPlayerId && app.selectedPlayerId !== '__GROUP__' && !app.state.playersById[app.selectedPlayerId]) {
      app.selectedPlayerId = null;
    }
    app.currentIndex = 0;
    app.lastDir = 'next';
    rebuildDeck();
    if (sourceLabel) {
      const cats = app.state.categories;
      const summary = `W:${cats.world.challenges} · BE:${cats.belgium.challenges} · C:${cats.country.challenges}`;
      showToast(`Loaded ${app.state.meta.totalChallenges} challenges (${summary}) — drop more JSONs to merge!`);
    }
    return true;
  }

  async function handleJsonFiles(fileList) {
    const files = Array.from(fileList || []).filter(f => f && f.name.toLowerCase().endsWith('.json'));
    if (!files.length) return;
    let totalIncoming = 0;
    let lastJson = null;
    const DE = window.WRAPPED.DataEngine;

    for (let i = 0; i < files.length; i++) {
      try {
        const txt = await files[i].text();
        const parsed = JSON.parse(txt);
        const ch = DE.extractChallengesFromJson(parsed);
        if (ch.length) {
          totalIncoming += ch.length;
          lastJson = parsed;
          if (!app.isCustomData) {
            app.loadedChallenges = ch;
            app.isCustomData = true;
          } else {
            app.loadedChallenges = DE.mergeChallengesByToken(app.loadedChallenges, ch);
          }
        }
      } catch (err) {
        console.error('Failed to parse', files[i].name, err);
      }
    }

    if (!totalIncoming || !lastJson) {
      showToast('Could not find valid challenge data in dropped JSON file(s).');
      return;
    }

    ingestRawJson(
      { meta: { year: 2026, isDemo: false }, challenges: app.loadedChallenges },
      files.map(f => f.name).join(' + '),
      false
    );
  }

  function bindGlobalEvents() {
    elBtnPrev.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      goToIndex(app.currentIndex - 1);
    });
    elBtnNext.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      goToIndex(app.currentIndex + 1);
    });

    elFileInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files.length) handleJsonFiles(e.target.files);
      elFileInput.value = '';
    });

    // Bulletproof capture-phase ArrowLeft / ArrowRight navigation with 160ms debounce
    let lastKeyNavAt = 0;
    document.addEventListener('keydown', (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key || '';
      const code = e.code || '';
      const isRight = key === 'ArrowRight' || code === 'ArrowRight' || key === 'PageDown';
      const isLeft = key === 'ArrowLeft' || code === 'ArrowLeft' || key === 'PageUp';
      if (!isRight && !isLeft) return;

      const active = document.activeElement;
      const tag = (active && active.tagName || '').toLowerCase();
      // Only block arrows if user is actively typing text inside a non-empty search box
      if ((tag === 'input' || tag === 'textarea') && active.value && active.value.length > 0) {
        return;
      }

      const now = performance.now();
      if (now - lastKeyNavAt < 160) {
        e.preventDefault();
        return;
      }
      lastKeyNavAt = now;

      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();

      if (isRight) goToIndex(app.currentIndex + 1);
      else goToIndex(app.currentIndex - 1);
    }, true);

    // Mobile swipe navigation
    let touchStartX = 0, touchStartY = 0, touchIgnored = false;
    window.addEventListener('touchstart', (e) => {
      touchIgnored = Boolean(e.target.closest('.leaflet-container, .lb-scroll, input'));
      if (e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
      if (touchIgnored || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) goToIndex(app.currentIndex + 1);
        else goToIndex(app.currentIndex - 1);
      }
    }, { passive: true });

    // Silent window-wide drag & drop JSON upload
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        dragDepth++;
        elDropOverlay.hidden = false;
      }
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('dragleave', () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) elDropOverlay.hidden = true;
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      elDropOverlay.hidden = true;
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
        handleJsonFiles(e.dataTransfer.files);
      }
    });
  }

  async function init() {
    bindGlobalEvents();
    app.geoWorldIndex = window.WRAPPED.GeoEngine.buildGeoIndex(window.WRAPPED_GEO_WORLD);
    app.geoBelgiumIndex = window.WRAPPED.GeoEngine.buildGeoIndex(window.WRAPPED_GEO_BELGIUM);

    let loadedJson = null;
    try {
      const resp = await fetch('./data/wrapped-data.json', { cache: 'no-store' });
      if (resp.ok) loadedJson = await resp.json();
    } catch (_) {}

    if (!loadedJson && window.WRAPPED_DEMO_DATA) loadedJson = window.WRAPPED_DEMO_DATA;
    if (loadedJson) ingestRawJson(loadedJson, null);
    else elViewport.innerHTML = `<div class="glass-card">No dataset found. Drop your JSON file into this window to start.</div>`;
  }

  window.addEventListener('DOMContentLoaded', init);
})();
