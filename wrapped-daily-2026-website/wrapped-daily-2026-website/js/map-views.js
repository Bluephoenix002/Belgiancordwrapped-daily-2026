/* ==========================================================================
   Wrapped Daily 2026 — Interactive Dark-Mode Map Views (Leaflet, EN)
   - Choropleth (World Countries / 10 Belgian Provinces + Brussels)
   - Separate toggleable neutral dot-markers layer for played locations
   - Detail maps for Worst Guesses (guess -> actual line), Best Snipes & Extremes
   ========================================================================== */
(function () {
  window.WRAPPED = window.WRAPPED || {};

  let activeMaps = [];

  function cleanupMaps() {
    for (let i = 0; i < activeMaps.length; i++) {
      try { activeMaps[i].remove(); } catch (_) {}
    }
    activeMaps = [];
  }

  // GeoGuessr official-style muted dark-map palette (teal -> olive-gold -> muted rose -> crimson)
  function scoreToColor(score) {
    if (score === null || score === undefined) return '#1a152e';
    if (score >= 4000) return '#2fa890'; // GeoGuessr Teal-Green (strong)
    if (score >= 3000) return '#66996b'; // Sage-Green (good)
    if (score >= 2100) return '#9c8f52'; // GeoGuessr Olive-Gold (solid)
    if (score >= 1000) return '#96505e'; // GeoGuessr Muted Rose-Mauve (tough)
    return '#b83546';                    // Crimson (only below 1,000)
  }

  function scoreToBorder(score) {
    if (score === null || score === undefined) return 'rgba(139, 124, 196, 0.22)';
    if (score >= 4000) return '#4adeba';
    if (score >= 3000) return '#86efac';
    if (score >= 2100) return '#d4c36a';
    if (score >= 1000) return '#d47488';
    return '#f87171';
  }

  function formatDist(meters) {
    if (meters < 1000) return Math.round(meters) + ' m';
    if (meters < 10000) return (meters / 1000).toFixed(1) + ' km';
    return Math.round(meters / 1000).toLocaleString('en-US') + ' km';
  }

  function createDarkMap(containerEl, opts) {
    const isBelgium = opts && opts.isBelgium;
    const map = L.map(containerEl, {
      center: isBelgium ? [50.52, 4.48] : [22, 12],
      zoom: isBelgium ? 8 : 2,
      minZoom: isBelgium ? 7 : 1.5,
      maxZoom: 17,
      zoomControl: true,
      keyboard: false,
      worldCopyJump: true,
      preferCanvas: true
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
      className: opts && opts.isChoropleth ? 'dark-osm-tiles choropleth-tiles' : 'dark-osm-tiles'
    }).addTo(map);

    activeMaps.push(map);
    setTimeout(() => { try { map.invalidateSize(); } catch (_) {} }, 120);
    return map;
  }

  /**
   * Renders a Choropleth Map (World or Belgium Provinces) + Separate Toggleable Neutral Point Layer
   */
  function mountChoroplethMap(containerEl, config) {
    if (!containerEl || typeof L === 'undefined') return null;
    const { geojson, regionMap, groupRegionMap, points, isBelgium, showPointsInitially } = config;
    const map = createDarkMap(containerEl, { isBelgium, isChoropleth: true });

    const geoLayer = L.geoJSON(geojson, {
      style: (feature) => {
        const code = String(feature.properties && feature.properties.code || '').toLowerCase();
        const stat = regionMap[code];
        if (!stat) {
          return {
            fillColor: '#161229',
            fillOpacity: isBelgium ? 0.52 : 0.42,
            color: 'rgba(139, 124, 196, 0.22)',
            weight: isBelgium ? 1.2 : 0.75
          };
        }
        return {
          fillColor: scoreToColor(stat.avgScore),
          fillOpacity: 0.74,
          color: scoreToBorder(stat.avgScore),
          weight: isBelgium ? 1.8 : 1.05
        };
      },
      onEachFeature: (feature, layer) => {
        const props = feature.properties || {};
        const code = String(props.code || '').toLowerCase();
        const name = props.displayName || props.nameEn || props.name || code.toUpperCase();
        const stat = regionMap[code];

        let html = `<div style="font-weight:700;font-size:0.9rem;margin-bottom:3px">${name}</div>`;
        if (stat) {
          const gStat = groupRegionMap && groupRegionMap[code] ? groupRegionMap[code] : null;
          let vsGroupLine = '';
          if (gStat && gStat.avgScore > 0) {
            const diff = stat.avgScore - gStat.avgScore;
            const pct = Math.round((diff / gStat.avgScore) * 100);
            const sign = diff >= 0 ? '+' : '';
            const col = diff >= 0 ? '#34d399' : '#fb923c';
            vsGroupLine = `vs Group: <strong style="color:${col}">${sign}${pct}% (${sign}${diff.toLocaleString('en-US')})</strong> · Group avg: ${gStat.avgScore.toLocaleString('en-US')}<br/>`;
          }
          html += `
            <div style="font-family:JetBrains Mono,monospace;font-size:0.78rem;line-height:1.55">
              Avg score: <strong style="color:${scoreToColor(stat.avgScore)}">${stat.avgScore.toLocaleString('en-US')}</strong><br/>
              ${vsGroupLine}Rounds: <strong>${stat.rounds}</strong> · Avg km: <strong>${stat.avgKm.toLocaleString('en-US')} km</strong><br/>
              Best: ${stat.best.toLocaleString('en-US')} · Worst: ${stat.worst.toLocaleString('en-US')}${stat.fiveKs ? ` · 🎯 ${stat.fiveKs}× 5k` : ''}
            </div>
          `;
        } else {
          html += `<div style="color:#a89f9b;font-size:0.76rem">No rounds played</div>`;
        }
        layer.bindTooltip(html, { sticky: true, direction: 'top', offset: [0, -8] });

        layer.on({
          mouseover: (e) => {
            e.target.setStyle({ weight: 2.4, color: '#ffffff', fillOpacity: stat ? 0.9 : 0.5 });
            if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) e.target.bringToFront();
          },
          mouseout: (e) => geoLayer.resetStyle(e.target)
        });
      }
    }).addTo(map);

    if (isBelgium) {
      try { map.fitBounds(geoLayer.getBounds(), { padding: [22, 22] }); } catch (_) {}
    }

    const dotsLayer = L.layerGroup();
    const validPoints = Array.isArray(points) ? points : [];
    for (let i = 0; i < validPoints.length; i++) {
      const pt = validPoints[i];
      const lat = pt.actualLat !== undefined ? pt.actualLat : pt.lat;
      const lng = pt.actualLng !== undefined ? pt.actualLng : pt.lng;
      if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) continue;

      const marker = L.circleMarker([lat, lng], {
        radius: isBelgium ? 4.5 : 3.5,
        color: '#08070a',
        weight: 1,
        fillColor: '#faf8f5',
        fillOpacity: 0.84
      });

      const locLabel = isBelgium ? (pt.provinceName || 'Belgium') : (pt.countryName || 'Unknown');
      const scoreVal = pt.avgScore !== undefined ? pt.avgScore : pt.score;
      const scoreCaption = pt.avgScore !== undefined ? 'Group avg' : 'Score';
      marker.bindPopup(`
        <div style="min-width:190px;font-size:0.8rem;line-height:1.5">
          <div style="font-weight:700;font-size:0.88rem;margin-bottom:2px">${locLabel}</div>
          <div style="color:#a89f9b;margin-bottom:6px">${pt.mapName || ''} · R${pt.round || ''}</div>
          <div style="font-family:JetBrains Mono,monospace;margin-bottom:8px">
            ${scoreCaption}: <strong style="color:${scoreToColor(scoreVal)}">${Number(scoreVal || 0).toLocaleString('en-US')}</strong>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <a class="btn-xs accent" href="${pt.mapsLink}" target="_blank" rel="noopener">Street View ↗</a>
            <a class="btn-xs" href="${pt.resultLink}" target="_blank" rel="noopener">Challenge ↗</a>
          </div>
        </div>
      `);
      marker.addTo(dotsLayer);
    }

    if (showPointsInitially) dotsLayer.addTo(map);

    return {
      map,
      setShowPoints: (visible) => {
        if (visible) {
          if (!map.hasLayer(dotsLayer)) dotsLayer.addTo(map);
        } else {
          if (map.hasLayer(dotsLayer)) map.removeLayer(dotsLayer);
        }
      }
    };
  }

  function mountSpotDetailMap(containerEl, config) {
    if (!containerEl || typeof L === 'undefined') return null;
    const { items, mode, isBelgium } = config;
    const map = createDarkMap(containerEl, { isBelgium });
    const dynamicLayer = L.layerGroup().addTo(map);

    function focusIndex(idx) {
      dynamicLayer.clearLayers();
      if (!items || !items.length) return;

      items.forEach((it, i) => {
        const aLat = it.actualLat !== undefined ? it.actualLat : it.lat;
        const aLng = it.actualLng !== undefined ? it.actualLng : it.lng;
        if (i === idx) return;
        L.circleMarker([aLat, aLng], {
          radius: 5.5,
          color: '#08070a',
          weight: 1.5,
          fillColor: mode === 'worst' ? '#ef3340' : (mode === 'best' ? '#10b981' : '#fdda24'),
          fillOpacity: 0.45
        }).addTo(dynamicLayer);
      });

      const active = items[idx] || items[0];
      const aLat = active.actualLat !== undefined ? active.actualLat : active.lat;
      const aLng = active.actualLng !== undefined ? active.actualLng : active.lng;
      const locName = isBelgium ? (active.provinceName || 'Belgium') : (active.countryName || 'Unknown');

      const actualPin = L.circleMarker([aLat, aLng], {
        radius: 9,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#10b981',
        fillOpacity: 1
      }).addTo(dynamicLayer);

      actualPin.bindTooltip(`<strong>Actual location:</strong> ${locName}`, { direction: 'top', offset: [0, -10] });

      const hasGuess = (mode === 'worst' || mode === 'best') &&
        typeof active.guessLat === 'number' && typeof active.guessLng === 'number' &&
        !Number.isNaN(active.guessLat) && !Number.isNaN(active.guessLng);

      if (hasGuess) {
        const guessPin = L.circleMarker([active.guessLat, active.guessLng], {
          radius: 8,
          color: '#ffffff',
          weight: 2,
          fillColor: mode === 'worst' ? '#ef3340' : '#fdda24',
          fillOpacity: 1
        }).addTo(dynamicLayer);

        guessPin.bindTooltip(
          `<strong>Your guess:</strong> ${formatDist(active.distanceMeters)} away (${active.score.toLocaleString('en-US')} pts)`,
          { direction: 'top', offset: [0, -10] }
        );

        const line = L.polyline([[active.guessLat, active.guessLng], [aLat, aLng]], {
          color: mode === 'worst' ? '#ef3340' : '#34d399',
          weight: 2.8,
          dashArray: mode === 'worst' ? '7 7' : null,
          opacity: 0.9
        }).addTo(dynamicLayer);

        try {
          const bounds = line.getBounds();
          if (bounds.isValid()) {
            map.fitBounds(bounds, {
              padding: [56, 56],
              maxZoom: mode === 'best' ? 14 : (isBelgium ? 11 : 6)
            });
          }
        } catch (_) {
          map.setView([aLat, aLng], isBelgium ? 10 : 4);
        }
      } else {
        map.setView([aLat, aLng], isBelgium ? 10 : 5, { animate: true });
      }
    }

    if (items && items.length) focusIndex(0);
    return { map, focusIndex };
  }

  /**
   * Map 3: All 2026 Challenge Locations (Played by You in Gold vs Missed in Muted Grey/Red)
   */
  function mountAllLocationsMap(containerEl, config) {
    if (!containerEl || typeof L === 'undefined') return null;
    const { locations, playerId } = config;
    const map = createDarkMap(containerEl, { isBelgium: false, isChoropleth: false });

    const markersLayer = L.layerGroup().addTo(map);
    const allEntries = [];

    const list = Array.isArray(locations) ? locations : [];
    for (let i = 0; i < list.length; i++) {
      const loc = list[i];
      if (typeof loc.lat !== 'number' || typeof loc.lng !== 'number' || Number.isNaN(loc.lat) || Number.isNaN(loc.lng)) continue;

      const playedByMe = Boolean(playerId && loc.playedScores && Object.prototype.hasOwnProperty.call(loc.playedScores, playerId));
      const myScore = playedByMe ? loc.playedScores[playerId] : null;
      const isGroupView = !playerId;
      const isPlayed = isGroupView || playedByMe;
      const modeVal = loc.mode || 'Move';

      const marker = L.circleMarker([loc.lat, loc.lng], {
        radius: isPlayed ? 4.4 : 3.6,
        color: '#08070a',
        weight: 1,
        fillColor: isPlayed ? '#fdda24' : '#736b68',
        fillOpacity: isPlayed ? 0.92 : 0.62
      });

      const placeLabel = loc.category === 'belgium'
        ? (loc.provinceName ? `${loc.provinceName}, Belgium` : 'Belgium')
        : (loc.countryName || 'Unknown');

      const statusHtml = isGroupView
        ? `Group avg: <strong style="color:${scoreToColor(loc.avgScore)}">${Number(loc.avgScore || 0).toLocaleString('en-US')}</strong> (${loc.players} players)`
        : (playedByMe
            ? `Played by you: <strong style="color:${scoreToColor(myScore)}">${Number(myScore || 0).toLocaleString('en-US')} pts</strong>`
            : `<span style="color:#ef3340;font-weight:700">Missed challenge</span> (Group avg: ${Number(loc.avgScore || 0).toLocaleString('en-US')})`);

      marker.bindPopup(`
        <div style="min-width:205px;font-size:0.8rem;line-height:1.5">
          <div style="font-weight:700;font-size:0.88rem;margin-bottom:2px">${placeLabel}</div>
          <div style="color:#a89f9b;margin-bottom:6px">${loc.mapName || ''} · R${loc.round || ''} · ${modeVal}</div>
          <div style="font-family:JetBrains Mono,monospace;margin-bottom:8px">${statusHtml}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <a class="btn-xs accent" href="${loc.mapsLink}" target="_blank" rel="noopener">Street View ↗</a>
            <a class="btn-xs" href="${loc.resultLink}" target="_blank" rel="noopener">Challenge ↗</a>
          </div>
        </div>
      `);

      marker.addTo(markersLayer);
      allEntries.push({ marker, isPlayed, mode: modeVal });
    }

    let statusFilter = 'all';
    let modeFilter = 'all';

    function applyFilters() {
      markersLayer.clearLayers();
      for (let i = 0; i < allEntries.length; i++) {
        const e = allEntries[i];
        const okStatus = statusFilter === 'all' || (statusFilter === 'played' ? e.isPlayed : !e.isPlayed);
        const okMode = modeFilter === 'all' || e.mode === modeFilter;
        if (okStatus && okMode) e.marker.addTo(markersLayer);
      }
    }

    return {
      map,
      setFilter: (status) => {
        statusFilter = status || 'all';
        applyFilters();
      },
      setModeFilter: (gm) => {
        modeFilter = gm || 'all';
        applyFilters();
      }
    };
  }

  /**
   * Renders a Numbered-Pin Map (#1..#10) for Top 10 Best/Worst or Hardest/Easiest
   */
  function mountNumberedSpotsMap(containerEl, config) {
    if (!containerEl || typeof L === 'undefined') return null;
    const { items = [], isBelgium = false, tone = 'worst' } = config || {};
    const map = createDarkMap(containerEl, { isBelgium, isChoropleth: false });

    const markers = [];
    const bounds = [];
    const placed = [];
    const minSep = isBelgium ? 0.065 : 2.2;
    const nudgeStep = isBelgium ? 0.075 : 2.6;

    items.forEach((it, idx) => {
      const rawLat = Number(it.actualLat != null ? it.actualLat : it.lat);
      const rawLng = Number(it.actualLng != null ? it.actualLng : it.lng);
      if (!Number.isFinite(rawLat) || !Number.isFinite(rawLng)) return;

      // Gently nudge overlapping pins in a small spiral so all 10 (#1..#10) stay visible & clickable
      let lat = rawLat;
      let lng = rawLng;
      for (let attempt = 1; attempt <= 12; attempt++) {
        const overlaps = placed.some(p => Math.hypot(p.lat - lat, p.lng - lng) < minSep);
        if (!overlaps) break;
        const angle = (attempt * 2.39996); // golden angle spiral
        const radius = nudgeStep * (0.65 + 0.35 * attempt);
        lat = Math.max(-82, Math.min(82, rawLat + Math.sin(angle) * radius * 0.65));
        lng = rawLng + Math.cos(angle) * radius;
      }
      placed.push({ lat, lng });
      bounds.push([lat, lng]);

      const num = idx + 1;
      const icon = L.divIcon({
        className: 'num-pin-wrap',
        html: `<div class="num-pin ${tone === 'best' ? 'pin-best' : 'pin-worst'}">${num}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const locName = isBelgium
        ? (it.provinceName ? `${it.provinceName}, Belgium` : 'Belgium')
        : (it.countryName || 'Unknown');

      const isTimeout = it.score === 0 && it.guessLat === 0 && it.guessLng === 0;
      const scoreLine = it.avgScore != null
        ? `Group avg: <strong>${Number(it.avgScore).toLocaleString('en-US')}</strong> (${it.players}p · ${Number(it.avgKm).toLocaleString('en-US')} km)`
        : (isTimeout
            ? `<strong style="color:#ef3340">0 pts (timeout / no guess)</strong>`
            : `Score: <strong style="color:${scoreToColor(it.score)}">${Number(it.score).toLocaleString('en-US')}</strong> · ${formatDist(it.distanceMeters || 0)}`);

      const marker = L.marker([lat, lng], { icon, zIndexOffset: 200 - idx }).addTo(map);
      marker.bindPopup(`
        <div style="min-width:215px;font-size:0.8rem;line-height:1.5">
          <div style="font-weight:700;font-size:0.9rem;margin-bottom:2px">#${num} · ${locName}</div>
          <div style="color:#a89f9b;margin-bottom:5px">${it.mapName || ''} · R${it.round || ''}${it.mode ? ` · ${it.mode}` : ''}</div>
          <div style="font-family:JetBrains Mono,monospace;margin-bottom:9px">${scoreLine}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <a class="btn-xs" href="${it.resultLink}" target="_blank" rel="noopener">GeoGuessr Challenge ↗</a>
            <a class="btn-xs accent" href="${it.mapsLink}" target="_blank" rel="noopener">Google Maps ↗</a>
          </div>
        </div>
      `);
      markers[idx] = { marker, lat, lng };
    });

    if (bounds.length > 1) {
      try { map.fitBounds(bounds, { padding: [46, 46], maxZoom: isBelgium ? 9 : 4 }); } catch (_) {}
    } else if (bounds.length === 1) {
      map.setView(bounds[0], isBelgium ? 9 : 4);
    }

    return {
      map,
      focusIndex: (idx) => {
        const entry = markers[idx];
        if (!entry) return;
        map.flyTo([entry.lat, entry.lng], Math.max(map.getZoom(), isBelgium ? 9 : 5), { duration: 0.5 });
        entry.marker.openPopup();
      }
    };
  }

  window.WRAPPED.MapViews = {
    cleanupMaps,
    scoreToColor,
    formatDist,
    mountNumberedSpotsMap,
    mountChoroplethMap,
    mountAllLocationsMap,
    mountSpotDetailMap
  };
})();
