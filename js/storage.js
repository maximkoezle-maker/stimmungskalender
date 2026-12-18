import { DEFAULT_TAGS, addDays, toDateKey, parseDateKey, getWeekdayMondayIndex } from './moods.js';

const STORAGE_KEY = 'stimmungskalender_data_v1';

const DEFAULT_STATE = {
  version: 1,
  entries: {}, // { 'YYYY-MM-DD': { date, score, note, tags, updatedAt, isDemo? } }
  customTags: [],
  settings: {
    theme: 'system', // 'light' | 'dark' | 'system'
    reminderEnabled: false,
    reminderTime: '20:30',
    lastNotifiedDate: null
  }
};

function sanitizeEntry(dateKey, raw) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !raw || typeof raw !== 'object') {
    return null;
  }
  const score = Math.max(1, Math.min(10, Math.round(Number(raw.score))));
  if (Number.isNaN(score)) return null;
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 500) : '';
  const tags = Array.isArray(raw.tags)
    ? [...new Set(raw.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim().slice(0, 28)))].slice(0, 12)
    : [];
  const entry = {
    date: dateKey,
    score,
    note,
    tags,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
  };
  if (raw.isDemo) entry.isDemo = true;
  return entry;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    const entries = {};
    if (parsed.entries && typeof parsed.entries === 'object') {
      for (const [k, v] of Object.entries(parsed.entries)) {
        const clean = sanitizeEntry(k, v);
        if (clean) entries[k] = clean;
      }
    }
    const customTags = Array.isArray(parsed.customTags)
      ? [...new Set(parsed.customTags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim().slice(0, 28)))]
      : [];
    const settings = {
      ...DEFAULT_STATE.settings,
      ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {})
    };
    return { version: 1, entries, customTags, settings };
  } catch (err) {
    console.warn('Could not load saved state:', err);
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Could not persist state:', err);
  }
}

export function getAllTags(state) {
  return [...new Set([...DEFAULT_TAGS, ...(state.customTags || [])])];
}

export function getSortedEntries(state) {
  return Object.values(state.entries).sort((a, b) => a.date.localeCompare(b.date));
}

export function hasDemoEntries(state) {
  return Object.values(state.entries).some((e) => e.isDemo);
}

export function upsertEntry(state, { date, score, note = '', tags = [] }) {
  const clean = sanitizeEntry(date, {
    score,
    note,
    tags,
    updatedAt: new Date().toISOString(),
    isDemo: false
  });
  if (!clean) return state;
  delete clean.isDemo;
  state.entries[date] = clean;
  saveState(state);
  return clean;
}

export function deleteEntry(state, dateKey) {
  if (state.entries[dateKey]) {
    delete state.entries[dateKey];
    saveState(state);
    return true;
  }
  return false;
}

export function addCustomTag(state, tag) {
  const clean = String(tag || '').trim().slice(0, 28);
  if (!clean) return null;
  const all = getAllTags(state);
  if (all.some((t) => t.toLowerCase() === clean.toLowerCase())) {
    return all.find((t) => t.toLowerCase() === clean.toLowerCase());
  }
  state.customTags = [...(state.customTags || []), clean];
  saveState(state);
  return clean;
}

export function calculateStreaks(entriesMap) {
  const today = toDateKey();
  const yesterday = addDays(today, -1);

  // Current streak: counts back from today (or yesterday if today not yet logged)
  let current = 0;
  let cursor = entriesMap[today] ? today : entriesMap[yesterday] ? yesterday : null;
  while (cursor && entriesMap[cursor]) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  // Longest streak across all history
  const keys = Object.keys(entriesMap).sort();
  let longest = 0;
  let run = 0;
  let prev = null;
  for (const key of keys) {
    if (prev && addDays(prev, 1) === key) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prev = key;
  }

  return { current, longest, loggedToday: Boolean(entriesMap[today]) };
}

