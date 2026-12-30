/* ==========================================================================
   Wrapped Daily 2026 — One-Time Preload Enrichment & Analytics Engine
   Processes raw JSON once, caches all GeoJSON lookups & player/group stats
   so switching players or slides is instantaneous (<2ms).
   ========================================================================== */
(function () {
  window.WRAPPED = window.WRAPPED || {};

  const EARTH_CIRCUMFERENCE_KM = 40075;
  const MOON_DISTANCE_KM = 384400;
  const MIN_GAMES_BADGE = 5;
  const CATEGORIES = ['world', 'belgium', 'country'];
  const MODES = ['NMPZ', 'NM', 'Move'];

  function normalizeCategory(rawCat) {
    const c = String(rawCat || '').trim().toLowerCase();
    if (c === 'world' || c === 'wereld') return 'world';
    if (c === 'belgium' || c === 'belgie' || c === 'belgië' || c === 'be') return 'belgium';
    if (c === 'country' || c === 'land' || c === 'countries') return 'country';
    return 'world';
  }

  function deriveMode(ch) {
    const fm = Boolean(ch.forbidMoving);
    const fr = Boolean(ch.forbidRotating);
    const fz = Boolean(ch.forbidZooming);
    if (fm && fr && fz) return 'NMPZ';
    if (fm) return 'NM';
    return 'Move';
  }

  function isValidTime(t, timeLimit) {
    if (typeof t !== 'number' || !Number.isFinite(t)) return false;
    if (t <= 0) return false;
    const cap = (typeof timeLimit === 'number' && timeLimit > 0) ? Math.max(timeLimit + 15, 600) : 600;
    return t <= cap;
  }

  function makeEmptyCatBucket() {
    return {
      games: 0,
      rounds: 0,
      totalPoints: 0,
      bestGameScore: 0,
      bestGameAvg: 0,
      totalDistMeters: 0,
      fiveKs: 0,
      above4500: 0,
      heartbreaks: 0,
      zeros: 0,
      wins: 0,
      podiums: 0,
      timeSum: 0,
      timeCount: 0,
      regions: Object.create(null), // code -> { code, name, scoreSum, rounds, fiveKs, distSum, best, worst }
      guesses: [] // personal guesses with round meta
    };
  }

  function addRegionSample(mapObj, code, name, score, distMeters) {
    if (!code) return;
    let r = mapObj[code];
    if (!r) {
      r = {
        code,
        name: name || code.toUpperCase(),
        scoreSum: 0,
        rounds: 0,
        fiveKs: 0,
        distSum: 0,
        best: -1,
        worst: 99999
      };
      mapObj[code] = r;
    }
    r.scoreSum += score;
    r.rounds += 1;
    if (score >= 5000) r.fiveKs += 1;
    r.distSum += distMeters;
    if (score > r.best) r.best = score;
    if (score < r.worst) r.worst = score;
  }

  function finalizeRegionMap(mapObj) {
    const out = Object.create(null);
    const list = [];
    for (const code in mapObj) {
      const r = mapObj[code];
      const item = {
        code: r.code,
        name: r.name,
        rounds: r.rounds,
        avgScore: Math.round(r.scoreSum / r.rounds),
        avgKm: Math.round((r.distSum / r.rounds) / 1000),
        fiveKs: r.fiveKs,
        best: r.best,
        worst: r.worst
      };
      out[code] = item;
      list.push(item);
    }
    list.sort((a, b) => b.avgScore - a.avgScore);
    return { byCode: out, list };
  }

  function createPlayerAccum(playerId, nick) {
    const byCat = Object.create(null);
    CATEGORIES.forEach(c => { byCat[c] = makeEmptyCatBucket(); });
    const byMode = Object.create(null);
    MODES.forEach(m => {
      byMode[m] = { mode: m, games: 0, wins: 0, rounds: 0, scoreSum: 0, fiveKs: 0, distSum: 0 };
    });
    return {
      playerId,
      nick,
      all: makeEmptyCatBucket(),
      byCat,
      byMode,
      roundTotals: [0, 0, 0, 0, 0],
      roundCounts: [0, 0, 0, 0, 0],
      roundTimeTotals: [0, 0, 0, 0, 0],
      roundTimeCounts: [0, 0, 0, 0, 0],
      seconds: 0,
      thirds: 0,
      scoresForStd: [],
      clutchWins: 0,
      smallestWinMargin: Infinity,
      closestWinChallenge: null,
      heartbreakRounds: [],
      fastestGuess: null,
      h2h: Object.create(null) // opponentId -> { opponentId, nick, shared, wins, losses, ties, mySum, oppSum }
    };
  }

  function finalizeBucketStats(b) {
    const avgRound = b.rounds > 0 ? Math.round(b.totalPoints / b.rounds) : 0;
    const avgGame = b.games > 0 ? Math.round(b.totalPoints / b.games) : 0;
    const avgKm = b.rounds > 0 ? Math.round((b.totalDistMeters / b.rounds) / 1000) : 0;
    const avgTime = b.timeCount > 0 ? +(b.timeSum / b.timeCount).toFixed(1) : null;
    const winRate = b.games > 0 ? +((b.wins / b.games) * 100).toFixed(1) : 0;
    const podiumRate = b.games > 0 ? +((b.podiums / b.games) * 100).toFixed(1) : 0;

    // Top 10 worst guesses (exclude timeout / no-guess rounds where score=0 and lat/lng=0)
    const realGuesses = b.guesses.filter(x => !(x.score === 0 && x.guessLat === 0 && x.guessLng === 0));
    const worstGuesses = (realGuesses.length ? realGuesses : b.guesses)
      .slice()
      .sort((x, y) => (x.score - y.score) || (y.distanceMeters - x.distanceMeters))
      .slice(0, 10);

    // Top 10 best / 5k snipes (highest score, tie-break smallest distance)
    const bestGuesses = b.guesses
      .slice()
      .sort((x, y) => (y.score - x.score) || (x.distanceMeters - y.distanceMeters))
      .slice(0, 10);

    return {
      games: b.games,
      rounds: b.rounds,
      totalPoints: b.totalPoints,
      bestGameScore: b.bestGameScore,
      bestGameAvg: b.bestGameAvg,
      avgGame,
      avgRound,
      avgKm,
      totalDistKm: Math.round(b.totalDistMeters / 1000),
      fiveKs: b.fiveKs,
      above4500: b.above4500,
      heartbreaks: b.heartbreaks,
      zeros: b.zeros,
      wins: b.wins,
      podiums: b.podiums,
      winRate,
      podiumRate,
      avgTime,
      timeCount: b.timeCount,
      regions: finalizeRegionMap(b.regions),
      points: b.guesses,
      worstGuesses,
      bestGuesses
    };
  }

  /**
   * Converts either:
   *  - Processed format: { challenges: [...] }
   *  - Raw v3.1 scraper format: { entries: { [token]: { cat, ok, items: [{ game: {...} }] } } }
   * into a unified challenges[] array, honoring WRAPPED_CONFIG.excludePlayerIds.
   */
  function extractChallengesFromJson(rawJson) {
    if (!rawJson || typeof rawJson !== 'object') return [];
    const excluded = new Set(
      ((window.WRAPPED_CONFIG && window.WRAPPED_CONFIG.excludePlayerIds) || []).map(String)
    );

    // Format 1: Already normalized { challenges: [...] }
    if (Array.isArray(rawJson.challenges)) {
      if (excluded.size === 0) return rawJson.challenges;
      return rawJson.challenges.map(ch => ({
        ...ch,
        entries: (ch.entries || []).filter(e => !excluded.has(String(e.playerId || '')))
      })).filter(ch => ch.entries.length > 0);
    }

    // Format 2: Raw GeoGuessr v3.1 scraper export { entries: { [token]: { cat, ok, items: [...] } } }
    if (rawJson.entries && typeof rawJson.entries === 'object' && !Array.isArray(rawJson.entries)) {
      const out = [];
      const tokens = Object.keys(rawJson.entries);
      for (let ti = 0; ti < tokens.length; ti++) {
        const token = tokens[ti];
        const rec = rawJson.entries[token];
        if (!rec || !rec.ok || !Array.isArray(rec.items) || rec.items.length === 0) continue;

        const firstGame = rec.items.reduce((best, it) => {
          const g = it && it.game;
          if (!g || !Array.isArray(g.rounds)) return best;
          if (!best || g.rounds.length > (best.rounds ? best.rounds.length : 0)) return g;
          return best;
        }, null) || (rec.items[0] && rec.items[0].game);
        if (!firstGame) continue;

        const rounds = (Array.isArray(firstGame.rounds) ? firstGame.rounds : []).map((rd, idx) => ({
          round: idx + 1,
          lat: Number(rd.lat),
          lng: Number(rd.lng),
          panoId: rd.panoId || '',
          streakLocationCode: rd.streakLocationCode || ''
        }));

        const seenPlayers = Object.create(null);
        const entries = [];
        for (let ii = 0; ii < rec.items.length; ii++) {
          const g = rec.items[ii] && rec.items[ii].game;
          if (!g || !g.player) continue;
          const pl = g.player;
          const pid = String(pl.id || pl.nick || '');
          if (!pid || excluded.has(pid) || seenPlayers[pid]) continue;
          seenPlayers[pid] = true;

          const rawGuesses = Array.isArray(pl.guesses) ? pl.guesses : [];
          const guesses = rawGuesses.map((gu, gi) => ({
            round: gi + 1,
            lat: Number(gu.lat),
            lng: Number(gu.lng),
            score: Number(gu.roundScoreInPoints != null ? gu.roundScoreInPoints : (gu.score || 0)),
            distanceMeters: Number(gu.distanceInMeters != null ? gu.distanceInMeters : (gu.distanceMeters || 0)),
            timeSeconds: Number(gu.time != null ? gu.time : (gu.timeSeconds || 0))
          }));

          entries.push({
            rank: entries.length + 1,
            playerId: pid,
            nick: pl.nick || 'Player',
            totalScore: Number(pl.totalScoreInPoints || 0),
            guesses
          });
        }

        if (!entries.length) continue;

        out.push({
          token,
          category: rec.cat || rec.category || 'world',
          mapName: firstGame.mapName || 'Unknown Map',
          mapSlug: firstGame.map || '',
          forbidMoving: Boolean(firstGame.forbidMoving),
          forbidRotating: Boolean(firstGame.forbidRotating),
          forbidZooming: Boolean(firstGame.forbidZooming),
          timeLimit: Number(firstGame.timeLimit || 0),
          rounds,
          entries
        });
      }
      return out;
    }

    return [];
  }

  function mergeChallengesByToken(existingList, incomingList) {
    const byToken = Object.create(null);
    const order = [];
    const add = (ch) => {
      if (!ch || !ch.token) return;
      const key = String(ch.token);
      if (!byToken[key]) {
        byToken[key] = ch;
        order.push(key);
      } else if ((ch.entries && ch.entries.length) > (byToken[key].entries && byToken[key].entries.length || 0)) {
        // Keep the fuller copy if a retry returned more entries
        byToken[key] = ch;
      }
    };
    (existingList || []).forEach(add);
    (incomingList || []).forEach(add);
    return order.map(k => byToken[k]);
  }

  function buildWrappedState(rawJson, worldIndex, belgiumIndex) {
    const t0 = performance.now();
    const Geo = window.WRAPPED.GeoEngine;

    const rawChallenges = extractChallengesFromJson(rawJson);
    const playersAcc = Object.create(null);

    const nickOverrides = (window.WRAPPED_CONFIG && window.WRAPPED_CONFIG.nickOverrides) || {};
    const resolveNick = (rawNick) => {
      const n = String(rawNick || 'Player');
      return nickOverrides[n] || n;
    };

    const getPlayer = (playerId, nick) => {
      const id = String(playerId || nick || 'unknown');
      const cleanNick = resolveNick(nick);
      if (!playersAcc[id]) {
        playersAcc[id] = createPlayerAccum(id, cleanNick);
      } else if (nick && (!playersAcc[id].nick || playersAcc[id].nick === 'Player' || playersAcc[id].nick === 'Speler')) {
        playersAcc[id].nick = cleanNick;
      }
      return playersAcc[id];
    };

    // Group category accumulators
    const groupByCat = Object.create(null);
    CATEGORIES.forEach(cat => {
      groupByCat[cat] = {
        category: cat,
        challenges: 0,
        rounds: 0,
        guesses: 0,
        scoreSum: 0,
        distSum: 0,
        fiveKs: 0,
        regions: Object.create(null),
        roundLocations: [],
        leaderboard: []
      };
    });

    const groupAll = {
      challenges: 0,
      rounds: 0,
      guesses: 0,
      scoreSum: 0,
      distSum: 0,
      fiveKs: 0,
      timeSum: 0,
      timeCount: 0,
      roundTotals: [0, 0, 0, 0, 0],
      roundCounts: [0, 0, 0, 0, 0],
      roundTimeTotals: [0, 0, 0, 0, 0],
      roundTimeCounts: [0, 0, 0, 0, 0],
      byMode: Object.create(null),
      closestChallenge: null,
      heartbreaks: 0
    };
    MODES.forEach(m => {
      groupAll.byMode[m] = { mode: m, games: 0, rounds: 0, scoreSum: 0, fiveKs: 0, distSum: 0 };
    });

    // Coordinate memo cache for instant GeoJSON lookups
    const countryMemo = Object.create(null);
    const provinceMemo = Object.create(null);

    const resolveCountry = (lat, lng, streakCode) => {
      const normCode = Geo.normalizeCountryCode(streakCode);
      if (normCode) {
        return { code: normCode, name: Geo.getCountryName(normCode, worldIndex) };
      }
      const key = lat.toFixed(3) + ',' + lng.toFixed(3);
      if (countryMemo[key] !== undefined) return countryMemo[key];
      const hit = Geo.findRegion(lng, lat, worldIndex, 0.55);
      const res = hit ? { code: hit.code, name: hit.name } : { code: '', name: 'Unknown' };
      countryMemo[key] = res;
      return res;
    };

    const resolveProvince = (lat, lng) => {
      const key = lat.toFixed(4) + ',' + lng.toFixed(4);
      if (provinceMemo[key] !== undefined) return provinceMemo[key];
      const hit = Geo.findRegion(lng, lat, belgiumIndex, 0.08);
      const res = hit ? { code: hit.code, name: hit.name } : { code: '', name: 'Belgium' };
      provinceMemo[key] = res;
      return res;
    };

    // Pass 1: Process every challenge once
    for (let ci = 0; ci < rawChallenges.length; ci++) {
      const ch = rawChallenges[ci];
      const cat = normalizeCategory(ch.category);
      const mode = deriveMode(ch);
      const token = ch.token || ('ch-' + ci);
      const mapName = ch.mapName || 'Onbekende Map';
      const resultLink = 'https://www.geoguessr.com/results/' + token;
      const roundsArr = Array.isArray(ch.rounds) ? ch.rounds : [];
      const entriesArr = Array.isArray(ch.entries) ? ch.entries : [];
      if (!entriesArr.length) continue;

      const gCat = groupByCat[cat];
      gCat.challenges += 1;
      groupAll.challenges += 1;
      groupAll.byMode[mode].games += 1;

      // Index rounds by round number (1..5+) & enrich GeoJSON once
      const roundByNum = Object.create(null);
      const roundStats = Object.create(null);
      for (let ri = 0; ri < roundsArr.length; ri++) {
        const rd = roundsArr[ri];
        const rNum = Number(rd.round) || (ri + 1);
        const lat = Number(rd.lat);
        const lng = Number(rd.lng);
        const country = resolveCountry(lat, lng, rd.streakLocationCode);
        let province = { code: '', name: '' };
        if (cat === 'belgium' || country.code === 'be' ||
            (lat >= 49.45 && lat <= 51.55 && lng >= 2.50 && lng <= 6.45)) {
          province = resolveProvince(lat, lng);
        }
        const enrichedRd = {
          round: rNum,
          lat,
          lng,
          panoId: rd.panoId || '',
          countryCode: country.code,
          countryName: country.name,
          provinceCode: province.code,
          provinceName: province.name,
          mapsLink: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`,
          resultLink
        };
        roundByNum[rNum] = enrichedRd;
        roundStats[rNum] = {
          roundInfo: enrichedRd,
          scoreSum: 0,
          distSum: 0,
          players: 0,
          fiveKs: 0
        };
        gCat.rounds += 1;
        groupAll.rounds += 1;
      }

      // Compute accurate entry scores & rankings (exclude 0-point full skip/creator games)
      const scoredEntries = entriesArr.map((entry, idx) => {
        const guesses = Array.isArray(entry.guesses) ? entry.guesses : [];
        let sumScore = 0;
        let sumDist = 0;
        for (let gi = 0; gi < guesses.length; gi++) {
          sumScore += Number(guesses[gi].score) || 0;
          sumDist += Number(guesses[gi].distanceMeters) || 0;
        }
        if (guesses.length === 0 && typeof entry.totalScore === 'number' && entry.totalScore > 0) {
          sumScore = entry.totalScore;
        }
        return {
          entry,
          guesses,
          totalScore: sumScore,
          totalDist: sumDist,
          origRank: Number(entry.rank) || (idx + 1)
        };
      }).filter(se => se.totalScore > 0);

      if (!scoredEntries.length) continue;

      scoredEntries.sort((a, b) =>
        (b.totalScore - a.totalScore) ||
        (a.totalDist - b.totalDist) ||
        (a.origRank - b.origRank)
      );

      // Determine challenge winning margin (clutch!)
      const hasMultiPlayers = scoredEntries.length >= 2;
      const winMargin = hasMultiPlayers ? (scoredEntries[0].totalScore - scoredEntries[1].totalScore) : null;
      if (hasMultiPlayers && winMargin !== null && winMargin >= 0) {
        if (!groupAll.closestChallenge || winMargin < groupAll.closestChallenge.margin) {
          groupAll.closestChallenge = {
            token,
            mapName,
            category: cat,
            mode,
            resultLink,
            margin: winMargin,
            winnerNick: resolveNick(scoredEntries[0].entry.nick),
            winnerScore: scoredEntries[0].totalScore,
            runnerUpNick: resolveNick(scoredEntries[1].entry.nick),
            runnerUpScore: scoredEntries[1].totalScore,
            playerCount: scoredEntries.length
          };
        }
      }

      // Record per-player stats for this challenge
      for (let ei = 0; ei < scoredEntries.length; ei++) {
        const se = scoredEntries[ei];
        const rank = ei + 1;
        const p = getPlayer(se.entry.playerId, se.entry.nick);
        const catB = p.byCat[cat];
        const allB = p.all;
        const mB = p.byMode[mode];

        const isWin = rank === 1 && hasMultiPlayers;
        const isSecond = rank === 2 && hasMultiPlayers;
        const isThird = rank === 3 && scoredEntries.length >= 3;
        const isPodium = rank <= 3 && scoredEntries.length >= 3;
        if (isSecond) p.seconds += 1;
        if (isThird) p.thirds += 1;
        const rCount = se.guesses.length || 5;
        const gameAvg = rCount > 0 ? Math.round(se.totalScore / rCount) : 0;

        [catB, allB].forEach(b => {
          b.games += 1;
          b.totalPoints += se.totalScore;
          if (se.totalScore > b.bestGameScore) b.bestGameScore = se.totalScore;
          if (gameAvg > b.bestGameAvg) b.bestGameAvg = gameAvg;
          if (isWin) b.wins += 1;
          if (isPodium) b.podiums += 1;
        });

        mB.games += 1;
        if (isWin) mB.wins += 1;

        if (isWin && winMargin !== null) {
          if (winMargin <= 500) p.clutchWins += 1;
          if (winMargin < p.smallestWinMargin) {
            p.smallestWinMargin = winMargin;
            p.closestWinChallenge = {
              token, mapName, category: cat, margin: winMargin,
              runnerUp: resolveNick(scoredEntries[1].entry.nick),
              myScore: se.totalScore, oppScore: scoredEntries[1].totalScore,
              resultLink
            };
          }
        }

        // Process guesses
        for (let gi = 0; gi < se.guesses.length; gi++) {
          const g = se.guesses[gi];
          const rNum = Number(g.round) || (gi + 1);
          const rd = roundByNum[rNum];
          const score = Number(g.score) || 0;
          const distM = Number(g.distanceMeters) || 0;
          const timeS = Number(g.timeSeconds);
          const validT = isValidTime(timeS, ch.timeLimit);

          const is5k = score >= 5000;
          const is4500 = score >= 4500;
          const isHeartbreak = score >= 4950 && score <= 4999;
          const isZero = score === 0;

          const guessRecord = {
            token,
            category: cat,
            mode,
            mapName,
            round: rNum,
            score,
            distanceMeters: distM,
            timeSeconds: validT ? timeS : null,
            guessLat: Number(g.lat),
            guessLng: Number(g.lng),
            actualLat: rd ? rd.lat : Number(g.lat),
            actualLng: rd ? rd.lng : Number(g.lng),
            countryCode: rd ? rd.countryCode : '',
            countryName: rd ? rd.countryName : 'Onbekend',
            provinceCode: rd ? rd.provinceCode : '',
            provinceName: rd ? rd.provinceName : '',
            mapsLink: rd ? rd.mapsLink : `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${g.lat},${g.lng}`,
            resultLink
          };

          [catB, allB].forEach(b => {
            b.rounds += 1;
            b.totalDistMeters += distM;
            if (is5k) b.fiveKs += 1;
            if (is4500) b.above4500 += 1;
            if (isHeartbreak) b.heartbreaks += 1;
            if (isZero) b.zeros += 1;
            if (validT) {
              b.timeSum += timeS;
              b.timeCount += 1;
            }
          });
          catB.guesses.push(guessRecord);
          allB.guesses.push(guessRecord);

          // Region attribution
          if (rd) {
            if (cat === 'belgium') {
              addRegionSample(catB.regions, rd.provinceCode, rd.provinceName, score, distM);
              addRegionSample(gCat.regions, rd.provinceCode, rd.provinceName, score, distM);
            } else {
              addRegionSample(catB.regions, rd.countryCode, rd.countryName, score, distM);
              addRegionSample(gCat.regions, rd.countryCode, rd.countryName, score, distM);
            }
            addRegionSample(allB.regions, rd.countryCode, rd.countryName, score, distM);
          }

          // Mode totals
          mB.rounds += 1;
          mB.scoreSum += score;
          mB.distSum += distM;
          if (is5k) mB.fiveKs += 1;

          groupAll.byMode[mode].rounds += 1;
          groupAll.byMode[mode].scoreSum += score;
          groupAll.byMode[mode].distSum += distM;
          if (is5k) groupAll.byMode[mode].fiveKs += 1;

          // Round fatigue (R1..R5) — points & time
          if (rNum >= 1 && rNum <= 5) {
            p.roundTotals[rNum - 1] += score;
            p.roundCounts[rNum - 1] += 1;
            groupAll.roundTotals[rNum - 1] += score;
            groupAll.roundCounts[rNum - 1] += 1;
            if (validT) {
              p.roundTimeTotals[rNum - 1] += timeS;
              p.roundTimeCounts[rNum - 1] += 1;
              groupAll.roundTimeTotals[rNum - 1] += timeS;
              groupAll.roundTimeCounts[rNum - 1] += 1;
            }
          }

          p.scoresForStd.push(score);
          if (isHeartbreak) {
            p.heartbreakRounds.push(guessRecord);
            groupAll.heartbreaks += 1;
          }
          if (validT && (!p.fastestGuess || timeS < p.fastestGuess.timeSeconds ||
             (timeS === p.fastestGuess.timeSeconds && score > p.fastestGuess.score))) {
            p.fastestGuess = guessRecord;
          }

          // Group totals
          gCat.guesses += 1;
          gCat.scoreSum += score;
          gCat.distSum += distM;
          if (is5k) gCat.fiveKs += 1;

          groupAll.guesses += 1;
          groupAll.scoreSum += score;
          groupAll.distSum += distM;
          if (is5k) groupAll.fiveKs += 1;
          if (validT) {
            groupAll.timeSum += timeS;
            groupAll.timeCount += 1;
          }

          if (roundStats[rNum]) {
            roundStats[rNum].scoreSum += score;
            roundStats[rNum].distSum += distM;
            roundStats[rNum].players += 1;
            if (is5k) roundStats[rNum].fiveKs += 1;
          }
        }
      }

      // Head-to-Head pairwise records inside this challenge
      for (let i = 0; i < scoredEntries.length; i++) {
        const a = scoredEntries[i];
        const pA = getPlayer(a.entry.playerId, a.entry.nick);
        for (let j = 0; j < scoredEntries.length; j++) {
          if (i === j) continue;
          const b = scoredEntries[j];
          const oppId = String(b.entry.playerId || b.entry.nick);
          let rec = pA.h2h[oppId];
          if (!rec) {
            rec = {
              opponentId: oppId,
              nick: resolveNick(b.entry.nick),
              shared: 0,
              wins: 0,
              losses: 0,
              ties: 0,
              mySum: 0,
              oppSum: 0
            };
            pA.h2h[oppId] = rec;
          }
          rec.shared += 1;
          rec.mySum += a.totalScore;
          rec.oppSum += b.totalScore;
          if (a.totalScore > b.totalScore) rec.wins += 1;
          else if (a.totalScore < b.totalScore) rec.losses += 1;
          else rec.ties += 1;
        }
      }

      // Store group round summaries for maps & hardest/easiest
      for (const rKey in roundStats) {
        const rs = roundStats[rKey];
        if (rs.players === 0) continue;
        const ri = rs.roundInfo;
        const playedSet = Object.create(null);
        for (let ei = 0; ei < scoredEntries.length; ei++) {
          const pid = String(scoredEntries[ei].entry.playerId || scoredEntries[ei].entry.nick);
          const gMatch = scoredEntries[ei].guesses.find(gx => (Number(gx.round) || 0) === ri.round);
          playedSet[pid] = gMatch ? (Number(gMatch.score) || 0) : null;
        }
        gCat.roundLocations.push({
          token,
          category: cat,
          mode,
          mapName,
          round: ri.round,
          lat: ri.lat,
          lng: ri.lng,
          countryCode: ri.countryCode,
          countryName: ri.countryName,
          provinceCode: ri.provinceCode,
          provinceName: ri.provinceName,
          avgScore: Math.round(rs.scoreSum / rs.players),
          avgKm: Math.round((rs.distSum / rs.players) / 1000),
          players: rs.players,
          round5ks: rs.fiveKs,
          playedScores: playedSet,
          mapsLink: ri.mapsLink,
          resultLink: ri.resultLink
        });
      }
    }

    // Pass 2: Finalize Players
    const playersList = [];
    const playersById = Object.create(null);

    for (const id in playersAcc) {
      const p = playersAcc[id];
      const allStats = finalizeBucketStats(p.all);
      const catStats = Object.create(null);
      CATEGORIES.forEach(c => { catStats[c] = finalizeBucketStats(p.byCat[c]); });

      // Score standard deviation (for Grootste Risiconemer)
      let stdDev = 0;
      if (p.scoresForStd.length > 1) {
        const mean = allStats.avgRound;
        let sq = 0;
        for (let i = 0; i < p.scoresForStd.length; i++) {
          const d = p.scoresForStd[i] - mean;
          sq += d * d;
        }
        stdDev = Math.round(Math.sqrt(sq / p.scoresForStd.length));
      }

      // Modes finalized
      const modes = Object.create(null);
      MODES.forEach(m => {
        const mb = p.byMode[m];
        modes[m] = {
          mode: m,
          games: mb.games,
          wins: mb.wins,
          rounds: mb.rounds,
          avgScore: mb.rounds > 0 ? Math.round(mb.scoreSum / mb.rounds) : 0,
          winRate: mb.games > 0 ? +((mb.wins / mb.games) * 100).toFixed(1) : 0,
          fiveKs: mb.fiveKs,
          avgKm: mb.rounds > 0 ? Math.round((mb.distSum / mb.rounds) / 1000) : 0
        };
      });

      // Round fatigue R1..R5 (points & time)
      const roundAvgs = p.roundTotals.map((sum, i) =>
        p.roundCounts[i] > 0 ? Math.round(sum / p.roundCounts[i]) : 0
      );
      const roundAvgTimes = p.roundTimeTotals.map((sum, i) =>
        p.roundTimeCounts[i] > 0 ? +(sum / p.roundTimeCounts[i]).toFixed(1) : 0
      );
      let bestRoundIdx = 0, worstRoundIdx = 0;
      for (let i = 1; i < 5; i++) {
        if (roundAvgs[i] > roundAvgs[bestRoundIdx]) bestRoundIdx = i;
        if (roundAvgs[i] > 0 && (roundAvgs[worstRoundIdx] === 0 || roundAvgs[i] < roundAvgs[worstRoundIdx])) {
          worstRoundIdx = i;
        }
      }

      // Heartbreak sorted by most painful (highest score 4999 -> 4950, then smallest distance)
      const heartbreakRounds = p.heartbreakRounds
        .slice()
        .sort((a, b) => (b.score - a.score) || (a.distanceMeters - b.distanceMeters));

      // Rivalries sorted by most shared games
      const rivalries = Object.values(p.h2h)
        .map(r => ({
          opponentId: r.opponentId,
          nick: r.nick,
          shared: r.shared,
          wins: r.wins,
          losses: r.losses,
          ties: r.ties,
          myAvg: Math.round(r.mySum / r.shared),
          oppAvg: Math.round(r.oppSum / r.shared),
          avgDiff: Math.round((r.mySum - r.oppSum) / r.shared)
        }))
        .sort((a, b) => (b.shared - a.shared) || (Math.abs(a.avgDiff) - Math.abs(b.avgDiff)));

      const rivalPool10 = rivalries.filter(r => r.shared >= 10);
      const rivalPool = rivalPool10.length ? rivalPool10 : rivalries.filter(r => r.shared >= 5);
      const closestRival = rivalPool.length
        ? rivalPool.slice().sort((a, b) => {
            const ba = Math.abs(a.wins - a.losses) / a.shared;
            const bb = Math.abs(b.wins - b.losses) / b.shared;
            return (ba - bb) || (b.shared - a.shared);
          })[0]
        : (rivalries[0] || null);
      const nemesisPool = rivalPool.filter(r => r.losses > r.wins);
      const nemesis = nemesisPool.length
        ? nemesisPool.slice().sort((a, b) => ((b.losses / b.shared) - (a.losses / a.shared)) || (b.losses - a.losses))[0]
        : null;

      const totalDistKm = Math.round(p.all.totalDistMeters / 1000);
      const earthLaps = +(totalDistKm / EARTH_CIRCUMFERENCE_KM).toFixed(2);
      const moonPct = +((totalDistKm / MOON_DISTANCE_KM) * 100).toFixed(1);

      const playerObj = {
        playerId: p.playerId,
        nick: p.nick,
        all: allStats,
        byCat: catStats,
        modes,
        roundAvgs,
        roundAvgTimes,
        roundCounts: p.roundCounts,
        firsts: allStats.wins,
        seconds: p.seconds,
        thirds: p.thirds,
        firstRate: allStats.winRate,
        secondRate: allStats.games > 0 ? +((p.seconds / allStats.games) * 100).toFixed(1) : 0,
        thirdRate: allStats.games > 0 ? +((p.thirds / allStats.games) * 100).toFixed(1) : 0,
        bestRound: bestRoundIdx + 1,
        worstRound: worstRoundIdx + 1,
        stdDev,
        clutchWins: p.clutchWins,
        smallestWinMargin: p.smallestWinMargin === Infinity ? null : p.smallestWinMargin,
        closestWinChallenge: p.closestWinChallenge,
        heartbreakRounds,
        fastestGuess: p.fastestGuess,
        rivalries,
        topRival: closestRival,
        closestRival,
        nemesis,
        totalDistKm,
        earthLaps,
        moonPct,
        badges: []
      };

      playersList.push(playerObj);
      playersById[playerObj.playerId] = playerObj;
    }

    // Activity rankings ("Community Member of the Year" — most locations/rounds seen)
    const activityRankings = playersList
      .slice()
      .sort((a, b) => (b.all.rounds - a.all.rounds) || (b.all.games - a.all.games));
    activityRankings.forEach((p, idx) => { p.activityRank = idx + 1; });

    // Sort master players list by games desc then avgRound desc (nice for picker)
    playersList.sort((a, b) => (b.all.games - a.all.games) || (b.all.avgRound - a.all.avgRound));

    // Pass 3: Finalize Group Category Leaderboards, Choropleths, Hardest/Easiest
    const categories = Object.create(null);
    CATEGORIES.forEach(cat => {
      const g = groupByCat[cat];
      const lb = playersList
        .filter(p => p.byCat[cat].games > 0)
        .map(p => {
          const s = p.byCat[cat];
          return {
            playerId: p.playerId,
            nick: p.nick,
            games: s.games,
            rounds: s.rounds,
            totalPoints: s.totalPoints,
            avgRound: s.avgRound,
            avgGame: s.avgGame,
            bestGameScore: s.bestGameScore,
            bestGameAvg: s.bestGameAvg,
            avgKm: s.avgKm,
            fiveKs: s.fiveKs,
            above4500: s.above4500,
            zeros: s.zeros,
            wins: s.wins,
            podiums: s.podiums,
            winRate: s.winRate,
            avgTime: s.avgTime
          };
        })
        .sort((a, b) => (b.avgRound - a.avgRound) || (b.totalPoints - a.totalPoints));

      const multiLocs = g.roundLocations.filter(r => r.players >= 3);
      const basePool = multiLocs.length >= 10 ? multiLocs : g.roundLocations.filter(r => r.players >= 2);
      const cleanHardPool = basePool.filter(r => {
        if (cat === 'belgium' && (r.lat < 49.45 || r.lat > 51.55 || r.lng < 2.50 || r.lng > 6.45)) return false;
        return true;
      });
      const hardest = (cleanHardPool.length >= 10 ? cleanHardPool : basePool)
        .slice().sort((a, b) => (a.avgScore - b.avgScore) || (b.avgKm - a.avgKm)).slice(0, 10);
      const easiest = basePool
        .slice().sort((a, b) => (b.avgScore - a.avgScore) || (a.avgKm - b.avgKm)).slice(0, 10);

      categories[cat] = {
        category: cat,
        hasData: g.challenges > 0,
        challenges: g.challenges,
        rounds: g.rounds,
        guesses: g.guesses,
        fiveKs: g.fiveKs,
        avgRound: g.guesses > 0 ? Math.round(g.scoreSum / g.guesses) : 0,
        avgKm: g.guesses > 0 ? Math.round((g.distSum / g.guesses) / 1000) : 0,
        regions: finalizeRegionMap(g.regions),
        locations: g.roundLocations,
        hardest,
        easiest,
        leaderboard: lb
      };
    });

    // Overall Leaderboard (all maps combined — sorted by Most Wins!)
    const overallLeaderboard = playersList.map(p => ({
      playerId: p.playerId,
      nick: p.nick,
      games: p.all.games,
      rounds: p.all.rounds,
      totalPoints: p.all.totalPoints,
      avgRound: p.all.avgRound,
      avgGame: p.all.avgGame,
      avgKm: p.all.avgKm,
      fiveKs: p.all.fiveKs,
      above4500: p.all.above4500,
      zeros: p.all.zeros,
      wins: p.all.wins,
      worldWins: p.byCat.world.wins,
      belgiumWins: p.byCat.belgium.wins,
      countryWins: p.byCat.country.wins,
      worldGames: p.byCat.world.games,
      belgiumGames: p.byCat.belgium.games,
      countryGames: p.byCat.country.games,
      worldWinRate: p.byCat.world.winRate,
      belgiumWinRate: p.byCat.belgium.winRate,
      countryWinRate: p.byCat.country.winRate,
      podiums: p.all.podiums,
      winRate: p.all.winRate,
      podiumRate: p.all.podiumRate,
      avgTime: p.all.avgTime,
      worldAvg: p.byCat.world.games > 0 ? p.byCat.world.avgRound : null,
      belgiumAvg: p.byCat.belgium.games > 0 ? p.byCat.belgium.avgRound : null,
      countryAvg: p.byCat.country.games > 0 ? p.byCat.country.avgRound : null
    })).sort((a, b) => (b.wins - a.wins) || (b.avgRound - a.avgRound) || (b.totalPoints - a.totalPoints));

    const allLocations = []
      .concat(categories.world.locations || [])
      .concat(categories.belgium.locations || [])
      .concat(categories.country.locations || []);

    const pickWinChamp = (key) => {
      const sorted = overallLeaderboard.slice().sort((a, b) => (b[key] - a[key]) || (b.avgRound - a.avgRound));
      return sorted[0] && sorted[0][key] > 0 ? sorted[0] : null;
    };
    const winChampions = {
      total: pickWinChamp('wins'),
      world: pickWinChamp('worldWins'),
      belgium: pickWinChamp('belgiumWins'),
      country: pickWinChamp('countryWins')
    };

    // Group Mode stats
    const groupModes = Object.create(null);
    MODES.forEach(m => {
      const gm = groupAll.byMode[m];
      groupModes[m] = {
        mode: m,
        games: gm.games,
        rounds: gm.rounds,
        avgScore: gm.rounds > 0 ? Math.round(gm.scoreSum / gm.rounds) : 0,
        fiveKs: gm.fiveKs,
        avgKm: gm.rounds > 0 ? Math.round((gm.distSum / gm.rounds) / 1000) : 0
      };
    });

    const groupRoundAvgs = groupAll.roundTotals.map((s, i) =>
      groupAll.roundCounts[i] > 0 ? Math.round(s / groupAll.roundCounts[i]) : 0
    );
    const groupRoundAvgTimes = groupAll.roundTimeTotals.map((s, i) =>
      groupAll.roundTimeCounts[i] > 0 ? +(s / groupAll.roundTimeCounts[i]).toFixed(1) : 0
    );

    const groupTotalDistKm = Math.round(groupAll.distSum / 1000);
    const groupEarthLaps = +(groupTotalDistKm / EARTH_CIRCUMFERENCE_KM).toFixed(1);
    const groupMoonPct = +((groupTotalDistKm / MOON_DISTANCE_KM) * 100).toFixed(0);

    // Qualified players for group awards (min 5 games, fallback to all if dataset is tiny)
    const qualified = playersList.filter(p => p.all.games >= MIN_GAMES_BADGE);
    const awardPool = qualified.length >= 3 ? qualified : playersList;

    // Speed rankings
    const speedRankings = awardPool
      .filter(p => p.all.avgTime !== null && p.all.timeCount >= 5)
      .slice()
      .sort((a, b) => a.all.avgTime - b.all.avgTime);

    // Clutch & Podium & Heartbreak rankings
    const clutchRankings = awardPool
      .slice()
      .sort((a, b) => (b.clutchWins - a.clutchWins) ||
        ((a.smallestWinMargin ?? 99999) - (b.smallestWinMargin ?? 99999)));

    const podiumRankings = awardPool
      .slice()
      .sort((a, b) => (b.all.podiums - a.all.podiums) || (b.all.podiumRate - a.all.podiumRate));

    const heartbreakRankings = playersList
      .slice()
      .sort((a, b) => (b.all.heartbreaks - a.all.heartbreaks) || (b.all.fiveKs - a.all.fiveKs));

    // Top group rivalries (deduped pairs)
    const seenPairs = Object.create(null);
    const groupRivalries = [];
    for (let i = 0; i < playersList.length; i++) {
      const p = playersList[i];
      for (let j = 0; j < p.rivalries.length; j++) {
        const r = p.rivalries[j];
        const key = [p.playerId, r.opponentId].sort().join('::');
        if (seenPairs[key]) continue;
        seenPairs[key] = true;
        groupRivalries.push({
          aId: p.playerId,
          aNick: p.nick,
          bId: r.opponentId,
          bNick: r.nick,
          shared: r.shared,
          aWins: r.wins,
          bWins: r.losses,
          ties: r.ties,
          closeness: Math.abs(r.wins - r.losses)
        });
      }
    }
    groupRivalries.sort((a, b) => (b.shared - a.shared) || (a.closeness - b.closeness));

    // Pass 4: Specialist Badges (Group Hall of Fame + Personal Badges)
    const hallOfFame = [];
    const pickTop = (pool, fn, filterFn) => {
      const filtered = filterFn ? pool.filter(filterFn) : pool;
      if (!filtered.length) return null;
      return filtered.slice().sort((a, b) => fn(b) - fn(a))[0];
    };

    const sniperWinner = pickTop(awardPool, p => p.all.fiveKs * 1000 + p.all.above4500, p => p.all.fiveKs > 0);
    if (sniperWinner) {
      hallOfFame.push({
        id: 'sniper', icon: '🎯', title: '5k Sniper',
        playerId: sniperWinner.playerId, nick: sniperWinner.nick,
        stat: `${sniperWinner.all.fiveKs}× 5k`,
        desc: 'Most perfect 5,000-point snipes in 2026'
      });
    }

    const nmpzWinner = pickTop(awardPool, p => p.modes.NMPZ.avgScore, p => p.modes.NMPZ.games >= 3);
    if (nmpzWinner) {
      hallOfFame.push({
        id: 'nmpz', icon: '🧊', title: 'NMPZ Beast',
        playerId: nmpzWinner.playerId, nick: nmpzWinner.nick,
        stat: `${nmpzWinner.modes.NMPZ.avgScore.toLocaleString('en-US')} avg`,
        desc: 'Highest average on NMPZ with no moving or zooming'
      });
    }

    if (speedRankings.length) {
      const sp = speedRankings[0];
      hallOfFame.push({
        id: 'speedrunner', icon: '⚡', title: 'Speedrunner',
        playerId: sp.playerId, nick: sp.nick,
        stat: `${sp.all.avgTime}s / round`,
        desc: 'Fastest average guess time in the group'
      });
    }

    const riskWinner = pickTop(awardPool, p => p.stdDev + p.all.zeros * 90);
    if (riskWinner) {
      hallOfFame.push({
        id: 'risk', icon: '🎲', title: 'Biggest Risk-Taker',
        playerId: riskWinner.playerId, nick: riskWinner.nick,
        stat: `±${riskWinner.stdDev} spread`,
        desc: `All or nothing (${riskWinner.all.zeros} zeros, highest volatility)`
      });
    }

    const worldKing = pickTop(awardPool, p => p.byCat.world.avgRound, p => p.byCat.world.games >= Math.min(5, Math.max(1, categories.world.challenges)));
    if (worldKing && categories.world.hasData) {
      hallOfFame.push({
        id: 'world-king', icon: '🌍', title: 'World King',
        playerId: worldKing.playerId, nick: worldKing.nick,
        stat: `${worldKing.byCat.world.avgRound.toLocaleString('en-US')} avg`,
        desc: 'Highest average on Daily World maps'
      });
    }

    const belgiumKing = pickTop(awardPool, p => p.byCat.belgium.avgRound, p => p.byCat.belgium.games >= Math.min(5, Math.max(1, categories.belgium.challenges)));
    if (belgiumKing && categories.belgium.hasData) {
      hallOfFame.push({
        id: 'belgium-king', icon: '🇧🇪', title: 'Belgium King',
        playerId: belgiumKing.playerId, nick: belgiumKing.nick,
        stat: `${belgiumKing.byCat.belgium.avgRound.toLocaleString('en-US')} avg`,
        desc: 'Master of the 10 Belgian provinces'
      });
    }

    const countryKing = pickTop(awardPool, p => p.byCat.country.avgRound, p => p.byCat.country.games >= Math.min(5, Math.max(1, categories.country.challenges)));
    if (countryKing && categories.country.hasData) {
      hallOfFame.push({
        id: 'country-king', icon: '🗺️', title: 'Country King',
        playerId: countryKing.playerId, nick: countryKing.nick,
        stat: `${countryKing.byCat.country.avgRound.toLocaleString('en-US')} avg`,
        desc: 'Highest average on Daily Country maps'
      });
    }

    if (podiumRankings.length && podiumRankings[0].all.podiums > 0) {
      const pd = podiumRankings[0];
      hallOfFame.push({
        id: 'podium', icon: '🏆', title: 'Podium King',
        playerId: pd.playerId, nick: pd.nick,
        stat: `${pd.all.podiums}× top 3`,
        desc: `Finishes on the podium in ${pd.all.podiumRate}% of games`
      });
    }

    // Assign earned badges to each player
    const groupAvgTime = groupAll.timeCount > 0 ? +(groupAll.timeSum / groupAll.timeCount).toFixed(1) : null;
    const groupAvgRound = groupAll.guesses > 0 ? Math.round(groupAll.scoreSum / groupAll.guesses) : 0;

    playersList.forEach(p => {
      const earned = [];
      hallOfFame.forEach(h => {
        if (h.playerId === p.playerId) {
          earned.push({ icon: h.icon, title: h.title, stat: h.stat, desc: h.desc, tier: 'crown' });
        }
      });

      const hasTitle = (t) => earned.some(b => b.title === t);

      if (!hasTitle('5k Sniper') && p.all.fiveKs >= 2) {
        earned.push({
          icon: '🎯', title: '5k Sniper', stat: `${p.all.fiveKs}× 5k`,
          desc: 'Pinpoint accuracy down to the meter', tier: 'gold'
        });
      }
      if (!hasTitle('Speedrunner') && p.all.avgTime !== null && groupAvgTime !== null && p.all.avgTime < groupAvgTime - 1.5) {
        earned.push({
          icon: '⚡', title: 'Instinct Guesser', stat: `${p.all.avgTime}s avg`,
          desc: `Faster than the group average (${groupAvgTime}s)`, tier: 'cyan'
        });
      }
      if (!hasTitle('NMPZ Beast') && p.modes.NMPZ.games >= 3 && p.modes.NMPZ.avgScore >= groupModes.NMPZ.avgScore + 150) {
        earned.push({
          icon: '🧊', title: 'NMPZ Specialist', stat: `${p.modes.NMPZ.avgScore.toLocaleString('en-US')} avg`,
          desc: 'Outperforms the group on NMPZ', tier: 'violet'
        });
      }
      if (!hasTitle('Biggest Risk-Taker') && p.stdDev >= 1450) {
        earned.push({
          icon: '🎲', title: 'Bold Gambler', stat: `±${p.stdDev} spread`,
          desc: 'High-risk plays with big swings', tier: 'coral'
        });
      }
      if (p.all.games >= Math.max(10, Math.round(groupAll.challenges * 0.65))) {
        earned.push({
          icon: '📅', title: 'Daily Veteran', stat: `${p.all.games} games`,
          desc: 'Regular contender all through 2026', tier: 'gold'
        });
      }
      if (p.byCat.belgium.games >= 3 && p.byCat.belgium.avgRound >= categories.belgium.avgRound + 150 && !hasTitle('Belgium King')) {
        earned.push({
          icon: '🇧🇪', title: 'Home Advantage', stat: `${p.byCat.belgium.avgRound.toLocaleString('en-US')} avg`,
          desc: 'Dominates on Belgian soil', tier: 'gold'
        });
      }
      if (earned.length === 0) {
        earned.push({
          icon: p.all.avgRound >= groupAvgRound ? '🌟' : '🧭',
          title: p.all.avgRound >= groupAvgRound ? 'Strong All-Rounder' : 'World Explorer',
          stat: `${p.all.avgRound.toLocaleString('en-US')} avg`,
          desc: `${p.all.games} games played in 2026`, tier: 'cyan'
        });
      }

      p.badges = earned.slice(0, 4);
    });

      // Continent & Belgian-region breakdowns + unique 5-axis DNA profile (EN)
      const CONTINENT_EN = {
        'Europe': 'Europe',
        'Asia': 'Asia',
        'North America': 'North America',
        'South America': 'South America',
        'Africa': 'Africa',
        'Oceania': 'Oceania'
      };

      const computeContinents = (regionList) => {
        const acc = Object.create(null);
        regionList.forEach(r => {
          const feat = worldIndex && worldIndex.byCode[r.code];
          const rawCont = feat && feat.props && feat.props.continent;
          const cont = CONTINENT_EN[rawCont] || null;
          if (!cont) return;
          if (!acc[cont]) acc[cont] = { name: cont, scoreSum: 0, rounds: 0, fiveKs: 0 };
          acc[cont].scoreSum += r.avgScore * r.rounds;
          acc[cont].rounds += r.rounds;
          acc[cont].fiveKs += r.fiveKs;
        });
        return Object.values(acc)
          .map(c => ({ name: c.name, rounds: c.rounds, avgScore: Math.round(c.scoreSum / c.rounds), fiveKs: c.fiveKs }))
          .sort((a, b) => b.avgScore - a.avgScore);
      };

      const computeBeRegions = (regionList) => {
        const acc = Object.create(null);
        regionList.forEach(r => {
          const feat = belgiumIndex && belgiumIndex.byCode[r.code];
          const reg = feat && feat.props && (feat.props.regionEn || feat.props.region);
          if (!reg) return;
          if (!acc[reg]) acc[reg] = { name: reg, scoreSum: 0, rounds: 0, fiveKs: 0 };
          acc[reg].scoreSum += r.avgScore * r.rounds;
          acc[reg].rounds += r.rounds;
          acc[reg].fiveKs += r.fiveKs;
        });
        return Object.values(acc)
          .map(c => ({ name: c.name, rounds: c.rounds, avgScore: Math.round(c.scoreSum / c.rounds), fiveKs: c.fiveKs }))
          .sort((a, b) => b.avgScore - a.avgScore);
      };

      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));

      const groupContinents = computeContinents(
        categories.world.hasData ? categories.world.regions.list : categories.country.regions.list
      );
      const groupBeRegions = computeBeRegions(categories.belgium.regions.list);

      playersList.forEach(p => {
        p.continents = computeContinents(p.all.regions.list);
        p.belgiumRegions = computeBeRegions(p.byCat.belgium.regions.list);

        const accScore = clamp((p.all.avgRound / 5000) * 100, 12, 99);
        const speedScore = p.all.avgTime !== null
          ? clamp(100 - (p.all.avgTime - 5) * 3.1, 15, 99)
          : 55;
        const nmpzScore = p.modes.NMPZ.rounds > 0
          ? clamp((p.modes.NMPZ.avgScore / 5000) * 100, 12, 99)
          : accScore;
        const beScore = p.byCat.belgium.rounds > 0
          ? clamp((p.byCat.belgium.avgRound / 5000) * 100, 12, 99)
          : accScore;
        const consistencyScore = clamp(100 - (p.stdDev - 650) / 14, 15, 99);

        const dna = [
          { key: 'accuracy',    label: 'Accuracy',    value: accScore },
          { key: 'speed',       label: 'Speed',       value: speedScore },
          { key: 'nmpz',        label: 'NMPZ Power',  value: nmpzScore },
          { key: 'belgium',     label: 'Belgium IQ',  value: beScore },
          { key: 'consistency', label: 'Consistency', value: consistencyScore }
        ];

        const bestCountry = p.all.regions.list.find(r => r.rounds >= 2) || p.all.regions.list[0] || null;
        const worstCountry = p.all.regions.list.length > 2
          ? (p.all.regions.list.slice().reverse().find(r => r.rounds >= 2) || p.all.regions.list[p.all.regions.list.length - 1])
          : null;
        const bestProvince = p.byCat.belgium.regions.list[0] || null;
        const bestModeObj = MODES
          .map(m => p.modes[m])
          .filter(m => m.rounds > 0)
          .sort((a, b) => b.avgScore - a.avgScore)[0] || { mode: 'NMPZ', avgScore: p.all.avgRound };

        let archetype = { icon: '🧭', title: 'The Globe Trotter', accent: '#fdda24' };
        if (p.badges.some(b => b.title === 'World King')) {
          archetype = { icon: '👑', title: 'The World Champion', accent: '#fdda24' };
        } else if (p.badges.some(b => b.title === 'Belgium King') || (beScore >= accScore + 10 && p.byCat.belgium.games >= 3)) {
          archetype = { icon: '🇧🇪', title: 'The Belgian Guide', accent: '#fdda24' };
        } else if (p.badges.some(b => b.title === 'NMPZ Beast') || (nmpzScore >= accScore + 5 && p.modes.NMPZ.games >= 3)) {
          archetype = { icon: '🧊', title: 'The NMPZ Grandmaster', accent: '#fdda24' };
        } else if (p.badges.some(b => b.title === 'Speedrunner') || (speedScore >= 72 && p.all.avgTime !== null && p.all.avgTime <= (groupAvgTime || 18) - 2)) {
          archetype = { icon: '⚡', title: 'The Lightning Pinner', accent: '#fdda24' };
        } else if (p.all.fiveKs >= 6 || p.badges.some(b => b.title === '5k Sniper')) {
          archetype = { icon: '🎯', title: 'The 5k Sharpshooter', accent: '#10b981' };
        } else if (p.all.podiumRate >= 45 || p.badges.some(b => b.title === 'Podium King')) {
          archetype = { icon: '🏆', title: 'The Podium Magnet', accent: '#fdda24' };
        } else if (p.stdDev >= 1500) {
          archetype = { icon: '🎲', title: 'The Adrenaline Gambler', accent: '#ef3340' };
        } else if (consistencyScore >= 68) {
          archetype = { icon: '🪨', title: 'The Steady Rock', accent: '#fdda24' };
        }

        p.profile = {
          archetype,
          dna,
          bestCountry,
          worstCountry,
          bestProvince,
          bestMode: bestModeObj.mode,
          overallRank: overallLeaderboard.findIndex(r => r.playerId === p.playerId) + 1
        };
      });

      const elapsedMs = Math.round(performance.now() - t0);

      return {
        isDemo: Boolean(rawJson && rawJson.meta && rawJson.meta.isDemo),
        year: (rawJson && rawJson.meta && rawJson.meta.year) || 2026,
        exportedAt: (rawJson && rawJson.meta && rawJson.meta.exportedAt) || null,
        enrichMs: elapsedMs,
        meta: {
          totalChallenges: groupAll.challenges,
          totalRounds: groupAll.rounds,
          totalGuesses: groupAll.guesses,
          total5ks: groupAll.fiveKs,
          groupAvgRound,
          groupAvgKm: groupAll.guesses > 0 ? Math.round((groupAll.distSum / groupAll.guesses) / 1000) : 0,
          groupAvgTime,
          totalPlayers: playersList.length,
          totalDistKm: groupTotalDistKm,
          earthLaps: groupEarthLaps,
          moonPct: groupMoonPct,
          heartbreaks: groupAll.heartbreaks
        },
        categories,
        allLocations,
        winChampions,
        players: playersList,
        playersList,
        playersById,
        activityRankings,
        overallLeaderboard,
        groupModes,
        groupRoundAvgs,
        groupRoundAvgTimes,
        groupContinents,
        groupBeRegions,
        closestChallenge: groupAll.closestChallenge,
        speedRankings,
        clutchRankings,
        podiumRankings,
        heartbreakRankings,
        groupRivalries,
        hallOfFame
      };
  }

  window.WRAPPED.DataEngine = {
    buildWrappedState,
    extractChallengesFromJson,
    mergeChallengesByToken,
    MIN_GAMES_BADGE,
    CATEGORIES,
    MODES
  };
})();
