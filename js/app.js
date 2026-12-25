import {
  MOODS,
  MONTHS_DE,
  MONTHS_SHORT_DE,
  WEEKDAYS_SHORT_DE,
  addDays,
  formatLongDateDE,
  formatNumberDE,
  formatShortDateDE,
  getGreetingDE,
  getMood,
  getMoodSvg,
  getWeekdayMondayIndex,
  parseDateKey,
  toDateKey
} from './moods.js';
import {
  addCustomTag,
  calculateStreaks,
  clearAllData,
  clearDemoData,
  deleteEntry,
  exportCsv,
  exportJsonBackup,
  generateDemoData,
  getAllTags,
  getSortedEntries,
  hasDemoEntries,
  importJsonBackup,
  loadState,
  saveState,
  upsertEntry
} from './storage.js';
import {
  computeAnalytics,
  renderDistributionChart,
  renderFactorsChart,
  renderMonthlyChart,
  renderTrendChart,
  renderWeekdayChart
} from './charts.js';
import {
  buildDailyCalendarIcs,
  getNotificationSupport,
  isReminderOverdueToday,
  requestNotificationPermission,
  scheduleInAppReminder,
  showMoodNotification
} from './notifications.js';

const state = loadState();
const todayKey = toDateKey();
const nowDate = new Date();

let activeTab = 'today';
let calendarMode = 'month';
let viewMonth = { year: nowDate.getFullYear(), month: nowDate.getMonth() };
let viewYear = nowDate.getFullYear();
let analyticsRange = '30d';
let showMovingAvg = true;
let chartZoom = 1;
let chartModalOpen = false;
let chartRotated = false;

// Today draft
const existingToday = state.entries[todayKey];
const todayDraft = {
  score: existingToday ? existingToday.score : 7,
  tags: existingToday ? [...existingToday.tags] : [],
  note: existingToday ? existingToday.note : ''
};

// Bottom-sheet edit draft
let sheetDraft = {
  date: todayKey,
  score: 7,
  tags: [],
  note: ''
};

let deferredInstallPrompt = null;
let toastTimer = null;

