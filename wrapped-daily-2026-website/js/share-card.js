/* ==========================================================================
   Wrapped Daily 2026 — High-DPI PNG Share Card Exporter (Canvas 2D)
   Generates crisp 1080×1560 (9:13 Story) or 1080×1080 (Square) cards
   ready to drop directly into Discord / WhatsApp.
   ========================================================================== */
(function () {
  window.WRAPPED = window.WRAPPED || {};

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function downloadShareCardPng(opts) {
    const {
      ratio = 'story',
      title,
      subtitle,
      rankLabel,
      stats,      // [{ label, value, accent }]
      badges,     // [{ icon, title }]
      highlight,  // { label, value }
      year = 2026
    } = opts;

    const W = 1080;
    const H = ratio === 'square' ? 1080 : 1480;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 1. Deep Obsidian Belgian Base Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#161217');
    bgGrad.addColorStop(0.55, '#0b090c');
    bgGrad.addColorStop(1, '#08070a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Belgian Gold & Crimson Ambient Glows
    const g1 = ctx.createRadialGradient(140, 140, 20, 140, 140, 560);
    g1.addColorStop(0, 'rgba(253, 218, 36, 0.28)');
    g1.addColorStop(1, 'rgba(253, 218, 36, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W - 120, H - 140, 20, W - 120, H - 140, 580);
    g2.addColorStop(0, 'rgba(239, 51, 64, 0.28)');
    g2.addColorStop(1, 'rgba(239, 51, 64, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtle Grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 72) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += 72) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Top Belgian Tricolor Accent Strip
    ctx.fillStyle = '#18151b'; ctx.fillRect(36, 36, (W - 72) / 3, 10);
    ctx.fillStyle = '#fdda24'; ctx.fillRect(36 + (W - 72) / 3, 36, (W - 72) / 3, 10);
    ctx.fillStyle = '#ef3340'; ctx.fillRect(36 + 2 * (W - 72) / 3, 36, (W - 72) / 3, 10);

    // Outer Frame Border
    roundRect(ctx, 36, 36, W - 72, H - 72, 42);
    ctx.strokeStyle = 'rgba(253, 218, 36, 0.42)';
    ctx.lineWidth = 3;
    ctx.stroke();

    const padX = 84;
    let y = 122;

    // Header Tag
    roundRect(ctx, padX, y - 34, 380, 48, 24);
    ctx.fillStyle = 'rgba(253, 218, 36, 0.14)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 218, 36, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fdda24';
    ctx.font = '700 22px "Space Grotesk", sans-serif';
    ctx.fillText(`🇧🇪 WRAPPED DAILY ${year}`, padX + 26, y - 2);

    // Rank Pill on right
    if (rankLabel) {
      ctx.font = '700 24px "JetBrains Mono", monospace';
      const rw = Math.max(170, ctx.measureText(rankLabel).width + 52);
      roundRect(ctx, W - padX - rw, y - 34, rw, 48, 24);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.stroke();
      ctx.fillStyle = '#fcd34d';
      ctx.fillText(rankLabel, W - padX - rw + 26, y - 2);
    }

    y += 90;

    // Player Name / Hero Title
    ctx.fillStyle = '#f6f8ff';
    ctx.font = '700 72px "Space Grotesk", sans-serif';
    const maxW = W - padX * 2;
    let displayTitle = title || 'Wrapped 2026';
    if (ctx.measureText(displayTitle).width > maxW) {
      ctx.font = '700 54px "Space Grotesk", sans-serif';
    }
    ctx.fillText(displayTitle, padX, y, maxW);

    y += 44;
    ctx.fillStyle = '#a89f9b';
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(subtitle || 'GeoGuessr Daily 2026 Overview', padX, y, maxW);

    y += ratio === 'square' ? 42 : 66;

    // Stats Grid (2x3 for story, 2x2 for square)
    const shownStats = ratio === 'square' ? stats.slice(0, 4) : stats.slice(0, 6);
    const cols = 2;
    const gap = 24;
    const cardW = (W - padX * 2 - gap) / cols;
    const cardH = ratio === 'square' ? 148 : 166;

    shownStats.forEach((st, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = padX + col * (cardW + gap);
      const cy = y + row * (cardH + gap);

      roundRect(ctx, cx, cy, cardW, cardH, 26);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#98a3bd';
      ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(String(st.label || '').toUpperCase(), cx + 28, cy + 48);

      ctx.fillStyle = st.accent || '#f6f8ff';
      ctx.font = '700 50px "Space Grotesk", sans-serif';
      ctx.fillText(String(st.value || '—'), cx + 28, cy + 114, cardW - 56);
    });

    const rows = Math.ceil(shownStats.length / cols);
    y += rows * (cardH + gap) + (ratio === 'square' ? 16 : 30);

    // Highlight Banner (Earth laps / Rival / Mode)
    if (highlight) {
      const bh = ratio === 'square' ? 92 : 112;
      roundRect(ctx, padX, y, W - padX * 2, bh, 24);
      const hlGrad = ctx.createLinearGradient(padX, y, W - padX, y);
      hlGrad.addColorStop(0, 'rgba(253, 218, 36, 0.15)');
      hlGrad.addColorStop(1, 'rgba(239, 51, 64, 0.14)');
      ctx.fillStyle = hlGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(253, 218, 36, 0.35)';
      ctx.stroke();

      ctx.fillStyle = '#a89f9b';
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(highlight.label, padX + 28, y + (ratio === 'square' ? 36 : 44));

      ctx.fillStyle = '#fdda24';
      ctx.font = '700 32px "Space Grotesk", sans-serif';
      ctx.fillText(highlight.value, padX + 28, y + (ratio === 'square' ? 74 : 88), W - padX * 2 - 56);
      y += bh + (ratio === 'square' ? 24 : 38);
    }

    // Specialist Badges Pills
    if (badges && badges.length) {
      ctx.fillStyle = '#a89f9b';
      ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('2026 BADGES', padX, y);
      y += 22;

      let bx = padX;
      let by = y;
      badges.slice(0, 4).forEach((b) => {
        const text = `${b.icon}  ${b.title}`;
        ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(text).width + 44;
        if (bx + tw > W - padX) {
          bx = padX;
          by += 66;
        }
        roundRect(ctx, bx, by, tw, 52, 26);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        ctx.stroke();
        ctx.fillStyle = '#f6f8ff';
        ctx.fillText(text, bx + 22, by + 34);
        bx += tw + 14;
      });
    }

    // Footer Signature
    ctx.fillStyle = '#66708a';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(`geoguessr · wrapped daily ${year}`, padX, H - 76);

    // Trigger Download
    const safeName = (title || 'wrapped').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase();
    const link = document.createElement('a');
    link.download = `wrapped-daily-${year}-${safeName}-${ratio}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  window.WRAPPED.ShareCard = { downloadShareCardPng };
})();
