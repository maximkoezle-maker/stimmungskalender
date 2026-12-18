export const MOODS = {
  1: {
    score: 1,
    label: 'Tiefpunkt',
    short: 'Tief',
    hint: 'Ein sehr schwerer Tag – sei sanft mit dir.',
    color: '#963A43',
    tint: 'rgba(150, 58, 67, 0.14)',
    textOnColor: '#FFF8F6'
  },
  2: {
    score: 2,
    label: 'Sehr schwer',
    short: 'Sehr schwer',
    hint: 'Viel Belastung oder Erschöpfung.',
    color: '#B54B44',
    tint: 'rgba(181, 75, 68, 0.14)',
    textOnColor: '#FFF8F6'
  },
  3: {
    score: 3,
    label: 'Gedrückt',
    short: 'Gedrückt',
    hint: 'Eher trüb und wenig Energie.',
    color: '#CC6646',
    tint: 'rgba(204, 102, 70, 0.15)',
    textOnColor: '#FFF9F5'
  },
  4: {
    score: 4,
    label: 'Unruhig',
    short: 'Unruhig',
    hint: 'Etwas angespannt oder unausgeglichen.',
    color: '#D88644',
    tint: 'rgba(216, 134, 68, 0.16)',
    textOnColor: '#FFFBF5'
  },
  5: {
    score: 5,
    label: 'Durchwachsen',
    short: 'Mittel',
    hint: 'Weder richtig schlecht noch richtig gut.',
    color: '#D8A647',
    tint: 'rgba(216, 166, 71, 0.17)',
    textOnColor: '#251D0E'
  },
  6: {
    score: 6,
    label: 'Ausgeglichen',
    short: 'Okay',
    hint: 'Solide, ruhig und im Gleichgewicht.',
    color: '#AEB152',
    tint: 'rgba(174, 177, 82, 0.17)',
    textOnColor: '#1E210D'
  },
  7: {
    score: 7,
    label: 'Gut',
    short: 'Gut',
    hint: 'Ein angenehmer Tag mit guten Momenten.',
    color: '#78A769',
    tint: 'rgba(120, 167, 105, 0.17)',
    textOnColor: '#F7FBF6'
  },
  8: {
    score: 8,
    label: 'Sehr gut',
    short: 'Sehr gut',
    hint: 'Viel Leichtigkeit, Energie und Freude.',
    color: '#4C9A77',
    tint: 'rgba(76, 154, 119, 0.17)',
    textOnColor: '#F4FBF8'
  },
  9: {
    score: 9,
    label: 'Strahlend',
    short: 'Strahlend',
    hint: 'Ein rundum besonderer, erfüllter Tag.',
    color: '#2E8A83',
    tint: 'rgba(46, 138, 131, 0.17)',
    textOnColor: '#F2FBFA'
  },
  10: {
    score: 10,
    label: 'Großartig',
    short: 'Top',
    hint: 'Absolute Bestform – voller Dankbarkeit.',
    color: '#1E7378',
    tint: 'rgba(30, 115, 120, 0.18)',
    textOnColor: '#F2FBFA'
  }
};

export const DEFAULT_TAGS = [
  'Schlaf',
  'Sport',
  'Natur',
  'Freunde',
  'Familie',
  'Arbeit',
  'Ruhe',
  'Kreativ',
  'Stress',
  'Gesundheit'
];

export const MONTHS_DE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
];

export const MONTHS_SHORT_DE = [
  'Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun',
  'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'
];

// Monday-first German week
export const WEEKDAYS_SHORT_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WEEKDAYS_FULL_DE = [
  'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'
];

export function getMood(score) {
  const clamped = Math.max(1, Math.min(10, Math.round(Number(score) || 5)));
  return MOODS[clamped];
}

export function getMoodSvg(score, size = 34) {
  const s = Math.max(1, Math.min(10, Math.round(Number(score) || 5)));
  // Subtle geometric mouth curve & eye warmth from 1 (deep downturn) to 10 (radiant smile)
  const curveY = 17 + (s - 5.5) * 1.15;
  const startY = s <= 3 ? 21 : s >= 8 ? 17.5 : 19;
  const eyeY = s <= 2 ? 12.6 : 11.8;
  const eyeR = s >= 9 ? 1.55 : 1.35;

  const extraSpark = s >= 9
    ? `<circle cx="24.5" cy="7.5" r="1.2" fill="currentColor" opacity="0.65"/>`
    : '';

  return `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <circle cx="16" cy="16" r="13.5" stroke="currentColor" stroke-width="1.8" opacity="0.9"/>
    <circle cx="11.5" cy="${eyeY}" r="${eyeR}" fill="currentColor"/>
    <circle cx="20.5" cy="${eyeY}" r="${eyeR}" fill="currentColor"/>
    <path d="M10.5 ${startY} Q16 ${curveY.toFixed(1)} 21.5 ${startY}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" fill="none"/>
    ${extraSpark}
  </svg>`;
}

export function toDateKey(date = new Date()) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDateKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

export function addDays(dateKey, delta) {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function getWeekdayMondayIndex(date) {
  // 0 = Monday ... 6 = Sunday
  return (date.getDay() + 6) % 7;
}

export function formatLongDateDE(dateKey) {
  const d = parseDateKey(dateKey);
  const wd = WEEKDAYS_FULL_DE[getWeekdayMondayIndex(d)];
  return `${wd}, ${d.getDate()}. ${MONTHS_DE[d.getMonth()]}`;
}

export function formatShortDateDE(dateKey) {
  const d = parseDateKey(dateKey);
  return `${d.getDate()}. ${MONTHS_SHORT_DE[d.getMonth()]}`;
}

export function formatNumberDE(num, decimals = 1) {
  if (num === null || num === undefined || Number.isNaN(num)) return '–';
  return Number(num).toFixed(decimals).replace('.', ',');
}

export function getGreetingDE(now = new Date()) {
  const h = now.getHours();
  if (h < 5) return 'Gute Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 14) return 'Hallo';
  if (h < 18) return 'Guten Nachmittag';
  return 'Guten Abend';
}