// DOM refs
const el = {
  headerDateLabel: document.getElementById('headerDateLabel'),
  headerTitle: document.getElementById('headerTitle'),
  streakCount: document.getElementById('streakCount'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  themeIcon: document.getElementById('themeIcon'),
  demoBanner: document.getElementById('demoBanner'),
  clearDemoBtn: document.getElementById('clearDemoBtn'),
  overdueBanner: document.getElementById('overdueBanner'),
  overdueJumpBtn: document.getElementById('overdueJumpBtn'),
  views: {
    today: document.getElementById('view-today'),
    calendar: document.getElementById('view-calendar'),
    analytics: document.getElementById('view-analytics'),
    settings: document.getElementById('view-settings')
  },
  navItems: [...document.querySelectorAll('.nav-item')],
  // Today
  todayMoodOrb: document.getElementById('todayMoodOrb'),
  todayMoodGlyph: document.getElementById('todayMoodGlyph'),
  todayScoreBig: document.getElementById('todayScoreBig'),
  todaySavedBadge: document.getElementById('todaySavedBadge'),
  todayMoodLabel: document.getElementById('todayMoodLabel'),
  todayMoodHint: document.getElementById('todayMoodHint'),
  todayScaleGrid: document.getElementById('todayScaleGrid'),
  todayRange: document.getElementById('todayRange'),
  todayTagCloud: document.getElementById('todayTagCloud'),
  addTagToggleBtn: document.getElementById('addTagToggleBtn'),
  customTagForm: document.getElementById('customTagForm'),
  customTagInput: document.getElementById('customTagInput'),
  todayNote: document.getElementById('todayNote'),
  saveTodayBtn: document.getElementById('saveTodayBtn'),
  saveTodayBtnText: document.getElementById('saveTodayBtnText'),
  recentWeekStrip: document.getElementById('recentWeekStrip'),
  emptyDemoCard: document.getElementById('emptyDemoCard'),
  loadDemoBtn: document.getElementById('loadDemoBtn'),
  // Calendar
  calModeBtns: [...document.querySelectorAll('[data-cal-mode]')],
  calMonthPane: document.getElementById('calMonthPane'),
  calYearPane: document.getElementById('calYearPane'),
  prevMonthBtn: document.getElementById('prevMonthBtn'),
  nextMonthBtn: document.getElementById('nextMonthBtn'),
  jumpTodayMonthBtn: document.getElementById('jumpTodayMonthBtn'),
  calMonthTitle: document.getElementById('calMonthTitle'),
  calMonthGrid: document.getElementById('calMonthGrid'),
  calMonthSummary: document.getElementById('calMonthSummary'),
  moodLegendScale: document.getElementById('moodLegendScale'),
  prevYearBtn: document.getElementById('prevYearBtn'),
  nextYearBtn: document.getElementById('nextYearBtn'),
  calYearTitle: document.getElementById('calYearTitle'),
  yearPixelsGrid: document.getElementById('yearPixelsGrid'),
  // Analytics
  rangePills: [...document.querySelectorAll('[data-range]')],
  analyticsEmptyCard: document.getElementById('analyticsEmptyCard'),
  analyticsLoadDemoBtn: document.getElementById('analyticsLoadDemoBtn'),
  analyticsContent: document.getElementById('analyticsContent'),
  analyticsKpiGrid: document.getElementById('analyticsKpiGrid'),
  insightsCard: document.getElementById('insightsCard'),
  insightsList: document.getElementById('insightsList'),
  toggleMovingAvg: document.getElementById('toggleMovingAvg'),
  expandTrendBtn: document.getElementById('expandTrendBtn'),
  landscapeTrendBtn: document.getElementById('landscapeTrendBtn'),
  trendChartContainer: document.getElementById('trendChartContainer'),
  distributionChartContainer: document.getElementById('distributionChartContainer'),
  weekdayChartContainer: document.getElementById('weekdayChartContainer'),
  monthlyChartContainer: document.getElementById('monthlyChartContainer'),
  factorsChartContainer: document.getElementById('factorsChartContainer'),
  // Expanded Chart Modal
  chartModalBackdrop: document.getElementById('chartModalBackdrop'),
  chartModal: document.getElementById('chartModal'),
  rotateChartBtn: document.getElementById('rotateChartBtn'),
  rotateChartBtnText: document.getElementById('rotateChartBtnText'),
  closeChartModalBtn: document.getElementById('closeChartModalBtn'),
  chartModalMeta: document.getElementById('chartModalMeta'),
  modalRangePills: [...document.querySelectorAll('[data-modal-range]')],
  zoomBtns: [...document.querySelectorAll('[data-zoom]')],
  modalToggleMovingAvg: document.getElementById('modalToggleMovingAvg'),
  expandedTrendChartContainer: document.getElementById('expandedTrendChartContainer'),
  // Settings
  reminderEnabledToggle: document.getElementById('reminderEnabledToggle'),
  reminderTimeInput: document.getElementById('reminderTimeInput'),
  notifStatusBox: document.getElementById('notifStatusBox'),
  enablePushBtn: document.getElementById('enablePushBtn'),
  testNotifBtn: document.getElementById('testNotifBtn'),
  downloadIcsBtn: document.getElementById('downloadIcsBtn'),
  installPwaBtn: document.getElementById('installPwaBtn'),
  themeBtns: [...document.querySelectorAll('[data-theme]')],
  exportJsonBtn: document.getElementById('exportJsonBtn'),
  exportCsvBtn: document.getElementById('exportCsvBtn'),
  importJsonBtn: document.getElementById('importJsonBtn'),
  importFileInput: document.getElementById('importFileInput'),
  settingsDemoBtn: document.getElementById('settingsDemoBtn'),
  clearAllBtn: document.getElementById('clearAllBtn'),
  // Sheet
  daySheetBackdrop: document.getElementById('daySheetBackdrop'),
  closeSheetBtn: document.getElementById('closeSheetBtn'),
  sheetDateTitle: document.getElementById('sheetDateTitle'),
  sheetScorePill: document.getElementById('sheetScorePill'),
  sheetMoodLabel: document.getElementById('sheetMoodLabel'),
  sheetMoodHint: document.getElementById('sheetMoodHint'),
  sheetScaleGrid: document.getElementById('sheetScaleGrid'),
  sheetTagCloud: document.getElementById('sheetTagCloud'),
  sheetNote: document.getElementById('sheetNote'),
  deleteSheetBtn: document.getElementById('deleteSheetBtn'),
  saveSheetBtn: document.getElementById('saveSheetBtn'),
  toast: document.getElementById('toast')
};

/* ---------- Theme ---------- */
const mediaDark = window.matchMedia('(prefers-color-scheme: dark)');

function resolveEffectiveTheme() {
  if (state.settings.theme === 'dark') return 'dark';
  if (state.settings.theme === 'light') return 'light';
  return mediaDark.matches ? 'dark' : 'light';
}

function applyTheme() {
  const eff = resolveEffectiveTheme();
  document.documentElement.setAttribute('data-theme', eff);
  el.themeBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.theme === state.settings.theme));
  el.themeIcon.innerHTML = eff === 'dark'
    ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'
    : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>';
}

mediaDark.addEventListener('change', () => {
  if (state.settings.theme === 'system') applyTheme();
});

/* ---------- Toast & Haptics ---------- */
function vibrate(ms = 10) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2600);
}

/* ---------- Navigation ---------- */
function switchTab(tab) {
  activeTab = tab;
  Object.entries(el.views).forEach(([k, node]) => {
    const active = k === tab;
    node.hidden = !active;
    node.classList.toggle('is-active', active);
  });
  el.navItems.forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });

  renderHeader();
  if (tab === 'today') renderToday();
  if (tab === 'calendar') renderCalendar();
  if (tab === 'analytics') renderAnalytics();
  if (tab === 'settings') renderSettings();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderHeader() {
  const streaks = calculateStreaks(state.entries);
  el.streakCount.textContent = String(streaks.current);
  el.demoBanner.hidden = !hasDemoEntries(state);
  el.overdueBanner.hidden = !isReminderOverdueToday(state) || activeTab === 'today';

  if (activeTab === 'today') {
    el.headerDateLabel.textContent = formatLongDateDE(todayKey);
    el.headerTitle.textContent = getGreetingDE();
  } else if (activeTab === 'calendar') {
    el.headerDateLabel.textContent = 'Übersicht';
    el.headerTitle.textContent = 'Stimmungskalender';
  } else if (activeTab === 'analytics') {
    el.headerDateLabel.textContent = 'Verlauf & Muster';
    el.headerTitle.textContent = 'Deine Analyse';
  } else {
    el.headerDateLabel.textContent = 'App & Wecker';
    el.headerTitle.textContent = 'Erinnerungen';
  }
}

