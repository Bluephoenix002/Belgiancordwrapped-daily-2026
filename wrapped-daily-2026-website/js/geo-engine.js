/* ==========================================================================
   Wrapped Daily 2026 — GeoJSON Point-in-Polygon & Region Lookup Engine (EN)
   One-time indexed spatial lookups (bbox + ray-casting with hole support)
   ========================================================================== */
(function () {
  window.WRAPPED = window.WRAPPED || {};

  const EXTRA_COUNTRY_NAMES = {
    ad: 'Andorra', ae: 'United Arab Emirates', ag: 'Antigua & Barbuda',
    ax: 'Åland Islands', bb: 'Barbados', bh: 'Bahrain', bm: 'Bermuda', cw: 'Curaçao',
    fo: 'Faroe Islands', gg: 'Guernsey', gi: 'Gibraltar', gu: 'Guam', hk: 'Hong Kong',
    im: 'Isle of Man', je: 'Jersey', km: 'Comoros', li: 'Liechtenstein', mc: 'Monaco',
    mo: 'Macau', mt: 'Malta', mu: 'Mauritius', mv: 'Maldives', pr: 'Puerto Rico',
    re: 'Réunion', sg: 'Singapore', sm: 'San Marino', st: 'São Tomé & Príncipe',
    sz: 'Eswatini', vi: 'US Virgin Islands', xk: 'Kosovo',
    be: 'Belgium', nl: 'Netherlands', fr: 'France', de: 'Germany',
    gb: 'United Kingdom', uk: 'United Kingdom', us: 'United States',
    jp: 'Japan', br: 'Brazil', se: 'Sweden', no: 'Norway', fi: 'Finland',
    dk: 'Denmark', is: 'Iceland', es: 'Spain', pt: 'Portugal', it: 'Italy',
    at: 'Austria', ch: 'Switzerland', pl: 'Poland', cz: 'Czechia',
    hu: 'Hungary', ro: 'Romania', bg: 'Bulgaria', gr: 'Greece',
    ie: 'Ireland', tr: 'Turkey', ru: 'Russia', ua: 'Ukraine', kr: 'South Korea',
    tw: 'Taiwan', th: 'Thailand', my: 'Malaysia', id: 'Indonesia', ph: 'Philippines',
    in: 'India', lk: 'Sri Lanka', au: 'Australia', nz: 'New Zealand',
    ca: 'Canada', mx: 'Mexico', co: 'Colombia', ec: 'Ecuador', pe: 'Peru',
    ar: 'Argentina', cl: 'Chile', uy: 'Uruguay', za: 'South Africa',
    ke: 'Kenya', gh: 'Ghana', sn: 'Senegal', ma: 'Morocco', tn: 'Tunisia',
    jo: 'Jordan', lv: 'Latvia', lt: 'Lithuania', ee: 'Estonia', hr: 'Croatia',
    sk: 'Slovakia', si: 'Slovenia', rs: 'Serbia', ba: 'Bosnia & Herzegovina',
    me: 'Montenegro', mk: 'North Macedonia', al: 'Albania', lu: 'Luxembourg',
    bd: 'Bangladesh', vn: 'Vietnam', kh: 'Cambodia', la: 'Laos', mn: 'Mongolia',
    kz: 'Kazakhstan', kg: 'Kyrgyzstan', bo: 'Bolivia', gt: 'Guatemala',
    do: 'Dominican Republic', pa: 'Panama', cr: 'Costa Rica', ng: 'Nigeria',
    bw: 'Botswana', ls: 'Lesotho', ug: 'Uganda', rw: 'Rwanda', il: 'Israel'
  };

  const BELGIUM_EN = {
    'be-bru': { name: 'Brussels',        region: 'Brussels' },
    'be-van': { name: 'Antwerp',         region: 'Flanders' },
    'be-vbr': { name: 'Flemish Brabant', region: 'Flanders' },
    'be-wbr': { name: 'Walloon Brabant', region: 'Wallonia' },
    'be-vwv': { name: 'West Flanders',   region: 'Flanders' },
    'be-vov': { name: 'East Flanders',   region: 'Flanders' },
    'be-wht': { name: 'Hainaut',         region: 'Wallonia' },
    'be-wlg': { name: 'Liège',           region: 'Wallonia' },
    'be-vli': { name: 'Limburg',         region: 'Flanders' },
    'be-wlx': { name: 'Luxembourg',      region: 'Wallonia' },
    'be-wna': { name: 'Namur',           region: 'Wallonia' }
  };

  function computeBBox(geometry) {
    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
    const visitRing = (ring) => {
      for (let i = 0; i < ring.length; i++) {
        const pt = ring[i];
        const lng = pt[0], lat = pt[1];
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    };
    if (geometry.type === 'Polygon') visitRing(geometry.coordinates[0]);
    else if (geometry.type === 'MultiPolygon') {
      for (let p = 0; p < geometry.coordinates.length; p++) visitRing(geometry.coordinates[p][0]);
    }
    return [minLng, minLat, maxLng, maxLat];
  }

  function pointInRing(lng, lat, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      const intersect = ((yi > lat) !== (yj > lat)) &&
        (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-12) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function pointInPolygonRings(lng, lat, rings) {
    if (!rings || !rings.length) return false;
    if (!pointInRing(lng, lat, rings[0])) return false;
    for (let h = 1; h < rings.length; h++) {
      if (pointInRing(lng, lat, rings[h])) return false;
    }
    return true;
  }

  function pointInGeometry(lng, lat, geometry) {
    if (!geometry) return false;
    if (geometry.type === 'Polygon') return pointInPolygonRings(lng, lat, geometry.coordinates);
    if (geometry.type === 'MultiPolygon') {
      for (let i = 0; i < geometry.coordinates.length; i++) {
        if (pointInPolygonRings(lng, lat, geometry.coordinates[i])) return true;
      }
    }
    return false;
  }

  function minDistSqToGeometry(lng, lat, geometry) {
    let best = Infinity;
    const scanRing = (ring) => {
      for (let i = 0; i < ring.length; i++) {
        const dx = ring[i][0] - lng;
        const dy = ring[i][1] - lat;
        const d2 = dx * dx + dy * dy;
        if (d2 < best) best = d2;
      }
    };
    if (geometry.type === 'Polygon') scanRing(geometry.coordinates[0]);
    else if (geometry.type === 'MultiPolygon') {
      for (let i = 0; i < geometry.coordinates.length; i++) scanRing(geometry.coordinates[i][0]);
    }
    return best;
  }

  function buildGeoIndex(geojson) {
    const items = [];
    const byCode = Object.create(null);
    if (!geojson || !Array.isArray(geojson.features)) {
      return { geojson: { type: 'FeatureCollection', features: [] }, items, byCode };
    }
    for (let i = 0; i < geojson.features.length; i++) {
      const feature = geojson.features[i];
      const props = feature.properties || {};
      const code = String(props.code || '').toLowerCase();
      // Normalize feature display name to English
      let name = props.nameEn || props.name || code.toUpperCase();
      if (BELGIUM_EN[code]) {
        name = BELGIUM_EN[code].name;
        props.regionEn = BELGIUM_EN[code].region;
      }
      props.displayName = name;
      const bbox = computeBBox(feature.geometry);
      const entry = { code, name, props, bbox, geometry: feature.geometry, feature };
      items.push(entry);
      if (code) byCode[code] = entry;
    }
    return { geojson, items, byCode };
  }

  function findRegion(lng, lat, geoIndex, fallbackDeg) {
    if (typeof lng !== 'number' || typeof lat !== 'number' || Number.isNaN(lng) || Number.isNaN(lat)) {
      return null;
    }
    const items = geoIndex.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const b = it.bbox;
      if (lng < b[0] || lng > b[2] || lat < b[1] || lat > b[3]) continue;
      if (pointInGeometry(lng, lat, it.geometry)) return it;
    }
    if (fallbackDeg > 0) {
      const maxD2 = fallbackDeg * fallbackDeg;
      let bestItem = null;
      let bestD2 = maxD2;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const b = it.bbox;
        if (lng < b[0] - fallbackDeg || lng > b[2] + fallbackDeg ||
            lat < b[1] - fallbackDeg || lat > b[3] + fallbackDeg) continue;
        const d2 = minDistSqToGeometry(lng, lat, it.geometry);
        if (d2 < bestD2) {
          bestD2 = d2;
          bestItem = it;
        }
      }
      if (bestItem) return bestItem;
    }
    return null;
  }

  function normalizeCountryCode(rawCode) {
    if (!rawCode) return '';
    let c = String(rawCode).trim().toLowerCase();
    if (c === 'uk') c = 'gb';
    return c;
  }

  function getCountryName(code, worldIndex) {
    const c = normalizeCountryCode(code);
    if (!c) return 'Unknown';
    if (worldIndex && worldIndex.byCode[c]) return worldIndex.byCode[c].name;
    if (EXTRA_COUNTRY_NAMES[c]) return EXTRA_COUNTRY_NAMES[c];
    return c.toUpperCase();
  }

  window.WRAPPED.GeoEngine = {
    buildGeoIndex,
    findRegion,
    normalizeCountryCode,
    getCountryName,
    EXTRA_COUNTRY_NAMES,
    BELGIUM_EN
  };
})();
