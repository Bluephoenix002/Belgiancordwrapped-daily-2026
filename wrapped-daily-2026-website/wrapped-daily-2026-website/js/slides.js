/* ==========================================================================
   Wrapped Daily 2026 — Crisp English Slideshow (23 Slides, Exactly 3 Maps)
   - Map 1: World Country Average Map (Chapter 1)
   - Map 2: Belgium 10 Provinces Map (Chapter 2)
   - Map 3: All 2026 Locations Map (Played by You + Missed Challenges)
   - Wins-first Leaderboards (Total, World, Belgium, Country Wins)
   - No Heartbreak, No Missed Kilometers, No Clutch Factor
   ========================================================================== */
(function () {
  window.WRAPPED = window.WRAPPED || {};

  const CAT_META = {
    world: {
      chapter: 'world',
      num: 1,
      label: 'World (Challenge Link 1)',
      chapterTitle: 'Daily World Games (Challenge Link 1)',
      icon: '🌍',
      regionSingular: 'country',
      isBelgium: false
    },
    belgium: {
      chapter: 'belgium',
      num: 2,
      label: 'Belgium',
      chapterTitle: 'Daily Belgium Games',
      icon: '🇧🇪',
      regionSingular: 'province',
      isBelgium: true
    },
    country: {
      chapter: 'country',
      num: 3,
      label: 'Random Countries',
      shortLabel: 'Country',
      chapterTitle: 'Daily Country Games',
      icon: '🗺️',
      regionSingular: 'country',
      isBelgium: false
    }
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmt(n) {
    if (n === null || n === undefined || Number.isNaN(n)) return '—';
    return Number(n).toLocaleString('en-US');
  }

  function fmtDist(meters) {
    return window.WRAPPED.MapViews.formatDist(meters || 0);
  }

  function initials(nick) {
    const clean = String(nick || '?').trim();
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }

  function scoreTone(score) {
    if (score >= 4500) return 'good';
    if (score >= 2500) return 'mid';
    return 'bad';
  }

  /* ========================================================================
     23-SLIDE STREAMLINED DECK (13 SLIDES IN GROUP MODE)
     ======================================================================== */
  function buildDeck(state, selectedPlayerId) {
    const isGroupOnly = selectedPlayerId === '__GROUP__';
    const player = !isGroupOnly && selectedPlayerId ? state.playersById[selectedPlayerId] : null;
    const deck = [];

    // Chapter 0: Welcome & Player Picker
    deck.push({ id: 'welcome', chapter: 'welcome', title: 'Welcome' });
    deck.push({ id: 'picker', chapter: 'welcome', title: 'Choose Player' });

    // Chapters 1, 2, 3: World, Belgium, Country
    let firstActiveCat = true;
    ['world', 'belgium', 'country'].forEach(cat => {
      const catData = state.categories[cat];
      if (!catData || !catData.hasData) return;

      if (firstActiveCat) {
        deck.push({ id: `${cat}-intro`, chapter: cat, cat, title: `Chapter ${CAT_META[cat].num}` });
        firstActiveCat = false;
      }

      if (!isGroupOnly && player) {
        const pCat = player.byCat[cat];
        if (pCat.games === 0) {
          deck.push({ id: `${cat}-empty-personal`, chapter: cat, cat, title: `${CAT_META[cat].label} — Your Stats` });
        } else {
          deck.push({ id: `${cat}-p-overview`, chapter: cat, cat, title: `${CAT_META[cat].label} — Your Stats` });
          // ONLY World (Map 1) and Belgium (Map 2) have category maps!
          if (cat === 'world' || cat === 'belgium') {
            deck.push({ id: `${cat}-map`, chapter: cat, cat, title: `${CAT_META[cat].label} — Map` });
          }
          deck.push({ id: `${cat}-p-spots`, chapter: cat, cat, title: `${CAT_META[cat].label} — Best & Worst` });
        }
      } else if (cat === 'world' || cat === 'belgium') {
        // In Group-only mode, show Map 1 (World) & Map 2 (Belgium) as group choropleth
        deck.push({ id: `${cat}-map`, chapter: cat, cat, title: `${CAT_META[cat].label} — Map` });
      }

      deck.push({ id: `${cat}-g-hub`, chapter: cat, cat, title: `${CAT_META[cat].label} — Leaderboard & Extremes` });
    });

    // Chapter 4: The Grand Finale
    deck.push({ id: 'finale-all-locations', chapter: 'finale', title: 'All 2026 Locations Map' }); // Map 3!
    deck.push({ id: 'finale-continents', chapter: 'finale', title: 'Continent Dominance' });
    deck.push({ id: 'finale-modes', chapter: 'finale', title: 'Mode Split' });
    deck.push({ id: 'finale-speed', chapter: 'finale', title: 'Speed Demons' });
    deck.push({ id: 'finale-fatigue', chapter: 'finale', title: 'Round Fatigue' });
    deck.push({ id: 'finale-podium', chapter: 'finale', title: 'Podium King' });
    deck.push({ id: 'finale-rivalry', chapter: 'finale', title: 'Biggest Rivalry' });
    deck.push({ id: 'finale-leaderboard', chapter: 'finale', title: 'Total Wins Leaderboard' });
    deck.push({ id: 'finale-share', chapter: 'finale', title: 'Your 2026 Profile & Share Card' });

    return deck;
  }

  /* ========================================================================
     REUSABLE COMPONENTS (WINS-FIRST LEADERBOARD & MAP-FREE EXTREMES CARDS)
     ======================================================================== */
  function mountLeaderboardInto(hostEl, opts) {
    const {
      rows,
      columns,
      selectedPlayerId,
      defaultSortKey = 'wins',
      defaultMinGames = 5
    } = opts;

    const myRow = selectedPlayerId ? rows.find(r => r.playerId === selectedPlayerId) : null;
    const maxGames = rows.reduce((m, r) => Math.max(m, r.games), 0);
    const effectiveMin = maxGames >= defaultMinGames ? defaultMinGames : 1;

    let sortKey = defaultSortKey;
    let sortDir = 'desc';
    let filterQualified = maxGames >= defaultMinGames; // Min. 5 games ON by default (toggleable!)

    hostEl.innerHTML = `
      <div class="lb-controls">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          ${maxGames >= defaultMinGames ? `
            <button class="toggle-pill ${filterQualified ? 'active' : ''}" id="lbFilterBtn" type="button">
              <span class="toggle-dot"></span>
              <span>${filterQualified ? `Min. ${effectiveMin} games active` : `Filter: min. ${effectiveMin} games`}</span>
            </button>
          ` : ''}
          <span class="mono" id="lbCountNote" style="font-size:0.78rem;color:var(--text-muted)"></span>
        </div>
        <div style="font-size:0.76rem;color:var(--text-dim)">Click column headers to sort</div>
      </div>
      <div class="lb-wrap">
        <div class="lb-scroll">
          <table class="lb-table">
            <thead id="lbHead"></thead>
            <tbody id="lbBody"></tbody>
          </table>
        </div>
      </div>
    `;

    const headEl = hostEl.querySelector('#lbHead');
    const bodyEl = hostEl.querySelector('#lbBody');
    const countNote = hostEl.querySelector('#lbCountNote');
    const filterBtn = hostEl.querySelector('#lbFilterBtn');

    function drawTable() {
      let list = filterQualified ? rows.filter(r => r.games >= effectiveMin) : rows.slice();
      if (myRow && !list.some(r => r.playerId === myRow.playerId)) list.push(myRow);

      list.sort((a, b) => {
        const av = a[sortKey] == null ? -Infinity : a[sortKey];
        const bv = b[sortKey] == null ? -Infinity : b[sortKey];
        if (av === bv) return (b.avgRound - a.avgRound) || (b.totalPoints - a.totalPoints);
        return sortDir === 'desc' ? (bv - av) : (av - bv);
      });

      const hiddenCount = rows.length - list.length;
      countNote.textContent = `${list.length} players` +
        (hiddenCount > 0 ? ` (${hiddenCount} with <${effectiveMin} games hidden)` : '');

      headEl.innerHTML = `<tr>
        <th data-sort="rank">#</th>
        <th data-sort="nick">Player</th>
        ${columns.map(col => {
          const isSorted = sortKey === col.key;
          const arrow = isSorted ? (sortDir === 'desc' ? ' ↓' : ' ↑') : '';
          return `<th data-sort="${col.key}" class="${isSorted ? 'sorted' : ''}">${col.label}${arrow}</th>`;
        }).join('')}
      </tr>`;

      bodyEl.innerHTML = list.map((r, idx) => {
        const rank = idx + 1;
        const isMe = selectedPlayerId && r.playerId === selectedPlayerId;
        const badgeCls = rank === 1 ? 'r1' : (rank === 2 ? 'r2' : (rank === 3 ? 'r3' : ''));
        const medal = rank === 1 ? '🥇' : (rank === 2 ? '🥈' : (rank === 3 ? '🥉' : rank));
        return `<tr class="${isMe ? 'is-me' : ''}">
          <td><span class="rank-badge ${badgeCls}">${medal}</span></td>
          <td>${esc(r.nick)}${isMe ? '<span class="me-tag">YOU</span>' : ''}</td>
          ${columns.map(col => `<td>${col.render ? col.render(r) : fmt(r[col.key])}</td>`).join('')}
        </tr>`;
      }).join('');

      headEl.querySelectorAll('th[data-sort]').forEach(th => {
        const key = th.getAttribute('data-sort');
        if (key === 'rank' || key === 'nick') return;
        th.addEventListener('click', () => {
          if (sortKey === key) sortDir = sortDir === 'desc' ? 'asc' : 'desc';
          else {
            sortKey = key;
            sortDir = key === 'avgKm' || key === 'avgTime' ? 'asc' : 'desc';
          }
          drawTable();
        });
      });

      const meTr = bodyEl.querySelector('tr.is-me');
      if (meTr) setTimeout(() => { try { meTr.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {} }, 120);
    }

    if (filterBtn) {
      filterBtn.addEventListener('click', () => {
        filterQualified = !filterQualified;
        filterBtn.classList.toggle('active', filterQualified);
        filterBtn.querySelector('span:last-child').textContent = filterQualified
          ? `Min. ${effectiveMin} games active`
          : `Filter: min. ${effectiveMin} games`;
        drawTable();
      });
    }

    drawTable();
  }

  function mountGroupExtremesCards(hostEl, opts) {
    const { cat, meta, catGroup, year, toast } = opts;
    let modeTab = 'hardest';
    let gameMode = 'all'; // 'all' | 'NMPZ' | 'NM' | 'Move'

    hostEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px">
        <div class="tab-group" id="extSubTabs">
          <button class="tab-btn active" data-tab="hardest" type="button">💀 Hardest (Top 10)</button>
          <button class="tab-btn" data-tab="easiest" type="button">🌟 Easiest (Top 10)</button>
        </div>
        <div class="tab-group" id="extModeFilter">
          <button class="tab-btn active" data-gm="all" type="button">All</button>
          <button class="tab-btn" data-gm="NMPZ" type="button">NMPZ</button>
          <button class="tab-btn" data-gm="NM" type="button">NM</button>
          <button class="tab-btn" data-gm="Move" type="button">Move</button>
        </div>
      </div>

      <div class="challenge-banner" id="challengeMapBanner" style="margin-top:0;margin-bottom:12px"></div>
      <div class="spots-split">
        <div class="map-shell" style="height:360px">
          <div class="map-canvas" id="extremesMapCanvas"></div>
        </div>
        <div class="spots-list-compact" id="extremesGrid"></div>
      </div>
    `;

    const gridEl = hostEl.querySelector('#extremesGrid');
    const mapCanvas = hostEl.querySelector('#extremesMapCanvas');
    const bannerEl = hostEl.querySelector('#challengeMapBanner');

    function draw() {
      window.WRAPPED.MapViews.cleanupMaps();
      const allLocs = (catGroup.locations || []).filter(r => gameMode === 'all' || r.mode === gameMode);
      const multi = allLocs.filter(r => r.players >= 3);
      const basePool = multi.length >= 10 ? multi : allLocs.filter(r => r.players >= 2);
      const pool = modeTab === 'hardest'
        ? basePool.filter(r => !(cat === 'belgium' && (r.lat < 49.45 || r.lat > 51.55 || r.lng < 2.50 || r.lng > 6.45)))
        : basePool;
      const items = (pool.length ? pool : allLocs)
        .slice()
        .sort((a, b) => modeTab === 'hardest'
          ? ((a.avgScore - b.avgScore) || (b.avgKm - a.avgKm))
          : ((b.avgScore - a.avgScore) || (a.avgKm - b.avgKm)))
        .slice(0, 10);

      const linksCfg = (window.WRAPPED_CONFIG && window.WRAPPED_CONFIG.challengeLinks) || {};
      const linkKey = `${cat}${modeTab === 'hardest' ? 'Hardest' : 'Easiest'}`;
      const customUrl = String(linksCfg[linkKey] || '').trim();
      const nmUrl = cat === 'world' && modeTab === 'hardest' ? String(linksCfg.worldHardestNM || '').trim() : '';
      const nmpzUrl = cat === 'world' && modeTab === 'hardest' ? String(linksCfg.worldHardestNMPZ || '').trim() : '';
      const labelTxt = modeTab === 'hardest'
        ? `Top 10 Hardest ${meta.label} Locations (${year})`
        : `Top 10 Easiest ${meta.label} Locations (${year})`;

      let actionBtns = '';
      if (nmUrl || nmpzUrl) {
        if (nmUrl) actionBtns += `<a class="btn-primary" style="padding:9px 15px;font-size:0.82rem" href="${esc(nmUrl)}" target="_blank" rel="noopener">▶ Play Hardest NM ↗</a>`;
        if (nmpzUrl) actionBtns += `<a class="btn-primary" style="padding:9px 15px;font-size:0.82rem" href="${esc(nmpzUrl)}" target="_blank" rel="noopener">▶ Play Hardest NMPZ ↗</a>`;
      } else if (customUrl) {
        actionBtns = `<a class="btn-primary" style="padding:10px 18px;font-size:0.84rem" href="${esc(customUrl)}" target="_blank" rel="noopener">▶ Play Challenge Map ↗</a>`;
      } else {
        actionBtns = `<button class="btn-secondary" id="btnCopyMapJson" style="padding:8px 14px;font-size:0.78rem" type="button">📋 Copy Map-Maker JSON</button>`;
      }

      bannerEl.innerHTML = `
        <div class="challenge-banner-info">
          <span style="font-size:1.5rem">${modeTab === 'hardest' ? '🔥' : '🎯'}</span>
          <div>
            <div style="font-family:var(--font-display);font-weight:700;font-size:0.96rem">${esc(labelTxt)}</div>
            <div style="font-size:0.78rem;color:var(--text-muted)">
              ${(nmUrl || nmpzUrl || customUrl)
                ? 'Want to relive the toughest spots of 2026? Launch the official Belgiancord challenge map!'
                : 'The 10 most extreme locations played by our group in 2026.'}
            </div>
          </div>
        </div>
        <div class="challenge-banner-actions">
          ${actionBtns}
        </div>
      `;

      const copyBtn = bannerEl.querySelector('#btnCopyMapJson');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          const payload = {
            name: `Wrapped Daily ${year} — ${labelTxt}`,
            customCoordinates: items.map(it => ({
              lat: it.lat, lng: it.lng, heading: 0, pitch: 0, zoom: 0,
              extra: { tags: [meta.label, modeTab, `${it.avgScore} avg`] }
            }))
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(JSON.stringify(payload, null, 2))
              .then(() => toast('GeoGuessr Map-Maker JSON copied! Paste in map-making.app'))
              .catch(() => toast('Could not copy to clipboard.'));
          }
        });
      }

      const mapCtrl = window.WRAPPED.MapViews.mountNumberedSpotsMap(mapCanvas, {
        items,
        isBelgium: meta.isBelgium,
        tone: modeTab === 'hardest' ? 'worst' : 'best'
      });

      gridEl.innerHTML = items.map((it, idx) => {
        const loc = meta.isBelgium ? (it.provinceName || 'Belgium') : (it.countryName || 'Unknown');
        return `
          <div class="spot-card spot-compact-row" data-sidx="${idx}">
            <div class="spot-head">
              <span class="spot-rank">#${idx + 1}</span>
              <span class="spot-loc">${esc(loc)}</span>
              <span class="spot-score ${modeTab === 'hardest' ? 'bad' : 'good'}">${fmt(it.avgScore)} avg</span>
            </div>
            <div class="spot-meta">
              <span>${esc(it.mapName)} · R${it.round}</span>
              <span class="mono">${it.players}p · ${fmt(it.avgKm)} km</span>
            </div>
            <div class="spot-links">
              <a class="btn-xs" href="${esc(it.resultLink)}" target="_blank" rel="noopener">Challenge ↗</a>
              <a class="btn-xs accent" href="${esc(it.mapsLink)}" target="_blank" rel="noopener">Google Maps ↗</a>
            </div>
          </div>
        `;
      }).join('');

      gridEl.querySelectorAll('.spot-compact-row').forEach(card => {
        card.addEventListener('click', (e) => {
          if (e.target.closest('a')) return;
          if (mapCtrl) mapCtrl.focusIndex(Number(card.getAttribute('data-sidx')));
        });
      });
    }

    hostEl.querySelectorAll('#extSubTabs .tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        hostEl.querySelectorAll('#extSubTabs .tab-btn').forEach(x => x.classList.remove('active'));
        btn.classList.add('active');
        modeTab = btn.getAttribute('data-tab');
        draw();
      });
    });

    hostEl.querySelectorAll('#extModeFilter .tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        hostEl.querySelectorAll('#extModeFilter .tab-btn').forEach(x => x.classList.remove('active'));
        btn.classList.add('active');
        gameMode = btn.getAttribute('data-gm');
        draw();
      });
    });

    draw();
  }

  /* ========================================================================
     MAIN SLIDE RENDERER
     ======================================================================== */
  function renderSlide(container, slideDef, ctx) {
    const { state, selectedPlayerId, actions, geoWorld, geoBelgium } = ctx;
    const isGroupOnly = selectedPlayerId === '__GROUP__';
    const player = !isGroupOnly && selectedPlayerId ? state.playersById[selectedPlayerId] : null;
    const id = slideDef.id;

    // ----------------------------------------------------------------------
    // SLIDE 1 — WELCOME
    // ----------------------------------------------------------------------
    if (id === 'welcome') {
      const wrap = document.createElement('div');
      wrap.className = 'slide hero-slide';
      wrap.innerHTML = `
        <div class="be-flag-bar" aria-hidden="true">
          <span class="f-b"></span><span class="f-y"></span><span class="f-r"></span>
        </div>
        <div>
          <div class="slide-eyebrow">🇧🇪 BELGIAN GEOGUESSR DAILY · ${state.year}</div>
        </div>
        <h1 class="hero-title">Wrapped Daily <span class="grad">${state.year}</span></h1>
        <p class="hero-sub">
          Welcome to our group's ${state.year} GeoGuessr year in review.
          Pick your name for your personal journey, or jump straight into the group stats.
        </p>

        <div class="hero-actions">
          <button class="btn-primary" id="btnStartWrapped" type="button">Choose your player →</button>
          <button class="btn-secondary" id="btnStartGroup" type="button">👥 View group</button>
        </div>
      `;
      container.appendChild(wrap);
      wrap.querySelector('#btnStartWrapped').addEventListener('click', () => actions.next());
      wrap.querySelector('#btnStartGroup').addEventListener('click', () => actions.selectPlayer('__GROUP__', true));
      return;
    }

    // ----------------------------------------------------------------------
    // SLIDE 2 — PLAYER PICKER (Search + Names Only)
    // ----------------------------------------------------------------------
    if (id === 'picker') {
      let query = '';
      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="slide-head-row">
          <div>
            <div class="slide-eyebrow">Choose Player</div>
            <h2 class="slide-title">Who are <span class="grad">you</span>?</h2>
            <p class="slide-subtitle">Search your name to start your personal Wrapped Daily ${state.year}.</p>
          </div>
          <button class="btn-secondary" id="btnPickGroup" type="button">👥 View group →</button>
        </div>

        <div class="picker-toolbar">
          <div class="search-box">
            <span class="search-icon">🔍</span>
            <input type="search" id="playerSearchInput" placeholder="Search by name…" autocomplete="off" />
          </div>
        </div>

        <div class="player-grid" id="playerGrid"></div>
      `;
      container.appendChild(wrap);

      const gridEl = wrap.querySelector('#playerGrid');
      const searchEl = wrap.querySelector('#playerSearchInput');

      function drawGrid() {
        const q = query.trim().toLowerCase();
        const list = state.playersList
          .filter(p => !q || p.nick.toLowerCase().includes(q))
          .slice()
          .sort((a, b) => a.nick.localeCompare(b.nick, 'en'));

        if (!list.length) {
          gridEl.innerHTML = `<div class="glass-card" style="grid-column:1/-1;color:var(--text-muted)">No player found matching "${esc(query)}".</div>`;
          return;
        }

        gridEl.innerHTML = list.map(p => `
          <button class="player-card player-card-simple ${selectedPlayerId === p.playerId ? 'selected' : ''}" data-pid="${esc(p.playerId)}" type="button">
            <div class="player-card-top">
              <div class="player-avatar">${esc(initials(p.nick))}</div>
              <div class="player-name">${esc(p.nick)}</div>
            </div>
          </button>
        `).join('');

        gridEl.querySelectorAll('.player-card').forEach(btn => {
          btn.addEventListener('click', () => actions.selectPlayer(btn.getAttribute('data-pid'), true));
        });
      }

      searchEl.addEventListener('input', (e) => { query = e.target.value; drawGrid(); });
      wrap.querySelector('#btnPickGroup').addEventListener('click', () => actions.selectPlayer('__GROUP__', true));
      drawGrid();
      return;
    }

    // ----------------------------------------------------------------------
    // CHAPTERS 1, 2, 3 — WORLD, BELGIUM, RANDOM COUNTRIES
    // ----------------------------------------------------------------------
    if (slideDef.cat) {
      const cat = slideDef.cat;
      const meta = CAT_META[cat];
      const catGroup = state.categories[cat];
      const geojson = meta.isBelgium ? geoBelgium : geoWorld;

      // SLIDE 3 — Clean Chapter 1 Homescreen ("Hello, Avandy" -> Daily World Games)
      if (id === `${cat}-intro`) {
        const wrap = document.createElement('div');
        wrap.className = 'slide chapter-intro-slide';
        wrap.innerHTML = `
          <p class="chapter-greeting">${player ? `Hello, <strong>${esc(player.nick)}</strong>` : 'Welcome, <strong>Everyone</strong>'}</p>
          <div class="slide-eyebrow">Chapter ${meta.num} · ${meta.icon} ${meta.label}</div>
          <h1 class="hero-title" style="font-size:clamp(2.6rem,6.2vw,4.8rem)">${meta.chapterTitle}</h1>
          <p class="hero-sub" style="margin-bottom:34px">
            ${player
              ? `Ready to see how you handled the ${meta.label.toLowerCase()} in ${state.year}? First up: your own numbers.`
              : `Let's dive into our group's ${meta.label.toLowerCase()} results across ${state.year}.`}
          </p>
          <button class="btn-primary" id="btnBeginChapter" type="button">Start Chapter ${meta.num} →</button>
        `;
        container.appendChild(wrap);
        wrap.querySelector('#btnBeginChapter').addEventListener('click', () => actions.next());
        return;
      }

      // Empty personal category
      if (id === `${cat}-empty-personal` && player) {
        const wrap = document.createElement('div');
        wrap.className = 'slide';
        wrap.innerHTML = `
          <div class="cta-slide">
            <div class="slide-eyebrow">Chapter ${meta.num} · ${meta.icon} ${meta.chapterTitle}</div>
            <div class="cta-big-stat">0 games</div>
            <h2 class="slide-title" style="font-size:clamp(1.6rem,3.2vw,2.4rem)">You sat ${meta.label} out this year</h2>
            <p class="slide-subtitle" style="margin:0 auto">No personal rounds found for ${esc(player.nick)} here — see how the rest of the group did!</p>
            <button class="btn-primary cta-compare-btn" id="btnSeeGroupEmpty" type="button">See where you compare to the others →</button>
          </div>
        `;
        container.appendChild(wrap);
        wrap.querySelector('#btnSeeGroupEmpty').addEventListener('click', () => actions.next());
        return;
      }

      // Personal Overview (Wins & Avg front and center, zero group spoilers!)
      if (id === `${cat}-p-overview` && player) {
        const s = player.byCat[cat];
        const topReg = s.regions.list[0] || null;
        const wrap = document.createElement('div');
        wrap.className = 'slide';
        wrap.innerHTML = `
          <div class="slide-eyebrow">Chapter ${meta.num} · ${meta.icon} ${meta.chapterTitle}</div>
          <h2 class="slide-title">Your <span class="grad">${meta.label}</span> Stats</h2>
          <p class="slide-subtitle">
            ${fmt(s.games)} ${s.games === 1 ? 'challenge' : 'challenges'} played (${fmt(s.rounds)} rounds) · ${fmt(s.wins)} ${s.wins === 1 ? 'win' : 'wins'} (${s.winRate}% win rate).
          </p>

          <div class="kpi-grid cols-3">
            <div class="kpi-card featured">
              <div class="kpi-label">Challenges Won</div>
              <div class="kpi-value">${fmt(s.wins)}</div>
              <div class="kpi-sub">${s.winRate}% win rate · ${fmt(s.podiums)} podiums</div>
            </div>
            <div class="kpi-card featured">
              <div class="kpi-label">Avg / Round</div>
              <div class="kpi-value">${fmt(s.avgRound)}</div>
              <div class="kpi-sub">Best game avg: ${fmt(s.bestGameAvg)}</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Total Points</div>
              <div class="kpi-value">${fmt(s.totalPoints)}</div>
              <div class="kpi-sub">Best game: ${fmt(s.bestGameScore)} pts</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">5k's &amp; 4.5k+</div>
              <div class="kpi-value" style="color:var(--score-5k)">${fmt(s.fiveKs)} <span style="font-size:1.1rem;color:var(--text-muted)">/ ${fmt(s.above4500)}</span></div>
              <div class="kpi-sub">Perfect 5k snipes / 4,500+</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Avg Distance</div>
              <div class="kpi-value">${fmt(s.avgKm)} <span style="font-size:1.1rem">km</span></div>
              <div class="kpi-sub">Average miss per round</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">${cat === 'country' && topReg ? 'Strongest Country' : 'Zero-Pointers'}</div>
              ${cat === 'country' && topReg
                ? `<div class="kpi-value" style="font-size:1.7rem;color:var(--score-5k)">${esc(topReg.name)}</div><div class="kpi-sub">${fmt(topReg.avgScore)} avg (${topReg.rounds} rounds)</div>`
                : `<div class="kpi-value" style="color:${s.zeros > 0 ? 'var(--score-bad)' : 'var(--score-5k)'}">${fmt(s.zeros)}</div><div class="kpi-sub">${s.zeros === 0 ? 'Flawless discipline!' : 'Timed out or wrong planet'}</div>`}
            </div>
          </div>
        `;
        container.appendChild(wrap);
        return;
      }

      // MAP 1 (World Country Average Map) & MAP 2 (Belgium 10 Provinces Map) — Clean Choropleth Only!
      if (id === `${cat}-map`) {
        const isPersonalMap = Boolean(player);
        const regions = isPersonalMap ? player.byCat[cat].regions : catGroup.regions;
        const beSplit = meta.isBelgium ? (isPersonalMap ? player.belgiumRegions : state.groupBeRegions) : null;
        const best1 = regions.list[0] || null;
        const worst1 = regions.list.length > 1 ? regions.list[regions.list.length - 1] : null;

        const wrap = document.createElement('div');
        wrap.className = 'slide';
        wrap.innerHTML = `
          <div class="slide-head-row">
            <div>
              <div class="slide-eyebrow ${!isPersonalMap ? 'group-badge' : ''}">Chapter ${meta.num} · ${meta.icon} ${meta.isBelgium ? 'Belgium Provinces Map' : 'World Country Average Map'}</div>
              <h2 class="slide-title">
                ${meta.isBelgium
                  ? `${isPersonalMap ? 'Your ' : 'Group '}10 <span class="grad">Belgian Provinces</span>`
                  : `${isPersonalMap ? 'Your ' : 'Group '}<span class="grad">World Country</span> Average`}
              </h2>
              <p class="slide-subtitle">
                ${meta.isBelgium
                  ? `Average score per Belgian province across all ${meta.label} challenges.`
                  : `Your average score per country across all World challenges combined.`}
              </p>
            </div>
            <div class="map-legend">
              <span>&lt;1k</span>
              <div class="legend-bar" style="background:linear-gradient(90deg,#b83546 0%,#96505e 25%,#9c8f52 50%,#66996b 75%,#2fa890 100%)"></div>
              <span>4k+</span>
            </div>
          </div>

          <div class="map-shell">
            <div class="map-canvas" id="choroplethOnlyCanvas"></div>
          </div>

          <div class="region-pills-row">
            ${beSplit && beSplit.length ? beSplit.map(rg => `
              <div class="region-pill" style="border-color:rgba(var(--accent-rgb),0.35);background:rgba(var(--accent-rgb),0.1)">
                <span>🇧🇪</span>
                <span><strong>${esc(rg.name)}</strong></span>
                <span class="r-score" style="color:var(--accent)">${fmt(rg.avgScore)}</span>
              </div>
            `).join('') : ''}
            ${best1 ? `
              <div class="region-pill">
                <span>🔥 Strongest:</span>
                <span>${esc(best1.name)}</span>
                <span class="r-score" style="color:var(--score-5k)">${fmt(best1.avgScore)}</span>
              </div>
            ` : ''}
            ${worst1 ? `
              <div class="region-pill">
                <span>🧊 Toughest:</span>
                <span>${esc(worst1.name)}</span>
                <span class="r-score" style="color:var(--score-bad)">${fmt(worst1.avgScore)}</span>
              </div>
            ` : ''}
          </div>
        `;
        container.appendChild(wrap);

        window.WRAPPED.MapViews.mountChoroplethMap(
          wrap.querySelector('#choroplethOnlyCanvas'),
          {
            geojson,
            regionMap: regions.byCode,
            groupRegionMap: isPersonalMap ? catGroup.regions.byCode : null,
            points: [],
            isBelgium: meta.isBelgium,
            showPointsInitially: false
          }
        );
        return;
      }

      // Personal Best & Worst Guesses (Top 10, fully visible + All/NMPZ/NM/Move filter!)
      if (id === `${cat}-p-spots` && player) {
        const s = player.byCat[cat];
        let tab = 'worst';
        let gameMode = 'all'; // 'all' | 'NMPZ' | 'NM' | 'Move'

        const wrap = document.createElement('div');
        wrap.className = 'slide';
        wrap.innerHTML = `
          <div class="slide-head-row">
            <div>
              <div class="slide-eyebrow">Chapter ${meta.num} · ${meta.icon} Your ${meta.label} Highlights</div>
              <h2 class="slide-title">Your Top 10 Best &amp; <span class="grad">Worst</span></h2>
              <p class="slide-subtitle">Click any numbered pin (1–10) or card to jump straight to the Challenge &amp; Google Maps link.</p>
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <div class="tab-group" id="spotModeTabs">
                <button class="tab-btn active" data-tab="worst" type="button">💀 Worst (Top 10)</button>
                <button class="tab-btn" data-tab="best" type="button">🎯 Best (Top 10)</button>
              </div>
              <div class="tab-group" id="spotGameModeTabs">
                <button class="tab-btn active" data-gm="all" type="button">All</button>
                <button class="tab-btn" data-gm="NMPZ" type="button">NMPZ</button>
                <button class="tab-btn" data-gm="NM" type="button">NM</button>
                <button class="tab-btn" data-gm="Move" type="button">Move</button>
              </div>
            </div>
          </div>

          <div class="spots-split">
            <div class="map-shell" style="height:370px">
              <div class="map-canvas" id="pSpotsMapCanvas"></div>
            </div>
            <div class="spots-list-compact" id="pSpotsGrid"></div>
          </div>

          <div class="compare-inline-bar">
            <button class="btn-primary" id="btnCompareOthers" type="button" style="padding:13px 26px;font-size:0.95rem">
              See where you compare to the others →
            </button>
          </div>
        `;
        container.appendChild(wrap);

        const gridEl = wrap.querySelector('#pSpotsGrid');
        const mapCanvas = wrap.querySelector('#pSpotsMapCanvas');

        function drawCards() {
          window.WRAPPED.MapViews.cleanupMaps();
          const isWorst = tab === 'worst';
          const filteredByMode = (s.points || []).filter(it => gameMode === 'all' || it.mode === gameMode);
          const cleaned = isWorst
            ? filteredByMode.filter(it => {
                // Exclude timeout / no-guess rounds (0 pts at 0,0)
                if (it.score === 0 && it.guessLat === 0 && it.guessLng === 0) return false;
                // In Belgium category, exclude out-of-Belgium locations & deliberate far-outside-Benelux skip clicks
                if (cat === 'belgium') {
                  if (it.actualLat < 49.45 || it.actualLat > 51.55 || it.actualLng < 2.50 || it.actualLng > 6.45) return false;
                  if (it.guessLat < 48.5 || it.guessLat > 53.5 || it.guessLng < 1.5 || it.guessLng > 8.0) return false;
                }
                return true;
              })
            : filteredByMode;
          const pool = cleaned.length ? cleaned : filteredByMode;
          const items = pool
            .slice()
            .sort((x, y) => isWorst
              ? ((x.score - y.score) || (y.distanceMeters - x.distanceMeters))
              : ((y.score - x.score) || (x.distanceMeters - y.distanceMeters)))
            .slice(0, 10);

          if (!items.length) {
            gridEl.innerHTML = `<div class="glass-card" style="color:var(--text-muted)">No ${gameMode === 'all' ? '' : gameMode + ' '}rounds available.</div>`;
            return;
          }

          const mapCtrl = window.WRAPPED.MapViews.mountNumberedSpotsMap(mapCanvas, {
            items,
            isBelgium: meta.isBelgium,
            tone: isWorst ? 'worst' : 'best'
          });

          gridEl.innerHTML = items.map((it, idx) => {
            const loc = meta.isBelgium ? (it.provinceName || 'Belgium') : (it.countryName || 'Unknown');
            const isTimeout = it.score === 0 && it.guessLat === 0 && it.guessLng === 0;
            return `
              <div class="spot-card spot-compact-row" data-sidx="${idx}">
                <div class="spot-head">
                  <span class="spot-rank">#${idx + 1}</span>
                  <span class="spot-loc">${esc(loc)}</span>
                  <span class="spot-score ${scoreTone(it.score)}">${isTimeout ? '0 (timeout)' : fmt(it.score)}</span>
                </div>
                <div class="spot-meta">
                  <span>${esc(it.mapName)} · R${it.round}${it.mode ? ` · ${it.mode}` : ''}</span>
                  <span class="mono">${isTimeout ? 'No guess' : fmtDist(it.distanceMeters)}</span>
                </div>
                <div class="spot-links">
                  <a class="btn-xs" href="${esc(it.resultLink)}" target="_blank" rel="noopener">Challenge ↗</a>
                  <a class="btn-xs accent" href="${esc(it.mapsLink)}" target="_blank" rel="noopener">Google Maps ↗</a>
                </div>
              </div>
            `;
          }).join('');

          gridEl.querySelectorAll('.spot-compact-row').forEach(card => {
            card.addEventListener('click', (e) => {
              if (e.target.closest('a')) return;
              if (mapCtrl) mapCtrl.focusIndex(Number(card.getAttribute('data-sidx')));
            });
          });
        }

        wrap.querySelectorAll('#spotModeTabs .tab-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            wrap.querySelectorAll('#spotModeTabs .tab-btn').forEach(x => x.classList.remove('active'));
            btn.classList.add('active');
            tab = btn.getAttribute('data-tab');
            drawCards();
            if (tab === 'best' && window.WRAPPED.FX) {
              window.WRAPPED.FX.confetti('mini');
              window.WRAPPED.FX.play('chime');
            }
          });
        });

        wrap.querySelectorAll('#spotGameModeTabs .tab-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            wrap.querySelectorAll('#spotGameModeTabs .tab-btn').forEach(x => x.classList.remove('active'));
            btn.classList.add('active');
            gameMode = btn.getAttribute('data-gm');
            drawCards();
          });
        });

        wrap.querySelector('#btnCompareOthers').addEventListener('click', () => actions.next());
        drawCards();
        return;
      }

      // Group Hub Slide (Wins Leaderboard + Group Map for World/Belgium + Hardest & Easiest Challenge Sneak Peek)
      if (id === `${cat}-g-hub`) {
        let activeTab = 'leaderboard';
        const hasGroupMap = cat === 'world' || cat === 'belgium';

        const wrap = document.createElement('div');
        wrap.className = 'slide';
        wrap.innerHTML = `
          <div class="slide-head-row">
            <div>
              <div class="slide-eyebrow group-badge">Chapter ${meta.num} · ${meta.icon} ${meta.label} — Group</div>
              <h2 class="slide-title">${meta.label} <span class="grad">Group Comparison</span></h2>
            </div>
            <div class="tab-group" id="gHubTabs">
              <button class="tab-btn active" data-gtab="leaderboard" type="button">🏆 Wins Leaderboard</button>
              ${hasGroupMap ? `<button class="tab-btn" data-gtab="map" type="button">🗺️ Group Map</button>` : ''}
              <button class="tab-btn" data-gtab="extremes" type="button">🔥 Hardest &amp; Easiest</button>
            </div>
          </div>
          <div id="gHubBody"></div>
        `;
        container.appendChild(wrap);

        const bodyEl = wrap.querySelector('#gHubBody');

        function drawHub() {
          window.WRAPPED.MapViews.cleanupMaps();
          bodyEl.innerHTML = '';
          if (activeTab === 'leaderboard') {
            mountLeaderboardInto(bodyEl, {
              rows: catGroup.leaderboard,
              selectedPlayerId: isGroupOnly ? null : selectedPlayerId,
              defaultSortKey: 'wins',
              columns: [
                { key: 'wins', label: '🏆 Wins', render: r => `<strong style="color:var(--accent)">${fmt(r.wins)}</strong>` },
                { key: 'winRate', label: 'Win %', render: r => `<strong style="color:var(--text-primary)">${r.winRate}%</strong>` },
                { key: 'games', label: 'Games', render: r => fmt(r.games) },
                { key: 'avgRound', label: 'Avg/Round', render: r => fmt(r.avgRound) },
                { key: 'fiveKs', label: "5k's", render: r => r.fiveKs ? `🎯 ${r.fiveKs}` : '0' }
              ]
            });
          } else if (activeTab === 'map' && hasGroupMap) {
            bodyEl.innerHTML = `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:10px">
                <div style="font-size:0.84rem;color:var(--text-muted)">
                  Group average score across all ${meta.isBelgium ? '10 Belgian provinces' : 'countries played in World'}.
                </div>
                <div class="map-legend">
                  <span>&lt;1k</span>
                  <div class="legend-bar" style="background:linear-gradient(90deg,#b83546 0%,#96505e 25%,#9c8f52 50%,#66996b 75%,#2fa890 100%)"></div>
                  <span>4k+</span>
                </div>
              </div>
              <div class="map-shell">
                <div class="map-canvas" id="groupHubMapCanvas"></div>
              </div>
            `;
            window.WRAPPED.MapViews.mountChoroplethMap(
              bodyEl.querySelector('#groupHubMapCanvas'),
              {
                geojson,
                regionMap: catGroup.regions.byCode,
                points: [],
                isBelgium: meta.isBelgium,
                showPointsInitially: false
              }
            );
          } else {
            mountGroupExtremesCards(bodyEl, {
              cat, meta, catGroup, year: state.year, toast: actions.toast
            });
          }
        }

        wrap.querySelectorAll('#gHubTabs .tab-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            wrap.querySelectorAll('#gHubTabs .tab-btn').forEach(x => x.classList.remove('active'));
            btn.classList.add('active');
            activeTab = btn.getAttribute('data-gtab');
            drawHub();
          });
        });

        drawHub();
        return;
      }
    }

    // ----------------------------------------------------------------------
    // CHAPTER 4 — THE GRAND FINALE
    // ----------------------------------------------------------------------

    // MAP 3: All 2026 Locations Map (Played by You + Missed Challenges)
    if (id === 'finale-all-locations') {
      const locs = state.allLocations || [];
      const pid = player ? player.playerId : null;
      let playedCount = locs.length;
      let missedCount = 0;
      if (pid) {
        playedCount = locs.filter(l => l.playedScores && Object.prototype.hasOwnProperty.call(l.playedScores, pid)).length;
        missedCount = locs.length - playedCount;
      }
      const coveragePct = locs.length ? Math.round((playedCount / locs.length) * 100) : 0;

      const actTop = (state.activityRankings || []).slice(0, 5);
      const myActRank = player ? player.activityRank : null;
      const totalPlayersCount = (state.activityRankings || []).length;

      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="slide-head-row">
          <div>
            <div class="slide-eyebrow">Chapter 4 · All ${state.year} Challenges Combined</div>
            <h2 class="slide-title">Every Location <span class="grad">Played in ${state.year}</span></h2>
            <p class="slide-subtitle">
              ${player
                ? `You saw <strong>${fmt(playedCount)} of ${fmt(locs.length)}</strong> locations (${coveragePct}%) — ranked <strong style="color:var(--accent)">#${myActRank} of ${totalPlayersCount}</strong> most active players!`
                : `All <strong>${fmt(locs.length)}</strong> locations played across World, Belgium &amp; Random Countries in ${state.year}.`}
            </p>
          </div>
          ${actTop[0] ? `
            <div class="region-pill" style="border-color:rgba(253,218,36,0.45);background:rgba(253,218,36,0.12)">
              <span>🌟 Community Member of the Year:</span>
              <span><strong>${esc(actTop[0].nick)}</strong></span>
              <span class="r-score" style="color:var(--accent)">${fmt(actTop[0].all.rounds)} locs</span>
            </div>
          ` : ''}
        </div>

        <div class="map-toolbar">
          ${player ? `
            <div class="tab-group" id="locFilterTabs">
              <button class="tab-btn active" data-lfilter="all" type="button">🌍 All (${fmt(locs.length)})</button>
              <button class="tab-btn" data-lfilter="played" type="button">🟡 Played (${fmt(playedCount)})</button>
              <button class="tab-btn" data-lfilter="missed" type="button">⚪ Missed (${fmt(missedCount)})</button>
            </div>
          ` : `<div style="font-size:0.8rem;color:var(--text-muted)">Filter all ${fmt(locs.length)} locations by mode:</div>`}
          <div class="tab-group" id="locModeFilterTabs">
            <button class="tab-btn active" data-lm="all" type="button">All Modes</button>
            <button class="tab-btn" data-lm="NMPZ" type="button">NMPZ</button>
            <button class="tab-btn" data-lm="NM" type="button">NM</button>
            <button class="tab-btn" data-lm="Move" type="button">Move</button>
          </div>
        </div>

        <div class="map-shell">
          <div class="map-canvas" id="allLocationsCanvas"></div>
        </div>

        ${actTop.length ? `
          <div class="region-pills-row" style="margin-top:10px">
            <span style="font-size:0.76rem;color:var(--text-muted);font-weight:700;align-self:center;margin-right:4px">🔥 Most Active:</span>
            ${actTop.map((ap, i) => `
              <div class="region-pill" style="${player && ap.playerId === player.playerId ? 'border-color:var(--accent);background:rgba(253,218,36,0.14)' : ''}">
                <span>#${i + 1}</span>
                <span><strong>${esc(ap.nick)}</strong></span>
                <span class="r-score" style="color:var(--accent)">${fmt(ap.all.rounds)}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      `;
      container.appendChild(wrap);

      const mapCtrl = window.WRAPPED.MapViews.mountAllLocationsMap(
        wrap.querySelector('#allLocationsCanvas'),
        { locations: locs, playerId: pid }
      );

      const filterTabs = wrap.querySelector('#locFilterTabs');
      if (filterTabs) {
        filterTabs.querySelectorAll('.tab-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            filterTabs.querySelectorAll('.tab-btn').forEach(x => x.classList.remove('active'));
            btn.classList.add('active');
            if (mapCtrl) mapCtrl.setFilter(btn.getAttribute('data-lfilter'));
          });
        });
      }
      const modeTabs = wrap.querySelector('#locModeFilterTabs');
      if (modeTabs) {
        modeTabs.querySelectorAll('.tab-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            modeTabs.querySelectorAll('.tab-btn').forEach(x => x.classList.remove('active'));
            btn.classList.add('active');
            if (mapCtrl) mapCtrl.setModeFilter(btn.getAttribute('data-lm'));
          });
        });
      }
      return;
    }

    // Continent Dominance
    if (id === 'finale-continents') {
      const list = player ? player.continents : state.groupContinents;
      const gMap = Object.create(null);
      (state.groupContinents || []).forEach(c => { gMap[c.name] = c; });
      const bestCont = list[0];
      const worstCont = list.length > 1 ? list[list.length - 1] : null;
      const contIcons = {
        'Europe': '🇪🇺', 'Asia': '🌏', 'North America': '🌎',
        'South America': '🦜', 'Africa': '🌍', 'Oceania': '🦘'
      };

      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="slide-eyebrow ${isGroupOnly ? 'group-badge' : ''}">Chapter 4 · Continents</div>
        <h2 class="slide-title">Continent <span class="grad">Dominance</span></h2>
        <p class="slide-subtitle">
          ${bestCont
            ? `${player ? 'Your' : 'The'} strongest continent is <strong>${esc(bestCont.name)} (${fmt(bestCont.avgScore)} avg)</strong>${worstCont ? `, while <strong>${esc(worstCont.name)} (${fmt(worstCont.avgScore)})</strong> stays the trickiest.` : '.'}`
            : 'Performance breakdown across every continent.'}
        </p>

        <div class="three-col">
          ${list.map((c, idx) => {
            const pct = Math.min(100, Math.round((c.avgScore / 5000) * 100));
            const gc = gMap[c.name];
            const delta = player && gc ? (c.avgScore - gc.avgScore) : null;
            return `
              <div class="mode-card ${idx === 0 ? 'best-mode' : ''}">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span style="font-size:1.5rem">${contIcons[c.name] || '🌐'}</span>
                    <div>
                      <div style="font-family:var(--font-display);font-size:1.15rem;font-weight:700">${esc(c.name)}</div>
                      <div style="font-size:0.75rem;color:var(--text-muted)">${fmt(c.rounds)} rounds${c.fiveKs ? ` · 🎯 ${c.fiveKs}× 5k` : ''}</div>
                    </div>
                  </div>
                  ${idx === 0 ? '<span class="me-tag">#1</span>' : ''}
                </div>
                <div style="display:flex;align-items:baseline;justify-content:space-between">
                  <div class="kpi-value" style="font-size:1.9rem;color:${idx === 0 ? 'var(--accent)' : 'var(--text)'}">${fmt(c.avgScore)}</div>
                  ${delta !== null ? `<span class="mono" style="font-size:0.8rem;font-weight:700;color:${delta >= 0 ? '#34d399' : '#fb7185'}">${delta >= 0 ? '+' : ''}${fmt(delta)} vs group</span>` : ''}
                </div>
                <div class="mode-bar-track"><div class="mode-bar-fill" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      container.appendChild(wrap);
      return;
    }

    // Mode Split (NMPZ vs No Move vs Move)
    if (id === 'finale-modes') {
      const modeLabels = {
        NMPZ: { name: 'NMPZ', sub: 'No Move, Pan or Zoom' },
        NM: { name: 'No Move', sub: 'Pan & zoom allowed' },
        Move: { name: 'Move', sub: 'Free movement' }
      };
      const source = player ? player.modes : state.groupModes;
      const bestMode = ['NMPZ', 'NM', 'Move']
        .filter(m => source[m] && source[m].rounds > 0)
        .sort((a, b) => source[b].avgScore - source[a].avgScore)[0];

      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="slide-eyebrow ${isGroupOnly ? 'group-badge' : ''}">Chapter 4 · Mode Split</div>
        <h2 class="slide-title">NMPZ vs. <span class="grad">No Move</span> vs. Move</h2>
        <p class="slide-subtitle">How ${player ? 'you perform' : 'the group performs'} across every movement ruleset.</p>

        <div class="three-col">
          ${['NMPZ', 'NM', 'Move'].map(m => {
            const d = source[m];
            const gm = state.groupModes[m];
            const pct = Math.min(100, Math.round((d.avgScore / 5000) * 100));
            const isBest = m === bestMode;
            return `
              <div class="mode-card ${isBest ? 'best-mode' : ''}">
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <div>
                    <div style="font-family:var(--font-display);font-size:1.4rem;font-weight:700">${modeLabels[m].name}</div>
                    <div style="font-size:0.78rem;color:var(--text-muted)">${modeLabels[m].sub}</div>
                  </div>
                  ${isBest ? '<span class="me-tag">BEST</span>' : ''}
                </div>
                <div>
                  <div class="kpi-value" style="color:${isBest ? 'var(--accent)' : 'var(--text)'}">${d.rounds ? fmt(d.avgScore) : '—'}</div>
                  <div style="font-size:0.78rem;color:var(--text-muted);margin-top:4px">
                    ${player && gm.rounds ? `Group avg: ${fmt(gm.avgScore)} pts` : `${fmt(d.games)} games · ${fmt(d.rounds)} rounds`}
                  </div>
                </div>
                <div class="mode-bar-track"><div class="mode-bar-fill" style="width:${pct}%"></div></div>
                <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding-top:6px;border-top:1px solid var(--border)">
                  <div>
                    <div style="font-size:0.7rem;color:var(--text-dim);text-transform:uppercase">Games</div>
                    <div class="mono" style="font-weight:700;margin-top:2px">${fmt(d.games)}</div>
                  </div>
                  <div>
                    <div style="font-size:0.7rem;color:var(--text-dim);text-transform:uppercase">${player ? 'Wins' : 'Avg km'}</div>
                    <div class="mono" style="font-weight:700;margin-top:2px">${player ? fmt(d.wins) : fmt(d.avgKm)}</div>
                  </div>
                  <div>
                    <div style="font-size:0.7rem;color:var(--text-dim);text-transform:uppercase">5k's</div>
                    <div class="mono" style="font-weight:700;color:var(--score-5k);margin-top:2px">${fmt(d.fiveKs)}</div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      container.appendChild(wrap);
      return;
    }

    // Speed Demons
    if (id === 'finale-speed') {
      const topFast = state.speedRankings.slice(0, 5);
      const gTime = state.meta.groupAvgTime;
      const myTime = player ? player.all.avgTime : null;
      const delta = (myTime !== null && gTime !== null) ? +(myTime - gTime).toFixed(1) : null;

      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="slide-eyebrow ${isGroupOnly ? 'group-badge' : ''}">Chapter 4 · Speed Demons</div>
        <h2 class="slide-title">Who clicks the <span class="grad">fastest</span>?</h2>
        <p class="slide-subtitle">Average guess time per round (invalid &amp; 0s values filtered out).</p>

        <div class="two-col">
          <div class="glass-card" style="display:flex;flex-direction:column;justify-content:center;gap:14px">
            <div class="kpi-label">${player ? `Your average time (${esc(player.nick)})` : 'Group average time'}</div>
            <div class="cta-big-stat" style="margin:0">${(player ? myTime : gTime) != null ? `${player ? myTime : gTime}s` : '—'}</div>
            <p style="color:var(--text-muted);font-size:0.95rem;margin:0;line-height:1.55">
              ${player && delta !== null
                ? (delta <= 0
                    ? `⚡ You guess <strong>${Math.abs(delta)}s faster</strong> per round than the group average (${gTime}s).`
                    : `🧭 You take <strong>${delta}s longer</strong> per round than the group average (${gTime}s).`)
                : `Measured across ${fmt(state.meta.totalGuesses)} guesses.`}
            </p>
          </div>

          <div class="glass-card">
            <div class="kpi-label" style="margin-bottom:14px">⚡ Top 5 Speed Demons</div>
            <div class="mini-list">
              ${topFast.map((p, i) => `
                <div class="mini-row ${player && p.playerId === player.playerId ? 'is-me' : ''}">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="rank-badge ${i === 0 ? 'r1' : i === 1 ? 'r2' : i === 2 ? 'r3' : ''}">${i + 1}</span>
                    <strong>${esc(p.nick)}</strong>
                  </div>
                  <div class="mono" style="font-weight:700;font-size:1.05rem;color:var(--accent)">${p.all.avgTime}s</div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
      container.appendChild(wrap);
      return;
    }

    // Round Fatigue (R1–R5) — Points & Time!
    if (id === 'finale-fatigue') {
      let metric = 'points';
      const gPts = state.groupRoundAvgs || [0, 0, 0, 0, 0];
      const pPts = player ? player.roundAvgs : null;
      const gTime = state.groupRoundAvgTimes || [0, 0, 0, 0, 0];
      const pTime = player ? player.roundAvgTimes : null;

      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="slide-head-row">
          <div>
            <div class="slide-eyebrow ${isGroupOnly ? 'group-badge' : ''}">Chapter 4 · Round Fatigue</div>
            <h2 class="slide-title">Round 1 to <span class="grad">Round 5</span></h2>
            <p class="slide-subtitle">
              ${player
                ? `Your sharpest round is <strong>R${player.bestRound} (${fmt(player.roundAvgs[player.bestRound - 1])} pts)</strong>; your toughest is <strong>R${player.worstRound} (${fmt(player.roundAvgs[player.worstRound - 1])} pts)</strong>.`
                : `Group average score &amp; guess time by round number across ${state.year}.`}
            </p>
          </div>
          <div class="tab-group" id="fatigueMetricTabs">
            <button class="tab-btn active" data-fm="points" type="button">📊 Points</button>
            <button class="tab-btn" data-fm="time" type="button">⏱️ Time (s)</button>
          </div>
        </div>
        <div class="chart-box" id="fatigueChartHost"></div>
        <div class="fatigue-table-wrap" id="fatigueTableHost"></div>
      `;
      container.appendChild(wrap);

      const chartHost = wrap.querySelector('#fatigueChartHost');
      const tableHost = wrap.querySelector('#fatigueTableHost');

      function drawFatigue() {
        const isTime = metric === 'time';
        const gAvgs = isTime ? gTime : gPts;
        const pAvgs = isTime ? pTime : pPts;
        const allVals = gAvgs.concat(pAvgs || []).filter(v => v > 0);
        const minV = isTime
          ? (allVals.length ? Math.max(0, Math.floor(Math.min(...allVals) - 4)) : 0)
          : (allVals.length ? Math.max(0, Math.floor((Math.min(...allVals) - 350) / 100) * 100) : 2000);
        const maxV = isTime
          ? (allVals.length ? Math.ceil(Math.max(...allVals) + 4) : 60)
          : (allVals.length ? Math.min(5000, Math.ceil((Math.max(...allVals) + 250) / 100) * 100) : 4500);
        const span = Math.max(isTime ? 8 : 400, maxV - minV);

        const W = 760, H = 250, padL = 68, padR = 44, padT = 32, padB = 42;
        const innerPadX = 34;
        const innerW = W - padL - padR - innerPadX * 2;
        const innerH = H - padT - padB;
        const xPos = (i) => padL + innerPadX + (innerW / 4) * i;
        const yPos = (v) => padT + innerH - ((v - minV) / span) * innerH;
        const fmtVal = (v) => isTime ? `${v}s` : fmt(v);

        const buildPath = (arr) => arr.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(v).toFixed(1)}`).join(' ');
        const gPath = buildPath(gAvgs);
        const pPath = pAvgs ? buildPath(pAvgs) : '';
        const pArea = pAvgs ? `${pPath} L ${xPos(4)} ${padT + innerH} L ${xPos(0)} ${padT + innerH} Z` : '';
        const gridTicks = [0, 0.25, 0.5, 0.75, 1].map(t => isTime ? +(minV + span * t).toFixed(0) : Math.round(minV + span * t));

        chartHost.innerHTML = `
          <div style="display:flex;align-items:center;gap:18px;margin-bottom:8px;font-size:0.8rem;color:var(--text-muted)">
            ${player ? `<span><strong style="color:#fdda24">●</strong> ${esc(player.nick)}</span>` : ''}
            <span><strong style="color:#ef3340">┄</strong> Group average</span>
          </div>
          <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Round fatigue chart R1 to R5">
            <defs>
              <linearGradient id="fatigueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#fdda24" stop-opacity="0.28"/>
                <stop offset="100%" stop-color="#fdda24" stop-opacity="0"/>
              </linearGradient>
            </defs>
            ${gridTicks.map(val => {
              const yy = yPos(val);
              return `
                <line x1="${padL}" y1="${yy}" x2="${W - padR}" y2="${yy}" stroke="rgba(255,255,255,0.08)" stroke-dasharray="4 4"/>
                <text x="${padL - 12}" y="${yy + 4}" fill="#7c87a3" font-size="12" font-family="JetBrains Mono" text-anchor="end">${fmtVal(val)}</text>
              `;
            }).join('')}
            ${pArea ? `<path d="${pArea}" fill="url(#fatigueFill)"/>` : ''}
            <path class="fatigue-draw-line" d="${gPath}" fill="none" stroke="#ef3340" stroke-width="2.6" stroke-dasharray="7 6"/>
            ${pPath ? `<path class="fatigue-draw-line" d="${pPath}" fill="none" stroke="#fdda24" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
            ${[0, 1, 2, 3, 4].map(i => {
              const xx = xPos(i);
              const gy = yPos(gAvgs[i]);
              const py = pAvgs ? yPos(pAvgs[i]) : null;
              const placeBelow = py !== null && (py > gy - 12 && py < gy + 26);
              const labelY = py !== null ? (placeBelow ? py + 24 : py - 15) : gy - 14;
              const labelVal = py !== null ? fmtVal(pAvgs[i]) : fmtVal(gAvgs[i]);
              return `
                <circle cx="${xx}" cy="${gy}" r="4.5" fill="#ef3340" stroke="#08070a" stroke-width="2"/>
                ${py !== null ? `<circle cx="${xx}" cy="${py}" r="6.5" fill="#fdda24" stroke="#08070a" stroke-width="2.5"/>` : ''}
                <rect x="${xx - 28}" y="${labelY - 12}" width="56" height="18" rx="6" fill="rgba(8,7,10,0.9)" stroke="rgba(255,255,255,0.14)" stroke-width="1"/>
                <text x="${xx}" y="${labelY + 1}" fill="${py !== null ? '#faf8f5' : '#ef3340'}" font-size="12" font-weight="700" font-family="JetBrains Mono" text-anchor="middle">${labelVal}</text>
                <text x="${xx}" y="${H - 12}" fill="#a89f9b" font-size="13" font-weight="700" font-family="Space Grotesk" text-anchor="middle">Round ${i + 1}</text>
              `;
            }).join('')}
          </svg>
        `;

        tableHost.innerHTML = `
          <table class="fatigue-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>R1</th><th>R2</th><th>R3</th><th>R4</th><th>R5</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>📊 ${player ? 'Your Points' : 'Group Points'}</td>
                ${[0, 1, 2, 3, 4].map(i => `<td class="mono" style="color:var(--accent);font-weight:700">${fmt(pPts ? pPts[i] : gPts[i])}</td>`).join('')}
              </tr>
              <tr>
                <td>⏱️ ${player ? 'Your Time' : 'Group Time'}</td>
                ${[0, 1, 2, 3, 4].map(i => `<td class="mono">${(pTime ? pTime[i] : gTime[i]) || '—'}s</td>`).join('')}
              </tr>
            </tbody>
          </table>
        `;
      }

      wrap.querySelectorAll('#fatigueMetricTabs .tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          wrap.querySelectorAll('#fatigueMetricTabs .tab-btn').forEach(x => x.classList.remove('active'));
          btn.classList.add('active');
          metric = btn.getAttribute('data-fm');
          drawFatigue();
        });
      });

      drawFatigue();
      return;
    }

    // Animated Podium Kings (Most 1st, Most 2nd, Most 3rd — Total & %)
    if (id === 'finale-podium') {
      let mode = 'total'; // 'total' | 'pct'
      let podiumRevealed = false;
      const allPlayers = state.players || [];
      const qualPlayers = allPlayers.filter(p => p.all.games >= 5);
      const pctPool = qualPlayers.length >= 3 ? qualPlayers : allPlayers;

      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="slide-head-row">
          <div>
            <div class="slide-eyebrow ${isGroupOnly ? 'group-badge' : ''}">Chapter 4 · Top 3</div>
            <h2 class="slide-title">The <span class="grad">Podium Kings</span></h2>
            <p class="slide-subtitle">Who owns 1st, 2nd &amp; 3rd place across ${state.year}?</p>
          </div>
          <div class="tab-group" id="podiumModeTabs">
            <button class="tab-btn active" data-pm="total" type="button">🔢 Total</button>
            <button class="tab-btn" data-pm="pct" type="button">📊 % of Games</button>
          </div>
        </div>
        <div id="podiumStageHost"></div>
      `;
      container.appendChild(wrap);

      const stageHost = wrap.querySelector('#podiumStageHost');

      function drawPodium() {
        const isPct = mode === 'pct';
        const pool = isPct ? pctPool : allPlayers;
        const pickTop = (valKey, tieKey) => pool.slice().sort((a, b) => (b[valKey] - a[valKey]) || (b[tieKey] - a[tieKey]))[0] || null;

        const gold = pickTop(isPct ? 'firstRate' : 'firsts', 'firsts');
        const silver = pickTop(isPct ? 'secondRate' : 'seconds', 'seconds');
        const bronze = pickTop(isPct ? 'thirdRate' : 'thirds', 'thirds');

        const fmtMain = (p, countKey, rateKey) => !p ? '—' : (isPct ? `${p[rateKey]}%` : `${fmt(p[countKey])}×`);
        const fmtSub = (p, countKey, rateKey) => !p ? '' : (isPct ? `${fmt(p[countKey])}× in ${p.all.games} games` : `${p[rateKey]}% of ${p.all.games} games`);

        stageHost.innerHTML = `
          <div class="suspense-wrap" id="podiumSuspenseWrap">
            <div class="suspense-veil" id="podiumVeil">
              <div class="suspense-icon">🥁</div>
              <div class="suspense-title">Drumroll please...</div>
              <div class="suspense-sub">Ready to see who owned 1st, 2nd &amp; 3rd place in ${state.year}?</div>
              <button class="btn-primary suspense-btn" id="btnRevealPodium" type="button">✨ Reveal the Podium</button>
            </div>
            <div class="podium-stage suspense-hidden" id="podiumStageInner">
              <div class="podium-col p-silver">
                <div class="podium-badge">🥈 Most 2nd Places</div>
                <div class="podium-name">${silver ? esc(silver.nick) : '—'}</div>
                <div class="podium-stat">${fmtMain(silver, 'seconds', 'secondRate')}</div>
                <div class="podium-sub">${fmtSub(silver, 'seconds', 'secondRate')}</div>
                <div class="podium-pillar">2</div>
              </div>

              <div class="podium-col p-gold">
                <div class="podium-badge">🥇 Most 1st Places</div>
                <div class="podium-name">${gold ? esc(gold.nick) : '—'}</div>
                <div class="podium-stat">${fmtMain(gold, 'firsts', 'firstRate')}</div>
                <div class="podium-sub">${fmtSub(gold, 'firsts', 'firstRate')}</div>
                <div class="podium-pillar">1</div>
              </div>

              <div class="podium-col p-bronze">
                <div class="podium-badge">🥉 Most 3rd Places</div>
                <div class="podium-name">${bronze ? esc(bronze.nick) : '—'}</div>
                <div class="podium-stat">${fmtMain(bronze, 'thirds', 'thirdRate')}</div>
                <div class="podium-sub">${fmtSub(bronze, 'thirds', 'thirdRate')}</div>
                <div class="podium-pillar">3</div>
              </div>
            </div>
          </div>

          ${player ? `
            <div class="podium-me-strip">
              <span><strong>${esc(player.nick)}</strong>'s podium record:</span>
              <span class="mono">🥇 <strong>${player.firsts}×</strong> (${player.firstRate}%) · 🥈 <strong>${player.seconds}×</strong> (${player.secondRate}%) · 🥉 <strong>${player.thirds}×</strong> (${player.thirdRate}%)</span>
            </div>
          ` : ''}
        `;

        const revealBtn = stageHost.querySelector('#btnRevealPodium');
        const veilEl = stageHost.querySelector('#podiumVeil');
        const innerEl = stageHost.querySelector('#podiumStageInner');
        if (podiumRevealed) {
          veilEl.remove();
          innerEl.classList.remove('suspense-hidden');
        } else {
          revealBtn.addEventListener('click', () => {
            podiumRevealed = true;
            veilEl.classList.add('veil-out');
            setTimeout(() => veilEl.remove(), 320);
            innerEl.classList.remove('suspense-hidden');
            if (window.WRAPPED.FX) {
              window.WRAPPED.FX.play('reveal');
              window.WRAPPED.FX.confetti();
            }
          });
        }
      }

      wrap.querySelectorAll('#podiumModeTabs .tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          wrap.querySelectorAll('#podiumModeTabs .tab-btn').forEach(x => x.classList.remove('active'));
          btn.classList.add('active');
          mode = btn.getAttribute('data-pm');
          drawPodium();
        });
      });

      drawPodium();
      return;
    }

    // Closest Rivalry & Nemesis (Personal) / Group Hall of Fame Awards (Group)
    if (id === 'finale-rivalry') {
      const wrap = document.createElement('div');
      wrap.className = 'slide';
      if (player && (player.closestRival || player.topRival)) {
        const tr = player.closestRival || player.topRival;
        const nem = player.nemesis && player.nemesis.opponentId !== tr.opponentId ? player.nemesis : null;
        const wPct = Math.round((tr.wins / tr.shared) * 100);
        const tPct = Math.round((tr.ties / tr.shared) * 100);
        const lPct = Math.max(0, 100 - wPct - tPct);
        wrap.innerHTML = `
          <div class="slide-eyebrow">Chapter 4 · Head-to-Head</div>
          <h2 class="slide-title">Your Closest <span class="grad">Rival</span></h2>
          <p class="slide-subtitle">Your tightest, most evenly matched head-to-head battle across ${state.year} (min. 10 shared games).</p>

          <div class="glass-card">
            <div class="h2h-hero">
              <div>
                <div style="font-size:0.78rem;color:var(--accent);font-weight:700;text-transform:uppercase">YOU</div>
                <div style="font-family:var(--font-display);font-size:1.75rem;font-weight:700;margin-top:4px">${esc(player.nick)}</div>
                <div class="mono" style="font-size:0.84rem;color:var(--text-muted);margin-top:4px">${fmt(tr.myAvg)} avg/game</div>
              </div>
              <div>
                <div class="h2h-score-big">
                  <span style="color:var(--accent)">${tr.wins}</span>
                  <span style="color:var(--text-dim);margin:0 8px">–</span>
                  <span style="color:#ef3340">${tr.losses}</span>
                </div>
                <div class="mono" style="font-size:0.8rem;color:var(--text-muted)">${tr.shared} shared games${tr.ties ? ` · ${tr.ties} ties` : ''}</div>
              </div>
              <div>
                <div style="font-size:0.78rem;color:#ef3340;font-weight:700;text-transform:uppercase">CLOSEST RIVAL</div>
                <div style="font-family:var(--font-display);font-size:1.75rem;font-weight:700;margin-top:4px">${esc(tr.nick)}</div>
                <div class="mono" style="font-size:0.84rem;color:var(--text-muted);margin-top:4px">${fmt(tr.oppAvg)} avg/game</div>
              </div>
            </div>
            <div class="h2h-bar">
              <div class="h2h-win" style="width:${wPct}%"></div>
              <div class="h2h-tie" style="width:${tPct}%"></div>
              <div class="h2h-loss" style="width:${lPct}%"></div>
            </div>
            <div style="text-align:center;font-size:0.88rem;color:var(--text-muted);margin-top:10px">
              Average margin per game: <strong class="mono" style="color:${tr.avgDiff >= 0 ? 'var(--accent)' : '#fb7185'}">${tr.avgDiff >= 0 ? '+' : ''}${fmt(tr.avgDiff)} pts</strong>
            </div>
          </div>

          ${nem ? `
            <div class="nemesis-strip">
              <div style="display:flex;align-items:center;gap:12px">
                <span style="font-size:1.6rem">😈</span>
                <div>
                  <div style="font-size:0.72rem;text-transform:uppercase;letter-spacing:0.08em;color:#fb7185;font-weight:700">Your Nemesis</div>
                  <div style="font-family:var(--font-display);font-size:1.15rem;font-weight:700">${esc(nem.nick)}</div>
                </div>
              </div>
              <div class="mono" style="text-align:right">
                <div style="font-weight:700;font-size:1.05rem"><span style="color:var(--accent)">${nem.wins}</span> – <span style="color:#ef3340">${nem.losses}</span></div>
                <div style="font-size:0.76rem;color:var(--text-muted)">${nem.shared} games · beat you ${Math.round((nem.losses / nem.shared) * 100)}% of the time</div>
              </div>
            </div>
          ` : ''}
        `;
      } else {
        const awards = (state.hallOfFame || []).slice(0, 6);
        wrap.innerHTML = `
          <div class="slide-eyebrow group-badge">Chapter 4 · Group Awards ${state.year}</div>
          <h2 class="slide-title">Group <span class="grad">Hall of Fame</span></h2>
          <p class="slide-subtitle">The standout players who defined our ${state.year} Daily season.</p>
          <div class="award-grid">
            ${awards.map(a => `
              <div class="award-card">
                <div class="aw-icon">${a.icon || '🏆'}</div>
                <div class="aw-title">${esc(a.title)}</div>
                <div class="aw-name">${esc(a.nick)}</div>
                <div class="aw-val">${esc(a.value || '')}</div>
              </div>
            `).join('')}
          </div>
        `;
      }
      container.appendChild(wrap);
      return;
    }

    // GRAND TOTAL WINS LEADERBOARD (Total, World, Belgium, Random Countries)
    if (id === 'finale-leaderboard') {
      const ch = state.winChampions || {};
      const fmtCatWin = (w, pct, g) => g > 0
        ? `${fmt(w)} <span style="color:var(--text-dim);font-size:0.75rem">(${pct}%)</span>`
        : '—';
      const cols = [
        { key: 'wins', label: '🏆 Total Wins', render: r => `<strong style="color:var(--accent);font-size:0.96rem">${fmt(r.wins)}</strong>` },
        { key: 'winRate', label: 'Win %', render: r => `<strong style="color:var(--text-primary)">${r.winRate}%</strong>` },
        { key: 'worldWins', label: '🌍 World', render: r => fmtCatWin(r.worldWins, r.worldWinRate, r.worldGames) },
        { key: 'belgiumWins', label: '🇧🇪 Belgium', render: r => fmtCatWin(r.belgiumWins, r.belgiumWinRate, r.belgiumGames) },
        { key: 'countryWins', label: '🗺️ Countries', render: r => fmtCatWin(r.countryWins, r.countryWinRate, r.countryGames) },
        { key: 'games', label: 'Games', render: r => fmt(r.games) },
        { key: 'avgRound', label: 'Avg/Round', render: r => fmt(r.avgRound) }
      ];

      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="slide-eyebrow group-badge">Chapter 4 · Challenge Champions ${state.year}</div>
        <h2 class="slide-title">Total <span class="grad">Wins Leaderboard</span></h2>

        <div class="suspense-wrap" id="champSuspenseWrap">
          <div class="suspense-veil compact" id="champVeil">
            <div class="suspense-title">🏆 Ready for the ${state.year} Challenge Champions?</div>
            <button class="btn-primary suspense-btn" id="btnRevealChamps" type="button">✨ Reveal the Champions</button>
          </div>
          <div class="champ-grid suspense-hidden" id="champGridInner">
            <div class="champ-card">
              <div class="ch-cat">👑 Most Total Wins</div>
              <div class="ch-name">${ch.total ? esc(ch.total.nick) : '—'}</div>
              <div class="ch-wins">${ch.total ? `${fmt(ch.total.wins)} wins · ${ch.total.winRate}%` : '0 wins'}</div>
            </div>
            <div class="champ-card">
              <div class="ch-cat">🌍 Most World Wins</div>
              <div class="ch-name">${ch.world ? esc(ch.world.nick) : '—'}</div>
              <div class="ch-wins">${ch.world ? `${fmt(ch.world.worldWins)} wins · ${ch.world.worldWinRate}%` : '0 wins'}</div>
            </div>
            <div class="champ-card">
              <div class="ch-cat">🇧🇪 Most Belgium Wins</div>
              <div class="ch-name">${ch.belgium ? esc(ch.belgium.nick) : '—'}</div>
              <div class="ch-wins">${ch.belgium ? `${fmt(ch.belgium.belgiumWins)} wins · ${ch.belgium.belgiumWinRate}%` : '0 wins'}</div>
            </div>
            <div class="champ-card">
              <div class="ch-cat">🗺️ Most Country Wins</div>
              <div class="ch-name">${ch.country ? esc(ch.country.nick) : '—'}</div>
              <div class="ch-wins">${ch.country ? `${fmt(ch.country.countryWins)} wins · ${ch.country.countryWinRate}%` : '0 wins'}</div>
            </div>
          </div>
        </div>

        <div id="overallLbHost"></div>
      `;
      container.appendChild(wrap);
      const champVeil = wrap.querySelector('#champVeil');
      const champInner = wrap.querySelector('#champGridInner');
      wrap.querySelector('#btnRevealChamps').addEventListener('click', () => {
        champVeil.classList.add('veil-out');
        setTimeout(() => champVeil.remove(), 300);
        champInner.classList.remove('suspense-hidden');
        if (window.WRAPPED.FX) {
          window.WRAPPED.FX.play('reveal');
          window.WRAPPED.FX.confetti();
        }
      });
      mountLeaderboardInto(wrap.querySelector('#overallLbHost'), {
        rows: state.overallLeaderboard,
        selectedPlayerId: isGroupOnly ? null : selectedPlayerId,
        defaultSortKey: 'wins',
        columns: cols
      });
      return;
    }

    // Final Slide: Your 2026 Profile & Downloadable PNG Share Card (Wins-focused, ZERO heartbreak/missed km!)
    if (id === 'finale-share') {
      let ratio = 'story';
      const rankIdx = player ? state.overallLeaderboard.findIndex(r => r.playerId === player.playerId) : -1;
      const rankLabel = rankIdx >= 0 ? `#${rankIdx + 1} IN WINS` : `${state.meta.totalPlayers} PLAYERS`;
      const arch = player && player.profile ? player.profile.archetype : null;

      const cardData = player ? {
        title: player.nick,
        subtitle: `${arch ? `${arch.icon} ${arch.title} · ` : ''}${player.all.games} games in ${state.year}`,
        rankLabel,
        stats: [
          { label: 'Total Wins', value: `🏆 ${fmt(player.all.wins)} (${player.all.winRate}%)`, accent: '#fdda24' },
          { label: 'Avg / Round', value: fmt(player.all.avgRound), accent: '#faf8f5' },
          { label: 'World Wins', value: `🌍 ${fmt(player.byCat.world.wins)} (${player.byCat.world.winRate}%)`, accent: '#34d399' },
          { label: 'Belgium Wins', value: `🇧🇪 ${fmt(player.byCat.belgium.wins)} (${player.byCat.belgium.winRate}%)`, accent: '#fbbf24' },
          { label: 'Country Wins', value: `🗺️ ${fmt(player.byCat.country.wins)} (${player.byCat.country.winRate}%)`, accent: '#f97316' },
          { label: '5k Snipes', value: `🎯 ${fmt(player.all.fiveKs)}`, accent: '#ef3340' }
        ],
        badges: player.badges.slice(0, 3),
        highlight: {
          label: `${state.year} Record`,
          value: `${player.all.wins} wins · ${player.all.podiums} podiums · ${player.all.winRate}% win rate`
        },
        year: state.year
      } : {
        title: `Belgium Group ${state.year}`,
        subtitle: `${fmt(state.meta.totalChallenges)} challenges · ${fmt(state.meta.totalGuesses)} guesses`,
        rankLabel,
        stats: [
          { label: 'Challenges', value: fmt(state.meta.totalChallenges), accent: '#fdda24' },
          { label: 'Group Avg', value: fmt(state.meta.groupAvgRound), accent: '#faf8f5' },
          { label: 'Total 5k\'s', value: `🎯 ${fmt(state.meta.total5ks)}`, accent: '#34d399' },
          { label: 'Avg Speed', value: state.meta.groupAvgTime ? `${state.meta.groupAvgTime}s` : '—', accent: '#ef3340' }
        ],
        badges: state.hallOfFame.slice(0, 3).map(h => ({ icon: h.icon, title: `${h.title}: ${h.nick}` })),
        highlight: {
          label: `${state.year} Overall Win Champion`,
          value: state.winChampions && state.winChampions.total
            ? `👑 ${state.winChampions.total.nick} (${state.winChampions.total.wins} wins · ${state.winChampions.total.winRate}%)`
            : `${state.meta.totalPlayers} players competed`
        },
        year: state.year
      };

      const wrap = document.createElement('div');
      wrap.className = 'slide';
      wrap.innerHTML = `
        <div class="share-layout">
          <div class="share-preview-card ratio-story" id="sharePreviewCard">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span class="slide-eyebrow" style="margin:0">🇧🇪 WRAPPED DAILY ${state.year}</span>
              <span class="mono" style="font-size:0.74rem;color:#fdda24;font-weight:700">${esc(cardData.rankLabel)}</span>
            </div>

            <div>
              <div style="font-family:var(--font-display);font-size:1.95rem;font-weight:700;line-height:1.05">${esc(cardData.title)}</div>
              <div style="font-size:0.82rem;color:var(--text-muted);margin-top:4px">${esc(cardData.subtitle)}</div>
            </div>

            <div class="share-stat-grid">
              ${cardData.stats.map(st => `
                <div class="share-mini-stat">
                  <div class="sm-label">${esc(st.label)}</div>
                  <div class="sm-val" style="color:${st.accent}">${esc(st.value)}</div>
                </div>
              `).join('')}
            </div>

            <div style="padding:11px 13px;border-radius:13px;background:rgba(253,218,36,0.1);border:1px solid rgba(253,218,36,0.3)">
              <div style="font-size:0.7rem;color:var(--text-muted);text-transform:uppercase">${esc(cardData.highlight.label)}</div>
              <div style="font-family:var(--font-display);font-weight:700;color:var(--accent);font-size:0.92rem;margin-top:2px">${esc(cardData.highlight.value)}</div>
            </div>

            <div style="display:flex;gap:6px;flex-wrap:wrap">
              ${cardData.badges.map(b => `
                <span style="padding:5px 10px;border-radius:99px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.14);font-size:0.73rem;font-weight:600">${b.icon} ${esc(b.title)}</span>
              `).join('')}
            </div>
          </div>

          <div style="display:flex;flex-direction:column;justify-content:center;gap:16px">
            <div class="slide-eyebrow">Your ${state.year} Wrapped Card</div>
            <h2 class="slide-title" style="font-size:clamp(1.9rem,3.6vw,2.7rem)">Share Your <span class="grad">${state.year} Card</span></h2>
            <p class="slide-subtitle" style="margin:0">Download as a crisp high-DPI PNG to drop straight into Discord or WhatsApp.</p>

            <div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:6px">
              <button class="btn-primary" id="btnDownloadPng" type="button">⬇ Download PNG</button>
              <button class="btn-secondary" id="btnAnotherPlayer" type="button">🔄 View another player</button>
            </div>
          </div>
        </div>
      `;
      container.appendChild(wrap);

      wrap.querySelector('#btnDownloadPng').addEventListener('click', () => {
        window.WRAPPED.ShareCard.downloadShareCardPng({ ...cardData, ratio: 'story' });
        actions.toast('Share card downloaded as PNG!');
      });

      wrap.querySelector('#btnAnotherPlayer').addEventListener('click', () => {
        actions.jumpToSlide('picker');
      });
    }
  }

  window.WRAPPED.Slides = {
    buildDeck,
    renderSlide,
    CAT_META
  };
})();