/* ---------- Today View ---------- */
function renderScaleButtons(container, selectedScore, onSelect) {
  container.innerHTML = Array.from({ length: 10 }, (_, idx) => {
    const score = idx + 1;
    const mood = MOODS[score];
    const isSel = score === selectedScore;
    const style = isSel ? `background:${mood.color};color:${mood.textOnColor}` : '';
    return `<button type="button" class="scale-btn ${isSel ? 'is-selected' : ''}" data-score="${score}" role="radio" aria-checked="${isSel}" style="${style}">${score}</button>`;
  }).join('');

  container.querySelectorAll('.scale-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      vibrate(8);
      onSelect(Number(btn.dataset.score));
    });
  });
}

function renderTagChips(container, selectedTags, onToggle) {
  const allTags = getAllTags(state);
  container.innerHTML = allTags.map((tag) => {
    const isSel = selectedTags.includes(tag);
    return `<button type="button" class="tag-chip ${isSel ? 'is-selected' : ''}" data-tag="${escapeAttr(tag)}" aria-pressed="${isSel}">${escapeHtml(tag)}</button>`;
  }).join('');

  container.querySelectorAll('.tag-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      vibrate(6);
      onToggle(btn.dataset.tag);
    });
  });
}

function updateTodayHero(animate = false) {
  const mood = getMood(todayDraft.score);
  document.documentElement.style.setProperty('--active-mood', mood.color);
  el.todayMoodOrb.style.background = mood.color;
  el.todayMoodOrb.style.color = mood.textOnColor;
  el.todayMoodGlyph.innerHTML = getMoodSvg(mood.score, 34);
  el.todayScoreBig.textContent = `${mood.score}/10`;
  el.todayMoodLabel.textContent = mood.label;
  el.todayMoodHint.textContent = mood.hint;
  el.todayRange.value = String(mood.score);

  if (animate) {
    el.todayMoodOrb.classList.remove('pop');
    void el.todayMoodOrb.offsetWidth;
    el.todayMoodOrb.classList.add('pop');
    setTimeout(() => el.todayMoodOrb.classList.remove('pop'), 180);
  }

  const saved = Boolean(state.entries[todayKey]);
  el.todaySavedBadge.textContent = saved ? 'Heute gespeichert' : 'Noch nicht eingetragen';
  el.todaySavedBadge.classList.toggle('is-saved', saved);
  el.saveTodayBtnText.textContent = saved ? 'Heutigen Eintrag aktualisieren' : 'Heutige Stimmung speichern';
}

function renderRecentWeek() {
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    days.push(addDays(todayKey, -i));
  }

  el.recentWeekStrip.innerHTML = days.map((key) => {
    const d = parseDateKey(key);
    const wd = WEEKDAYS_SHORT_DE[getWeekdayMondayIndex(d)];
    const entry = state.entries[key];
    const mood = entry ? getMood(entry.score) : null;
    const isToday = key === todayKey;
    const dotStyle = mood ? `background:${mood.color};color:${mood.textOnColor}` : '';
    return `
      <button type="button" class="week-day-btn ${isToday ? 'is-today' : ''}" data-date="${key}" aria-label="${formatLongDateDE(key)}: ${entry ? `Stimmung ${entry.score}` : 'Kein Eintrag'}">
        <span class="week-wd">${wd}</span>
        <span class="week-dot ${entry ? 'has-entry' : ''}" style="${dotStyle}">${entry ? entry.score : '+'}</span>
        <span class="week-num">${d.getDate()}.</span>
      </button>
    `;
  }).join('');

  el.recentWeekStrip.querySelectorAll('.week-day-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.date;
      if (target === todayKey) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        openDaySheet(target);
      }
    });
  });
}

function renderToday() {
  updateTodayHero(false);
  renderTodayScaleOnly();
  renderTodayTagsOnly();
  el.todayNote.value = todayDraft.note;
  renderRecentWeek();
  el.emptyDemoCard.hidden = Object.keys(state.entries).length > 0;
}

function renderTodayScaleOnly() {
  renderScaleButtons(el.todayScaleGrid, todayDraft.score, (score) => {
    todayDraft.score = score;
    updateTodayHero(true);
    renderTodayScaleOnly();
  });
}

function renderTodayTagsOnly() {
  renderTagChips(el.todayTagCloud, todayDraft.tags, (tag) => {
    if (todayDraft.tags.includes(tag)) {
      todayDraft.tags = todayDraft.tags.filter((t) => t !== tag);
    } else {
      todayDraft.tags = [...todayDraft.tags, tag];
    }
    renderTodayTagsOnly();
  });
}

/* ---------- Calendar View ---------- */
function renderLegend() {
  el.moodLegendScale.innerHTML = Array.from({ length: 10 }, (_, idx) => {
    const m = MOODS[idx + 1];
    return `<span class="legend-swatch" style="background:${m.color};color:${m.textOnColor}" title="${m.score} – ${m.label}">${m.score}</span>`;
  }).join('');
}

