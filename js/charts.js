import {
  MOODS,
  MONTHS_SHORT_DE,
  WEEKDAYS_SHORT_DE,
  WEEKDAYS_FULL_DE,
  addDays,
  formatLongDateDE,
  formatNumberDE,
  formatShortDateDE,
  getMood,
  getWeekdayMondayIndex,
  parseDateKey,
  toDateKey
} from './moods.js';

export function filterEntriesByRange(entries, range) {
  if (!entries.length) return [];
  const today = toDateKey();
  if (range === 'all') return entries;
  if (range === 'year') {
    const yearPrefix = today.slice(0, 4);
    return entries.filter((e) => e.date.startsWith(yearPrefix));
  }
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const cutoff = addDays(today, -(days - 1));
  return entries.filter((e) => e.date >= cutoff && e.date <= today);
}

export function computeAnalytics(allEntries, range) {
  const entries = filterEntriesByRange(allEntries, range);
  const count = entries.length;
  if (!count) {
    return {
      entries,
      count: 0,
      avg: null,
      median: null,
      stdDev: null,
      minEntry: null,
      maxEntry: null,
      deltaPrev: null,
      distribution: Array.from({ length: 10 }, (_, i) => ({ score: i + 1, count: 0, pct: 0 })),
      buckets: { low: 0, mid: 0, high: 0 },
      weekdays: WEEKDAYS_SHORT_DE.map((label, idx) => ({ idx, label, full: WEEKDAYS_FULL_DE[idx], avg: null, count: 0 })),
      months: [],
      factors: [],
      insights: []
    };
  }

  const scores = entries.map((e) => e.score);
  const sum = scores.reduce((a, b) => a + b, 0);
  const avg = sum / count;

  const sortedScores = [...scores].sort((a, b) => a - b);
  const midIdx = Math.floor(count / 2);
  const median = count % 2 ? sortedScores[midIdx] : (sortedScores[midIdx - 1] + sortedScores[midIdx]) / 2;

  const variance = scores.reduce((acc, s) => acc + (s - avg) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);

  let minEntry = entries[0];
  let maxEntry = entries[0];
  for (const e of entries) {
    if (e.score <= minEntry.score) minEntry = e;
    if (e.score >= maxEntry.score) maxEntry = e;
  }

  // Period-over-period delta
  let deltaPrev = null;
  if (range === '7d' || range === '30d' || range === '90d') {
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    const today = toDateKey();
    const prevEnd = addDays(today, -days);
    const prevStart = addDays(today, -(days * 2 - 1));
    const prevEntries = allEntries.filter((e) => e.date >= prevStart && e.date <= prevEnd);
    if (prevEntries.length >= 2) {
      const prevAvg = prevEntries.reduce((a, b) => a + b.score, 0) / prevEntries.length;
      deltaPrev = avg - prevAvg;
    }
  } else if (count >= 6) {
    // Compare second half vs first half
    const half = Math.floor(count / 2);
    const firstAvg = entries.slice(0, half).reduce((a, b) => a + b.score, 0) / half;
    const secondAvg = entries.slice(half).reduce((a, b) => a + b.score, 0) / (count - half);
    deltaPrev = secondAvg - firstAvg;
  }

  // 1-10 distribution
  const distCounts = new Array(10).fill(0);
  let low = 0;
  let mid = 0;
  let high = 0;
  for (const e of entries) {
    distCounts[e.score - 1] += 1;
    if (e.score <= 3) low += 1;
    else if (e.score <= 6) mid += 1;
    else high += 1;
  }
  const distribution = distCounts.map((c, idx) => ({
    score: idx + 1,
    count: c,
    pct: (c / count) * 100
  }));

  // Weekdays (Mon-Sun)
  const wdSum = new Array(7).fill(0);
  const wdCount = new Array(7).fill(0);
  for (const e of entries) {
    const idx = getWeekdayMondayIndex(parseDateKey(e.date));
    wdSum[idx] += e.score;
    wdCount[idx] += 1;
  }
  const weekdays = WEEKDAYS_SHORT_DE.map((label, idx) => ({
    idx,
    label,
    full: WEEKDAYS_FULL_DE[idx],
    count: wdCount[idx],
    avg: wdCount[idx] ? wdSum[idx] / wdCount[idx] : null
  }));

  // Monthly progression (across all entries if 7d/30d would only show 1 month, else filtered)
  const monthSource = range === '7d' ? allEntries : entries;
  const monthMap = new Map();
  for (const e of monthSource) {
    const ym = e.date.slice(0, 7); // YYYY-MM
    if (!monthMap.has(ym)) monthMap.set(ym, { ym, sum: 0, count: 0 });
    const m = monthMap.get(ym);
    m.sum += e.score;
    m.count += 1;
  }
  const months = [...monthMap.values()]
    .sort((a, b) => a.ym.localeCompare(b.ym))
    .slice(-12)
    .map((m) => {
      const [y, mo] = m.ym.split('-').map(Number);
      return {
        ym: m.ym,
        label: MONTHS_SHORT_DE[mo - 1],
        year: y,
        count: m.count,
        avg: m.sum / m.count
      };
    });

  // Factor correlations
  const tagStats = new Map();
  for (const e of entries) {
    for (const tag of e.tags || []) {
      if (!tagStats.has(tag)) tagStats.set(tag, { tag, sum: 0, count: 0 });
      const item = tagStats.get(tag);
      item.sum += e.score;
      item.count += 1;
    }
  }
  const factors = [...tagStats.values()]
    .filter((f) => f.count >= 2)
    .map((f) => ({
      tag: f.tag,
      count: f.count,
      avg: f.sum / f.count,
      delta: f.sum / f.count - avg
    }))
    .sort((a, b) => b.delta - a.delta);

  // Smart natural-language German insights
  const insights = [];
  if (deltaPrev !== null && Math.abs(deltaPrev) >= 0.25) {
    const dir = deltaPrev > 0 ? 'gestiegen' : 'leicht gesunken';
    const sign = deltaPrev > 0 ? '+' : '';
    insights.push({
      tone: deltaPrev > 0 ? 'positive' : 'warm',
      text: `Dein Durchschnitt ist im Vergleich zum vorherigen Zeitraum um ${sign}${formatNumberDE(deltaPrev, 1)} Punkte ${dir}.`
    });
  }

  const populatedWds = weekdays.filter((w) => w.count >= 2 && w.avg !== null);
  if (populatedWds.length >= 3) {
    const bestWd = [...populatedWds].sort((a, b) => b.avg - a.avg)[0];
    const worstWd = [...populatedWds].sort((a, b) => a.avg - b.avg)[0];
    if (bestWd.avg - worstWd.avg >= 0.6) {
      insights.push({
        tone: 'neutral',
        text: `Dein stärkster Wochentag ist ${bestWd.full} (Ø ${formatNumberDE(bestWd.avg, 1)}), während ${worstWd.full} eher ruhiger ausfällt (Ø ${formatNumberDE(worstWd.avg, 1)}).`
      });
    }
  }

  if (factors.length > 0 && factors[0].delta >= 0.4) {
    insights.push({
      tone: 'positive',
      text: `An Tagen mit „${factors[0].tag}“ liegt deine Stimmung im Schnitt um +${formatNumberDE(factors[0].delta, 1)} Punkte über deinem Mittelwert.`
    });
  }
  const lowestFactor = factors[factors.length - 1];
  if (lowestFactor && lowestFactor.delta <= -0.5) {
    insights.push({
      tone: 'warm',
      text: `„${lowestFactor.tag}“ geht häufiger mit niedrigerer Stimmung einher (Ø ${formatNumberDE(lowestFactor.avg, 1)} bei ${lowestFactor.count} Tagen).`
    });
  }

  if (count >= 5) {
    const stabilityLabel = stdDev <= 1.2
      ? 'sehr ausgeglichen'
      : stdDev <= 2.1
        ? 'natürlich schwankend'
        : 'stark bewegt';
    insights.push({
      tone: 'neutral',
      text: `Deine Stimmung war in diesem Zeitraum ${stabilityLabel} (Streuung ±${formatNumberDE(stdDev, 1)}, Median ${formatNumberDE(median, 1)}).`
    });
  }

  return {
    entries,
    count,
    avg,
    median,
    stdDev,
    minEntry,
    maxEntry,
    deltaPrev,
    distribution,
    buckets: {
      low: Math.round((low / count) * 100),
      mid: Math.round((mid / count) * 100),
      high: Math.round((high / count) * 100)
    },
    weekdays,
    months,
    factors,
    insights
  };
}

function buildSmoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const tension = 0.18;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

let trendChartUid = 0;

export function renderTrendChart(
  container,
  entries,
  { showMovingAvg = true, onSelectDate, expanded = false, zoom = 1, rotated = false } = {}
) {
  if (!entries.length) {
    container.innerHTML = `<p class="chart-empty">Trage mindestens einen Tag ein, um deinen Verlauf zu sehen.</p>`;
    return;
  }

  trendChartUid += 1;
  const gradId = `moodAreaGrad-${trendChartUid}`;
  const safeZoom = Math.max(1, Math.min(4, Number(zoom) || 1));

  const measuredW = Math.round(container.clientWidth || 0);
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 760;
  const effectiveH = rotated ? vw : vh;
  const isCompactLandscape = expanded && (rotated || effectiveH < 520);
  const fallbackW = rotated ? Math.max(480, vh - 44) : 360;
  const baseWidth = expanded
    ? Math.max(292, Math.min(980, (measuredW || fallbackW) - 28))
    : 480;
  const width = Math.round(baseWidth * safeZoom);
  const panHintReserve = safeZoom > 1 ? 20 : 0;
  const height = expanded
    ? (isCompactLandscape
      ? Math.max(165, Math.min(320, Math.round(effectiveH - 166 - panHintReserve)))
      : Math.max(360, Math.min(500, Math.round(vh * 0.52))))
    : 256;
  const useStickyY = expanded;
  const pad = expanded
    ? { top: 20, right: 16, bottom: 36, left: 10 }
    : { top: 18, right: 16, bottom: 32, left: 32 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xFor = (idx) => {
    if (entries.length === 1) return pad.left + plotW / 2;
    return pad.left + (idx / (entries.length - 1)) * plotW;
  };
  const yFor = (score) => pad.top + ((10 - score) / 9) * plotH;

  const points = entries.map((e, i) => ({
    x: xFor(i),
    y: yFor(e.score),
    entry: e,
    mood: getMood(e.score)
  }));

  // 7-point trailing moving average
  const maPoints = entries.map((_, i) => {
    const start = Math.max(0, i - 6);
    const slice = entries.slice(start, i + 1);
    const ma = slice.reduce((a, b) => a + b.score, 0) / slice.length;
    return { x: xFor(i), y: yFor(ma) };
  });

  const linePath = buildSmoothPath(points);
  const areaPath = points.length > 1
    ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
    : '';
  const maPath = showMovingAvg && points.length >= 3 ? buildSmoothPath(maPoints) : '';

  // Y-axis guide lines: every level 1-10 in expanded view, compact ticks inline
  const yTicks = expanded ? [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] : [10, 8, 5, 2];
  const gridHtml = yTicks.map((t) => {
    const y = yFor(t).toFixed(1);
    const isMajor = !expanded || t === 10 || t === 5 || t === 1;
    const inlineLabel = useStickyY
      ? ''
      : `<text x="${pad.left - 9}" y="${Number(y) + 4}" text-anchor="end" class="chart-axis-label">${t}</text>`;
    return `
      <line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" class="chart-grid-line ${isMajor ? 'is-major' : ''}" />
      ${inlineLabel}
    `;
  }).join('');

  const stickyYHtml = useStickyY
    ? `<svg viewBox="0 0 28 ${height}" width="28" height="${height}" class="trend-y-rail" aria-hidden="true">
        ${yTicks.map((t) => `<text x="22" y="${(yFor(t) + 4).toFixed(1)}" text-anchor="end" class="chart-axis-label is-lg">${t}</text>`).join('')}
      </svg>`
    : '';

  // X-axis labels with guaranteed pixel clearance so dates never collide
  const minLabelGap = expanded ? 76 : 74;
  const maxLabels = Math.max(2, Math.floor(plotW / minLabelGap) + 1);
  const chosenIndices = [0];
  if (entries.length > 1) {
    const lastIdx = entries.length - 1;
    const lastX = xFor(lastIdx);
    const stepCount = Math.min(lastIdx, Math.max(1, maxLabels - 1));
    let prevX = xFor(0);
    for (let s = 1; s < stepCount; s += 1) {
      const idx = Math.round((s / stepCount) * lastIdx);
      const px = xFor(idx);
      if (idx > 0 && idx < lastIdx && px - prevX >= minLabelGap * 0.85 && lastX - px >= minLabelGap * 0.85) {
        chosenIndices.push(idx);
        prevX = px;
      }
    }
    chosenIndices.push(lastIdx);
  }
  const xLabelsHtml = chosenIndices.map((idx) => {
    const anchor = idx === 0 ? 'start' : idx === entries.length - 1 ? 'end' : 'middle';
    return `<text x="${xFor(idx).toFixed(1)}" y="${height - 10}" text-anchor="${anchor}" class="chart-axis-label ${expanded ? 'is-lg' : ''}">${formatShortDateDE(entries[idx].date)}</text>`;
  }).join('');

  const dotRadius = expanded
    ? (entries.length / safeZoom > 45 ? 4 : 5.4)
    : (entries.length > 35 ? 3 : entries.length > 16 ? 4 : 5);
  const strokeWidth = expanded ? 2.8 : 2.4;

  const dotsHtml = points.map((p, i) => `
    <circle
      cx="${p.x.toFixed(1)}"
      cy="${p.y.toFixed(1)}"
      r="${dotRadius}"
      fill="${p.mood.color}"
      stroke="var(--surface-card)"
      stroke-width="${expanded ? 2.1 : 1.8}"
      class="chart-dot"
      data-index="${i}"
    />
  `).join('');

  const svgStyle = expanded
    ? (safeZoom > 1 ? `style="width:${width}px;height:${height}px"` : `style="width:100%;height:${height}px"`)
    : '';

  container.innerHTML = `
    <div class="trend-chart-wrap ${expanded ? 'is-expanded' : ''}">
      <div class="chart-tooltip" aria-live="polite" hidden></div>
      <div class="trend-plot-row">
        ${stickyYHtml}
        <div class="trend-scroll ${expanded && safeZoom > 1 ? 'is-zoomed' : ''}">
          <svg viewBox="0 0 ${width} ${height}" ${svgStyle} class="trend-svg ${expanded ? 'is-expanded' : ''}" role="img" aria-label="Stimmungsverlauf über den ausgewählten Zeitraum">
            <defs>
              <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#4C9A77" stop-opacity="0.28"/>
                <stop offset="55%" stop-color="#D8A647" stop-opacity="0.11"/>
                <stop offset="100%" stop-color="#CC6646" stop-opacity="0.01"/>
              </linearGradient>
            </defs>
            ${gridHtml}
            ${xLabelsHtml}
            ${areaPath ? `<path d="${areaPath}" fill="url(#${gradId})" />` : ''}
            <path d="${linePath}" fill="none" stroke="var(--chart-line)" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" />
            ${maPath ? `<path d="${maPath}" fill="none" stroke="var(--accent-warm)" stroke-width="${expanded ? 2.4 : 2}" stroke-dasharray="6 4" stroke-linecap="round" opacity="0.92" />` : ''}
            <line x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" class="chart-crosshair" hidden />
            ${dotsHtml}
            <rect x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" class="chart-hit-area" />
          </svg>
        </div>
      </div>
      ${expanded && safeZoom > 1 ? '<p class="zoom-pan-hint">Nach links oder rechts wischen, um den gesamten Verlauf zu erkunden</p>' : ''}
    </div>
  `;

  const svg = container.querySelector('.trend-svg');
  const scrollWrap = container.querySelector('.trend-scroll');
  const tooltip = container.querySelector('.chart-tooltip');
  const crosshair = container.querySelector('.chart-crosshair');
  const dots = [...container.querySelectorAll('.chart-dot')];
  const noteLimit = expanded ? 180 : 68;

  const showPoint = (idx) => {
    const p = points[idx];
    if (!p) return;
    crosshair.setAttribute('x1', p.x.toFixed(1));
    crosshair.setAttribute('x2', p.x.toFixed(1));
    crosshair.hidden = false;

    dots.forEach((d, i) => {
      d.setAttribute('r', i === idx ? String(dotRadius + 2.5) : String(dotRadius));
    });

    const tagsStr = (p.entry.tags || []).length
      ? `<span class="tt-tags">${p.entry.tags.slice(0, expanded ? 6 : 3).map((t) => escapeHtml(t)).join(' · ')}</span>`
      : '';
    const noteStr = p.entry.note
      ? `<span class="tt-note">„${escapeHtml(p.entry.note.slice(0, noteLimit))}${p.entry.note.length > noteLimit ? '…' : ''}“</span>`
      : '';

    tooltip.innerHTML = `
      <div class="tt-top">
        <span class="tt-badge" style="background:${p.mood.color};color:${p.mood.textOnColor}">${p.entry.score}/10</span>
        <strong>${formatLongDateDE(p.entry.date)}</strong>
        <span class="tt-mood-label">${p.mood.label}</span>
        ${onSelectDate ? `<button type="button" class="text-btn tt-edit-btn" data-edit-date="${p.entry.date}">Bearbeiten</button>` : ''}
      </div>
      ${tagsStr}${noteStr}
    `;
    const editBtn = tooltip.querySelector('.tt-edit-btn');
    if (editBtn && onSelectDate) {
      editBtn.addEventListener('click', () => onSelectDate(p.entry.date));
    }
    tooltip.hidden = false;
  };

  const findNearest = (ev) => {
    const rect = svg.getBoundingClientRect();
    const relX = rotated
      ? ((ev.clientY - rect.top) / rect.height) * width
      : ((ev.clientX - rect.left) / rect.width) * width;
    let bestIdx = 0;
    let bestDist = Infinity;
    points.forEach((p, i) => {
      const dist = Math.abs(p.x - relX);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    return bestIdx;
  };

  svg.addEventListener('pointermove', (ev) => {
    if (ev.pointerType === 'mouse') {
      showPoint(findNearest(ev));
    }
  });
  svg.addEventListener('pointerdown', (ev) => {
    showPoint(findNearest(ev));
  });
  svg.addEventListener('pointerleave', () => {
    crosshair.hidden = true;
    dots.forEach((d) => d.setAttribute('r', String(dotRadius)));
  });

  // Scroll to most recent entries when zoomed in
  if (expanded && safeZoom > 1 && scrollWrap) {
    requestAnimationFrame(() => {
      scrollWrap.scrollLeft = scrollWrap.scrollWidth;
    });
  }

  // Pre-highlight the most recent entry in tooltip so mobile users immediately see rich detail
  showPoint(points.length - 1);
  crosshair.hidden = true;
  dots.forEach((d) => d.setAttribute('r', String(dotRadius)));
}

export function renderDistributionChart(container, distribution, buckets) {
  const maxCount = Math.max(1, ...distribution.map((d) => d.count));
  const bars = distribution.map((d) => {
    const mood = MOODS[d.score];
    const hPct = d.count ? Math.max(8, Math.round((d.count / maxCount) * 100)) : 0;
    return `
      <div class="dist-col" title="Stimmung ${d.score} (${mood.label}): ${d.count} Tage">
        <span class="dist-count">${d.count || ''}</span>
        <div class="dist-track">
          <div class="dist-bar" style="height:${hPct}%;background:${mood.color}"></div>
        </div>
        <span class="dist-score">${d.score}</span>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="dist-grid">${bars}</div>
    <div class="ratio-bar-wrap" aria-label="Stimmungsanteile">
      <div class="ratio-bar">
        ${buckets.low ? `<div class="ratio-seg" style="width:${buckets.low}%;background:${MOODS[2].color}"></div>` : ''}
        ${buckets.mid ? `<div class="ratio-seg" style="width:${buckets.mid}%;background:${MOODS[5].color}"></div>` : ''}
        ${buckets.high ? `<div class="ratio-seg" style="width:${buckets.high}%;background:${MOODS[8].color}"></div>` : ''}
      </div>
      <div class="ratio-legend">
        <span><i style="background:${MOODS[2].color}"></i> Tief (1–3): <strong>${buckets.low}%</strong></span>
        <span><i style="background:${MOODS[5].color}"></i> Mittel (4–6): <strong>${buckets.mid}%</strong></span>
        <span><i style="background:${MOODS[8].color}"></i> Hoch (7–10): <strong>${buckets.high}%</strong></span>
      </div>
    </div>
  `;
}

export function renderWeekdayChart(container, weekdays) {
  const populated = weekdays.filter((w) => w.avg !== null);
  if (!populated.length) {
    container.innerHTML = `<p class="chart-empty">Noch keine Wochentagsdaten vorhanden.</p>`;
    return;
  }
  const bestVal = Math.max(...populated.map((w) => w.avg));

  container.innerHTML = `
    <div class="weekday-bars">
      ${weekdays.map((w) => {
        const has = w.avg !== null;
        const pct = has ? Math.max(12, Math.round((w.avg / 10) * 100)) : 0;
        const mood = has ? getMood(w.avg) : null;
        const isBest = has && Math.abs(w.avg - bestVal) < 0.01 && populated.length > 1;
        return `
          <div class="wd-col ${isBest ? 'is-best' : ''}">
            <span class="wd-val">${has ? formatNumberDE(w.avg, 1) : '–'}</span>
            <div class="wd-track">
              <div class="wd-bar" style="height:${pct}%;background:${has ? mood.color : 'transparent'}"></div>
            </div>
            <span class="wd-label">${w.label}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function renderMonthlyChart(container, months) {
  if (!months.length) {
    container.innerHTML = `<p class="chart-empty">Noch keine Monatsdaten vorhanden.</p>`;
    return;
  }
  container.innerHTML = `
    <div class="month-bars">
      ${months.map((m) => {
        const mood = getMood(m.avg);
        const pct = Math.max(14, Math.round((m.avg / 10) * 100));
        return `
          <div class="mo-col" title="${m.label} ${m.year}: Ø ${formatNumberDE(m.avg, 1)} (${m.count} Einträge)">
            <span class="mo-val">${formatNumberDE(m.avg, 1)}</span>
            <div class="mo-track">
              <div class="mo-bar" style="height:${pct}%;background:${mood.color}"></div>
            </div>
            <span class="mo-label">${m.label}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function renderFactorsChart(container, factors) {
  if (!factors.length) {
    container.innerHTML = `<p class="chart-empty">Markiere bei deinen Einträgen Einflussfaktoren (mind. 2× pro Faktor), um zu sehen, was dir besonders guttut.</p>`;
    return;
  }
  const maxAbs = Math.max(1.5, ...factors.map((f) => Math.abs(f.delta)));
  container.innerHTML = `
    <div class="factor-list">
      ${factors.slice(0, 8).map((f) => {
        const mood = getMood(f.avg);
        const sign = f.delta >= 0 ? '+' : '';
        const barW = Math.min(100, Math.round((Math.abs(f.delta) / maxAbs) * 100));
        const posClass = f.delta >= 0 ? 'is-pos' : 'is-neg';
        return `
          <div class="factor-row">
            <div class="factor-head">
              <span class="factor-name">${escapeHtml(f.tag)} <small>(${f.count}×)</small></span>
              <span class="factor-metrics">
                <span class="factor-avg" style="color:${mood.color}">Ø ${formatNumberDE(f.avg, 1)}</span>
                <span class="factor-delta ${posClass}">${sign}${formatNumberDE(f.delta, 1)}</span>
              </span>
            </div>
            <div class="factor-bar-bg">
              <div class="factor-bar-fill ${posClass}" style="width:${Math.max(6, barW)}%"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