export function generateDemoData(state, days = 65) {
  const today = toDateKey();
  const sampleNotesHigh = [
    'Langer Spaziergang in der Sonne, richtig den Kopf freibekommen.',
    'Tolles Treffen mit Freunden und viel gelacht.',
    'Gut geschlafen, produktiv gewesen und abends entspannt gekocht.',
    'Sport hat heute extrem gutgetan – danach super Energie.',
    'Ein ruhiger, runder Tag ohne Hektik.'
  ];
  const sampleNotesMid = [
    'Normaler Alltag, ein paar anstrengende Termine aber insgesamt okay.',
    'Etwas müde gestartet, am Nachmittag wurde es besser.',
    'Viel erledigt, abends noch kurz gelesen.'
  ];
  const sampleNotesLow = [
    'Wenig Schlaf und ziemlich viel Druck bei der Arbeit.',
    'Regnerischer Tag, kaum Energie gehabt und früh ins Bett.',
    'Unruhig im Kopf – morgen wieder langsamer machen.'
  ];

  // Deterministic pleasant pseudo-random wave so the charts look realistic & insightful
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = days - 1; i >= 1; i -= 1) {
    const dateKey = addDays(today, -i);
    if (state.entries[dateKey] && !state.entries[dateKey].isDemo) continue;
    // Skip ~8% of days randomly for realistic calendar gaps
    if (rand() < 0.08 && i > 4) continue;

    const d = parseDateKey(dateKey);
    const wd = getWeekdayMondayIndex(d); // 0 Mo .. 6 So
    const weekendBoost = wd >= 4 ? 1.1 : wd === 0 ? -0.5 : 0;
    const wave = Math.sin(i / 7.5) * 1.35 + Math.cos(i / 17) * 0.7;
    const upwardDrift = ((days - i) / days) * 0.6;
    const noise = (rand() - 0.5) * 2.4;
    const score = Math.max(1, Math.min(10, Math.round(6.2 + weekendBoost + wave + upwardDrift + noise)));

    const tags = [];
    if (score >= 8) {
      if (rand() < 0.65) tags.push('Natur');
      if (rand() < 0.55) tags.push('Sport');
      if (rand() < 0.55) tags.push('Freunde');
      if (rand() < 0.5) tags.push('Schlaf');
    } else if (score >= 5) {
      if (rand() < 0.5) tags.push('Arbeit');
      if (rand() < 0.4) tags.push('Ruhe');
      if (rand() < 0.35) tags.push('Familie');
      if (rand() < 0.35) tags.push('Kreativ');
    } else {
      if (rand() < 0.75) tags.push('Stress');
      if (rand() < 0.55) tags.push('Arbeit');
      if (rand() < 0.35) tags.push('Gesundheit');
    }

    let note = '';
    if (rand() < 0.55) {
      const pool = score >= 8 ? sampleNotesHigh : score >= 5 ? sampleNotesMid : sampleNotesLow;
      note = pool[Math.floor(rand() * pool.length)];
    }

    state.entries[dateKey] = {
      date: dateKey,
      score,
      note,
      tags: tags.slice(0, 3),
      updatedAt: new Date().toISOString(),
      isDemo: true
    };
  }

  saveState(state);
  return state;
}

export function clearDemoData(state) {
  let removed = 0;
  for (const [k, v] of Object.entries(state.entries)) {
    if (v.isDemo) {
      delete state.entries[k];
      removed += 1;
    }
  }
  saveState(state);
  return removed;
}

export function exportJsonBackup(state) {
  const payload = {
    app: 'Stimmungskalender',
    exportedAt: new Date().toISOString(),
    version: state.version,
    customTags: state.customTags,
    settings: state.settings,
    entries: state.entries
  };
  return JSON.stringify(payload, null, 2);
}

export function exportCsv(state) {
  const entries = getSortedEntries(state);
  const header = ['Datum', 'Stimmung (1-10)', 'Faktoren', 'Notiz'];
  const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = entries.map((e) => [
    e.date,
    e.score,
    (e.tags || []).join('; '),
    e.note || ''
  ].map(escape).join(';'));
  // UTF-8 BOM + semicolon delimiter for seamless German Excel import
  return '\uFEFF' + [header.map(escape).join(';'), ...rows].join('\r\n');
}

export function importJsonBackup(state, jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || !parsed.entries || typeof parsed.entries !== 'object') {
    throw new Error('Ungültiges Backup-Format.');
  }
  let importedCount = 0;
  for (const [k, v] of Object.entries(parsed.entries)) {
    const clean = sanitizeEntry(k, v);
    if (clean) {
      delete clean.isDemo;
      state.entries[k] = clean;
      importedCount += 1;
    }
  }
  if (Array.isArray(parsed.customTags)) {
    for (const tag of parsed.customTags) {
      addCustomTag(state, tag);
    }
  }
  saveState(state);
  return importedCount;
}

export function clearAllData(state) {
  state.entries = {};
  state.customTags = [];
  saveState(state);
}