function renderMonthCalendar() {
  const { year, month } = viewMonth;
  el.calMonthTitle.textContent = `${MONTHS_DE[month]} ${year}`;

  const firstDay = new Date(year, month, 1, 12, 0, 0);
  const offset = getWeekdayMondayIndex(firstDay);
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < offset; i += 1) {
    cells.push('<div class="cal-cell is-empty" aria-hidden="true"></div>');
  }

  const monthEntries = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const entry = state.entries[dateKey];
    const isFuture = dateKey > todayKey;
    const isToday = dateKey === todayKey;
    if (entry) monthEntries.push(entry);

    const mood = entry ? getMood(entry.score) : null;
    const style = mood ? `background:${mood.color};color:${mood.textOnColor}` : '';
    const classes = [
      'cal-cell',
      entry ? 'has-entry' : '',
      isToday ? 'is-today' : '',
      isFuture ? 'is-future' : ''
    ].filter(Boolean).join(' ');

    cells.push(`
      <button type="button" class="${classes}" data-date="${dateKey}" ${isFuture ? 'disabled' : ''} style="${style}" aria-label="${formatLongDateDE(dateKey)}${entry ? `, Stimmung ${entry.score} von 10` : ', kein Eintrag'}">
        <span class="cal-day-num">${day}</span>
        ${entry ? `<span class="cal-day-score">${entry.score}</span>` : ''}
        ${entry && entry.note ? '<span class="cal-note-dot" aria-hidden="true"></span>' : ''}
      </button>
    `);
  }

  el.calMonthGrid.innerHTML = cells.join('');
  el.calMonthGrid.querySelectorAll('.cal-cell[data-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!btn.disabled) openDaySheet(btn.dataset.date);
    });
  });

  if (monthEntries.length) {
    const avg = monthEntries.reduce((a, b) => a + b.score, 0) / monthEntries.length;
    const best = [...monthEntries].sort((a, b) => b.score - a.score)[0];
    el.calMonthSummary.innerHTML = `
      <div class="ms-item">
        <span class="ms-val">${formatNumberDE(avg, 1)}</span>
        <span class="ms-lbl">Monats-Ø</span>
      </div>
      <div class="ms-item">
        <span class="ms-val">${monthEntries.length}/${daysInMonth}</span>
        <span class="ms-lbl">Eingetragen</span>
      </div>
      <div class="ms-item">
        <span class="ms-val">${best.score}/10</span>
        <span class="ms-lbl">Bestwert (${parseDateKey(best.date).getDate()}.)</span>
      </div>
    `;
  } else {
    el.calMonthSummary.innerHTML = `
      <div class="ms-item"><span class="ms-val">–</span><span class="ms-lbl">Monats-Ø</span></div>
      <div class="ms-item"><span class="ms-val">0/${daysInMonth}</span><span class="ms-lbl">Eingetragen</span></div>
      <div class="ms-item"><span class="ms-val">–</span><span class="ms-lbl">Bestwert</span></div>
    `;
  }
}

function renderYearPixels() {
  el.calYearTitle.textContent = String(viewYear);
  const parts = ['<span class="yp-hdr"></span>'];
  MONTHS_SHORT_DE.forEach((m) => parts.push(`<span class="yp-hdr">${m[0]}</span>`));

  for (let day = 1; day <= 31; day += 1) {
    parts.push(`<span class="yp-day-lbl">${day % 5 === 0 || day === 1 ? day : ''}</span>`);
    for (let month = 0; month < 12; month += 1) {
      const daysInMo = new Date(viewYear, month + 1, 0).getDate();
      if (day > daysInMo) {
        parts.push('<span class="yp-cell is-invalid" aria-hidden="true"></span>');
        continue;
      }
      const key = `${viewYear}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isFuture = key > todayKey;
      const entry = state.entries[key];
      const mood = entry ? getMood(entry.score) : null;
      const style = mood ? `background:${mood.color}` : '';
      parts.push(`
        <button
          type="button"
          class="yp-cell ${isFuture ? 'is-future' : ''}"
          data-date="${key}"
          style="${style}"
          ${isFuture ? 'disabled' : ''}
          title="${formatLongDateDE(key)}${entry ? `: ${entry.score}/10 (${mood.label})` : ''}"
          aria-label="${formatLongDateDE(key)}${entry ? `, Stimmung ${entry.score}` : ''}"
        ></button>
      `);
    }
  }

  el.yearPixelsGrid.innerHTML = parts.join('');
  el.yearPixelsGrid.querySelectorAll('.yp-cell[data-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!btn.disabled) openDaySheet(btn.dataset.date);
    });
  });
}

function renderCalendar() {
  el.calModeBtns.forEach((b) => {
    const active = b.dataset.calMode === calendarMode;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-selected', String(active));
  });
  el.calMonthPane.hidden = calendarMode !== 'month';
  el.calYearPane.hidden = calendarMode !== 'year';
  renderLegend();
  if (calendarMode === 'month') renderMonthCalendar();
  else renderYearPixels();
}

/* ---------- Analytics View ---------- */
function renderAnalytics() {
  el.rangePills.forEach((p) => p.classList.toggle('is-active', p.dataset.range === analyticsRange));

  const allEntries = getSortedEntries(state);
  const data = computeAnalytics(allEntries, analyticsRange);
  const streaks = calculateStreaks(state.entries);

  if (data.count === 0) {
    el.analyticsEmptyCard.hidden = false;
    el.analyticsContent.hidden = true;
    return;
  }

  el.analyticsEmptyCard.hidden = true;
  el.analyticsContent.hidden = false;

  const avgMood = getMood(data.avg);
  let deltaBadge = '';
  if (data.deltaPrev !== null) {
    const sign = data.deltaPrev >= 0 ? '+' : '';
    const cls = data.deltaPrev >= 0 ? 'is-pos' : 'is-neg';
    deltaBadge = `<span class="kpi-delta ${cls}">${sign}${formatNumberDE(data.deltaPrev, 1)}</span>`;
  }

  el.analyticsKpiGrid.innerHTML = `
    <div class="kpi-card">
      <span class="kpi-label">Durchschnitt</span>
      <div class="kpi-value-row">
        <span class="kpi-value" style="color:${avgMood.color}">${formatNumberDE(data.avg, 1)}</span>
        ${deltaBadge}
      </div>
      <span class="kpi-sub">${avgMood.label} · Median ${formatNumberDE(data.median, 1)}</span>
    </div>
    <div class="kpi-card">
      <span class="kpi-label">Einträge & Serie</span>
      <div class="kpi-value-row">
        <span class="kpi-value">${data.count}</span>
      </div>
      <span class="kpi-sub">Rekord: ${streaks.longest} ${streaks.longest === 1 ? 'Tag' : 'Tage'} in Folge</span>
    </div>
    <div class="kpi-card">
      <span class="kpi-label">Hoch & Tief</span>
      <div class="kpi-value-row">
        <span class="kpi-value">${data.maxEntry.score} <small class="muted">/ ${data.minEntry.score}</small></span>
      </div>
      <span class="kpi-sub">Top am ${formatShortDateDE(data.maxEntry.date)}</span>
    </div>
    <div class="kpi-card">
      <span class="kpi-label">Schwankung</span>
      <div class="kpi-value-row">
        <span class="kpi-value">±${formatNumberDE(data.stdDev, 1)}</span>
      </div>
      <span class="kpi-sub">${data.stdDev <= 1.3 ? 'Sehr stabil' : data.stdDev <= 2.1 ? 'Ausgewogen' : 'Lebhaft bewegt'}</span>
    </div>
  `;

  if (data.insights.length) {
    el.insightsCard.hidden = false;
    el.insightsList.innerHTML = data.insights.map((ins) => `
      <li class="insight-item">
        <span class="insight-dot ${ins.tone === 'warm' ? 'is-warm' : ''}" aria-hidden="true"></span>
        <span>${escapeHtml(ins.text)}</span>
      </li>
    `).join('');
  } else {
    el.insightsCard.hidden = true;
  }

  renderTrendChart(el.trendChartContainer, data.entries, {
    showMovingAvg,
    onSelectDate: (dateKey) => openDaySheet(dateKey)
  });
  renderDistributionChart(el.distributionChartContainer, data.distribution, data.buckets);
  renderWeekdayChart(el.weekdayChartContainer, data.weekdays);
  renderMonthlyChart(el.monthlyChartContainer, data.months);
  renderFactorsChart(el.factorsChartContainer, data.factors);

  if (chartModalOpen) {
    renderExpandedChart();
  }
}

function syncChartRotationUI() {
  const isNativeLandscape = window.innerWidth > window.innerHeight;
  if (isNativeLandscape && chartRotated) {
    chartRotated = false;
  }
  el.chartModal.classList.toggle('is-rotated', chartRotated);
  el.rotateChartBtn.hidden = isNativeLandscape;
  el.rotateChartBtnText.textContent = chartRotated ? 'Hochformat' : 'Querformat';
  el.rotateChartBtn.setAttribute('aria-pressed', String(chartRotated));
}

function renderExpandedChart() {
  syncChartRotationUI();
  const allEntries = getSortedEntries(state);
  const data = computeAnalytics(allEntries, analyticsRange);
  el.modalRangePills.forEach((p) => p.classList.toggle('is-active', p.dataset.modalRange === analyticsRange));
  el.zoomBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.zoom) === chartZoom));
  el.modalToggleMovingAvg.checked = showMovingAvg;

  if (data.count) {
    el.chartModalMeta.textContent = `${data.count} ${data.count === 1 ? 'Tag' : 'Tage'} · Ø ${formatNumberDE(data.avg, 1)} · Skala 1–10`;
  } else {
    el.chartModalMeta.textContent = 'Keine Einträge in diesem Zeitraum';
  }

  renderTrendChart(el.expandedTrendChartContainer, data.entries, {
    showMovingAvg,
    expanded: true,
    zoom: chartZoom,
    rotated: chartRotated,
    onSelectDate: (dateKey) => openDaySheet(dateKey)
  });
}

function openChartModal({ rotated = false } = {}) {
  chartModalOpen = true;
  chartRotated = Boolean(rotated) && window.innerHeight >= window.innerWidth;
  el.chartModalBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';
  // Render after layout applies rotated modal box dimensions so container.clientWidth is exact
  syncChartRotationUI();
  requestAnimationFrame(() => renderExpandedChart());
}

function closeChartModal() {
  chartModalOpen = false;
  chartRotated = false;
  el.chartModal.classList.remove('is-rotated');
  el.chartModalBackdrop.hidden = true;
  if (el.daySheetBackdrop.hidden) {
    document.body.style.overflow = '';
  }
}

/* ---------- Settings & Reminders View ---------- */
function renderSettings() {
  el.reminderEnabledToggle.checked = Boolean(state.settings.reminderEnabled);
  el.reminderTimeInput.value = state.settings.reminderTime || '20:30';
  el.installPwaBtn.hidden = !deferredInstallPrompt;

  const { supported, permission, isStandalone, isIOS } = getNotificationSupport();
  if (!supported) {
    el.notifStatusBox.innerHTML = `<strong>Hinweis:</strong> Dieser Browser unterstützt keine direkten Web-Benachrichtigungen.${isIOS && !isStandalone ? ' Auf dem iPhone funktionieren App-Benachrichtigungen erst nach „Zum Home-Bildschirm hinzufügen“.' : ''} Nutze am besten den <strong>Kalender-Wecker (.ics)</strong> unten.`;
    el.enablePushBtn.hidden = true;
    el.testNotifBtn.hidden = true;
  } else if (permission === 'granted') {
    el.notifStatusBox.innerHTML = `<strong>Aktiv:</strong> App-Benachrichtigungen sind erlaubt. ${state.settings.reminderEnabled ? `Tägliche Erinnerung ist auf <strong>${state.settings.reminderTime} Uhr</strong> eingestellt.` : 'Aktiviere den Schalter oben für die tägliche Erinnerung.'}`;
    el.enablePushBtn.hidden = true;
    el.testNotifBtn.hidden = false;
  } else if (permission === 'denied') {
    el.notifStatusBox.innerHTML = `<strong>Blockiert:</strong> Benachrichtigungen wurden im Browser blockiert. Du kannst sie in den Website-Einstellungen wieder erlauben oder direkt den <strong>Kalender-Wecker (.ics)</strong> unten nutzen.`;
    el.enablePushBtn.hidden = true;
    el.testNotifBtn.hidden = true;
  } else {
    el.notifStatusBox.innerHTML = `<strong>Noch nicht erlaubt:</strong> Erlaube App-Benachrichtigungen, damit dich der Stimmungskalender um <strong>${state.settings.reminderTime} Uhr</strong> erinnern kann.`;
    el.enablePushBtn.hidden = false;
    el.testNotifBtn.hidden = true;
  }

  el.settingsDemoBtn.textContent = hasDemoEntries(state) ? 'Beispieldaten entfernen' : 'Beispieldaten laden';
  applyTheme();
}

/* ---------- Bottom Sheet Editor ---------- */
function updateSheetPreview() {
  const mood = getMood(sheetDraft.score);
  el.sheetScorePill.textContent = String(mood.score);
  el.sheetScorePill.style.background = mood.color;
  el.sheetScorePill.style.color = mood.textOnColor;
  el.sheetMoodLabel.textContent = mood.label;
  el.sheetMoodHint.textContent = mood.hint;
}

function renderSheetControls() {
  updateSheetPreview();
  renderScaleButtons(el.sheetScaleGrid, sheetDraft.score, (score) => {
    sheetDraft.score = score;
    renderSheetControls();
  });
  renderTagChips(el.sheetTagCloud, sheetDraft.tags, (tag) => {
    if (sheetDraft.tags.includes(tag)) {
      sheetDraft.tags = sheetDraft.tags.filter((t) => t !== tag);
    } else {
      sheetDraft.tags = [...sheetDraft.tags, tag];
    }
    renderSheetControls();
  });
}

function openDaySheet(dateKey) {
  const existing = state.entries[dateKey];
  sheetDraft = {
    date: dateKey,
    score: existing ? existing.score : 7,
    tags: existing ? [...existing.tags] : [],
    note: existing ? existing.note : ''
  };
  el.sheetDateTitle.textContent = formatLongDateDE(dateKey);
  el.sheetNote.value = sheetDraft.note;
  el.deleteSheetBtn.hidden = !existing;
  renderSheetControls();
  el.daySheetBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeDaySheet() {
  el.daySheetBackdrop.hidden = true;
  if (!chartModalOpen) {
    document.body.style.overflow = '';
  }
}

function syncTodayDraftFromState() {
  const entry = state.entries[todayKey];
  todayDraft.score = entry ? entry.score : 7;
  todayDraft.tags = entry ? [...entry.tags] : [];
  todayDraft.note = entry ? entry.note : '';
}

/* ---------- Download Helper ---------- */
function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Events ---------- */
function bindEvents() {
  // Bottom nav
  el.navItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      vibrate(6);
      switchTab(btn.dataset.tab);
    });
  });

  // Header theme quick toggle
  el.themeToggleBtn.addEventListener('click', () => {
    const eff = resolveEffectiveTheme();
    state.settings.theme = eff === 'dark' ? 'light' : 'dark';
    saveState(state);
    applyTheme();
  });

  // Demo controls
  const handleLoadDemo = () => {
    generateDemoData(state, 65);
    renderHeader();
    if (activeTab === 'today') renderToday();
    if (activeTab === 'calendar') renderCalendar();
    if (activeTab === 'analytics') renderAnalytics();
    if (activeTab === 'settings') renderSettings();
    showToast('65 Tage Beispieldaten geladen');
  };

  const handleClearDemo = () => {
    clearDemoData(state);
    syncTodayDraftFromState();
    renderHeader();
    if (activeTab === 'today') renderToday();
    if (activeTab === 'calendar') renderCalendar();
    if (activeTab === 'analytics') renderAnalytics();
    if (activeTab === 'settings') renderSettings();
    showToast('Beispieldaten entfernt');
  };

  el.loadDemoBtn.addEventListener('click', handleLoadDemo);
  el.analyticsLoadDemoBtn.addEventListener('click', handleLoadDemo);
  el.clearDemoBtn.addEventListener('click', handleClearDemo);
  el.settingsDemoBtn.addEventListener('click', () => {
    if (hasDemoEntries(state)) handleClearDemo();
    else handleLoadDemo();
  });

  el.overdueJumpBtn.addEventListener('click', () => switchTab('today'));

  // Today slider & note
  el.todayRange.addEventListener('input', () => {
    const val = Number(el.todayRange.value);
    if (val !== todayDraft.score) {
      todayDraft.score = val;
      updateTodayHero(false);
      renderTodayScaleOnly();
    }
  });

  el.todayNote.addEventListener('input', () => {
    todayDraft.note = el.todayNote.value;
  });

  el.addTagToggleBtn.addEventListener('click', () => {
    el.customTagForm.hidden = !el.customTagForm.hidden;
    if (!el.customTagForm.hidden) el.customTagInput.focus();
  });

  el.customTagForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const added = addCustomTag(state, el.customTagInput.value);
    if (added) {
      if (!todayDraft.tags.includes(added)) todayDraft.tags.push(added);
      el.customTagInput.value = '';
      el.customTagForm.hidden = true;
      renderTodayTagsOnly();
      showToast(`Faktor „${added}“ hinzugefügt`);
    }
  });

  el.saveTodayBtn.addEventListener('click', () => {
    vibrate(14);
    const wasSaved = Boolean(state.entries[todayKey]);
    upsertEntry(state, {
      date: todayKey,
      score: todayDraft.score,
      tags: todayDraft.tags,
      note: el.todayNote.value
    });
    updateTodayHero(true);
    renderRecentWeek();
    renderHeader();
    el.emptyDemoCard.hidden = true;
    showToast(wasSaved ? 'Heutiger Eintrag aktualisiert' : 'Stimmung für heute gespeichert');
  });

  // Calendar controls
  el.calModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      calendarMode = btn.dataset.calMode;
      renderCalendar();
    });
  });

  el.prevMonthBtn.addEventListener('click', () => {
    viewMonth.month -= 1;
    if (viewMonth.month < 0) {
      viewMonth.month = 11;
      viewMonth.year -= 1;
    }
    renderMonthCalendar();
  });

  el.nextMonthBtn.addEventListener('click', () => {
    viewMonth.month += 1;
    if (viewMonth.month > 11) {
      viewMonth.month = 0;
      viewMonth.year += 1;
    }
    renderMonthCalendar();
  });

  el.jumpTodayMonthBtn.addEventListener('click', () => {
    viewMonth = { year: nowDate.getFullYear(), month: nowDate.getMonth() };
    renderMonthCalendar();
  });

  el.prevYearBtn.addEventListener('click', () => {
    viewYear -= 1;
    renderYearPixels();
  });

  el.nextYearBtn.addEventListener('click', () => {
    viewYear += 1;
    renderYearPixels();
  });

  // Analytics controls
  el.rangePills.forEach((pill) => {
    pill.addEventListener('click', () => {
      analyticsRange = pill.dataset.range;
      renderAnalytics();
    });
  });

  el.toggleMovingAvg.addEventListener('change', () => {
    showMovingAvg = el.toggleMovingAvg.checked;
    el.modalToggleMovingAvg.checked = showMovingAvg;
    renderAnalytics();
  });

  el.expandTrendBtn.addEventListener('click', () => {
    vibrate(8);
    openChartModal({ rotated: false });
  });

  el.landscapeTrendBtn.addEventListener('click', () => {
    vibrate(8);
    openChartModal({ rotated: true });
  });

  el.rotateChartBtn.addEventListener('click', () => {
    vibrate(8);
    chartRotated = !chartRotated;
    syncChartRotationUI();
    requestAnimationFrame(() => renderExpandedChart());
  });

  el.closeChartModalBtn.addEventListener('click', closeChartModal);
  el.chartModalBackdrop.addEventListener('click', (ev) => {
    if (ev.target === el.chartModalBackdrop) closeChartModal();
  });

  el.modalRangePills.forEach((pill) => {
    pill.addEventListener('click', () => {
      analyticsRange = pill.dataset.modalRange;
      renderAnalytics();
    });
  });

  el.zoomBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      vibrate(6);
      chartZoom = Number(btn.dataset.zoom) || 1;
      renderExpandedChart();
    });
  });

  el.modalToggleMovingAvg.addEventListener('change', () => {
    showMovingAvg = el.modalToggleMovingAvg.checked;
    el.toggleMovingAvg.checked = showMovingAvg;
    renderAnalytics();
  });

  // Reminders & Settings
  const reschedule = () => {
    scheduleInAppReminder(state, (notifiedDate) => {
      state.settings.lastNotifiedDate = notifiedDate;
      saveState(state);
    });
  };

  el.reminderEnabledToggle.addEventListener('change', async () => {
    state.settings.reminderEnabled = el.reminderEnabledToggle.checked;
    if (state.settings.reminderEnabled && 'Notification' in window && Notification.permission === 'default') {
      await requestNotificationPermission();
    }
    saveState(state);
    reschedule();
    renderSettings();
    renderHeader();
    showToast(state.settings.reminderEnabled ? `Erinnerung aktiv (${state.settings.reminderTime} Uhr)` : 'Erinnerung pausiert');
  });

  el.reminderTimeInput.addEventListener('change', () => {
    if (!el.reminderTimeInput.value) return;
    state.settings.reminderTime = el.reminderTimeInput.value;
    state.settings.lastNotifiedDate = null;
    saveState(state);
    reschedule();
    renderSettings();
    showToast(`Erinnerungszeit auf ${state.settings.reminderTime} Uhr gesetzt`);
  });

  el.enablePushBtn.addEventListener('click', async () => {
    const res = await requestNotificationPermission();
    if (res === 'granted') {
      state.settings.reminderEnabled = true;
      saveState(state);
      reschedule();
      showToast('App-Benachrichtigungen aktiviert');
    } else if (res === 'denied') {
      showToast('Benachrichtigungen wurden abgelehnt');
    }
    renderSettings();
  });

  el.testNotifBtn.addEventListener('click', async () => {
    const ok = await showMoodNotification(
      'Stimmungskalender-Erinnerung',
      'So erinnert dich deine App jeden Tag an deinen kurzen 1–10 Check-in.'
    );
    showToast(ok ? 'Test-Benachrichtigung gesendet' : 'Benachrichtigung konnte nicht angezeigt werden');
  });

  el.downloadIcsBtn.addEventListener('click', () => {
    const ics = buildDailyCalendarIcs(state.settings.reminderTime, window.location.href);
    triggerDownload('stimmungskalender-erinnerung.ics', ics, 'text/calendar;charset=utf-8');
    showToast('Kalender-Erinnerung heruntergeladen – tippe sie zum Importieren an');
  });

  el.installPwaBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') showToast('App wird installiert');
    deferredInstallPrompt = null;
    renderSettings();
  });

  el.themeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.settings.theme = btn.dataset.theme;
      saveState(state);
      applyTheme();
    });
  });

  el.exportJsonBtn.addEventListener('click', () => {
    triggerDownload(`stimmungskalender-backup-${todayKey}.json`, exportJsonBackup(state), 'application/json;charset=utf-8');
    showToast('JSON-Backup gespeichert');
  });

  el.exportCsvBtn.addEventListener('click', () => {
    triggerDownload(`stimmungskalender-${todayKey}.csv`, exportCsv(state), 'text/csv;charset=utf-8');
    showToast('CSV-Tabelle exportiert');
  });

  el.importJsonBtn.addEventListener('click', () => {
    el.importFileInput.click();
  });

  el.importFileInput.addEventListener('change', async () => {
    const file = el.importFileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const count = importJsonBackup(state, text);
      syncTodayDraftFromState();
      renderHeader();
      renderSettings();
      showToast(`${count} Einträge erfolgreich importiert`);
    } catch {
      showToast('Backup-Datei konnte nicht gelesen werden');
    } finally {
      el.importFileInput.value = '';
    }
  });

  el.clearAllBtn.addEventListener('click', () => {
    if (!Object.keys(state.entries).length) {
      showToast('Keine Einträge vorhanden');
      return;
    }
    const ok = window.confirm('Möchtest du wirklich alle gespeicherten Stimmungseinträge unwiderruflich löschen?');
    if (!ok) return;
    clearAllData(state);
    syncTodayDraftFromState();
    renderHeader();
    renderSettings();
    showToast('Alle Einträge gelöscht');
  });

  // Bottom sheet
  el.closeSheetBtn.addEventListener('click', closeDaySheet);
  el.daySheetBackdrop.addEventListener('click', (ev) => {
    if (ev.target === el.daySheetBackdrop) closeDaySheet();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    if (!el.daySheetBackdrop.hidden) closeDaySheet();
    else if (chartModalOpen) closeChartModal();
  });

  el.saveSheetBtn.addEventListener('click', () => {
    vibrate(12);
    upsertEntry(state, {
      date: sheetDraft.date,
      score: sheetDraft.score,
      tags: sheetDraft.tags,
      note: el.sheetNote.value
    });
    if (sheetDraft.date === todayKey) syncTodayDraftFromState();
    closeDaySheet();
    renderHeader();
    if (activeTab === 'today') renderToday();
    if (activeTab === 'calendar') renderCalendar();
    if (activeTab === 'analytics') renderAnalytics();
    showToast(`Eintrag für ${formatShortDateDE(sheetDraft.date)} gespeichert`);
  });

  el.deleteSheetBtn.addEventListener('click', () => {
    const ok = window.confirm(`Eintrag für ${formatLongDateDE(sheetDraft.date)} wirklich löschen?`);
    if (!ok) return;
    deleteEntry(state, sheetDraft.date);
    if (sheetDraft.date === todayKey) syncTodayDraftFromState();
    closeDaySheet();
    renderHeader();
    if (activeTab === 'today') renderToday();
    if (activeTab === 'calendar') renderCalendar();
    if (activeTab === 'analytics') renderAnalytics();
    showToast('Eintrag gelöscht');
  });

  // PWA install event
  window.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    deferredInstallPrompt = ev;
    if (activeTab === 'settings') renderSettings();
  });

  // Re-render expanded chart cleanly on phone rotation / window resize
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (!chartModalOpen) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderExpandedChart(), 120);
  });

  // Re-check reminder when app becomes visible again on mobile
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      reschedule();
      renderHeader();
    }
  });
}

/* ---------- Service Worker ---------- */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').catch((err) => {
    console.warn('Service Worker registration failed:', err);
  });
  navigator.serviceWorker.addEventListener('message', (ev) => {
    if (ev.data?.type === 'OPEN_TODAY') {
      switchTab('today');
    }
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str);
}

/* ---------- Boot ---------- */
applyTheme();
bindEvents();
renderHeader();
renderToday();
registerServiceWorker();
scheduleInAppReminder(state, (notifiedDate) => {
  state.settings.lastNotifiedDate = notifiedDate;
  saveState(state);
});
