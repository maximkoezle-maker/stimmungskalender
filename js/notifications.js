import { toDateKey } from './moods.js';

let scheduledTimerId = null;

export function getNotificationSupport() {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const permission = supported ? Notification.permission : 'unsupported';
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
  return { supported, permission, isStandalone, isIOS };
}

export async function requestNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showMoodNotification(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }
  const options = {
    body,
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: 'stimmungskalender-daily',
    renotify: true,
    vibrate: [120, 60, 120]
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && reg.showNotification) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch (err) {
    console.warn('Notification display failed:', err);
    return false;
  }
}

export function scheduleInAppReminder(state, onNotified) {
  if (scheduledTimerId) {
    clearTimeout(scheduledTimerId);
    scheduledTimerId = null;
  }
  if (!state.settings.reminderEnabled) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const [hours, minutes] = (state.settings.reminderTime || '20:30').split(':').map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return;

  const now = new Date();
  const todayKey = toDateKey(now);
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);

  const alreadyLoggedToday = Boolean(state.entries[todayKey]);
  const alreadyNotifiedToday = state.settings.lastNotifiedDate === todayKey;

  // If the reminder time already passed today and the user hasn't logged or been notified yet, trigger once
  if (now >= target && !alreadyLoggedToday && !alreadyNotifiedToday) {
    showMoodNotification(
      'Wie war dein Tag heute?',
      'Nimm dir 10 Sekunden und trage deine Stimmung (1–10) ein.'
    ).then((ok) => {
      if (ok && onNotified) onNotified(todayKey);
    });
    target.setDate(target.getDate() + 1);
  } else if (now >= target) {
    target.setDate(target.getDate() + 1);
  }

  const delay = Math.max(1000, target.getTime() - now.getTime());
  // Cap single timeout at 12 hours and re-evaluate cleanly
  const safeDelay = Math.min(delay, 12 * 60 * 60 * 1000);
  scheduledTimerId = setTimeout(() => {
    scheduleInAppReminder(state, onNotified);
  }, safeDelay);
}

export function isReminderOverdueToday(state) {
  if (!state.settings.reminderEnabled) return false;
  const todayKey = toDateKey();
  if (state.entries[todayKey]) return false;
  const [hours, minutes] = (state.settings.reminderTime || '20:30').split(':').map(Number);
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
  return now >= target;
}

export function buildDailyCalendarIcs(reminderTime = '20:30', appUrl = window.location.href) {
  const [hh, mm] = (reminderTime || '20:30').split(':').map((n) => String(Number(n) || 0).padStart(2, '0'));
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dtStart = `${y}${m}${d}T${hh}${mm}00`;

  const endDate = new Date(y, now.getMonth(), now.getDate(), Number(hh), Number(mm) + 5, 0);
  const eh = String(endDate.getHours()).padStart(2, '0');
  const em = String(endDate.getMinutes()).padStart(2, '0');
  const ey = endDate.getFullYear();
  const emo = String(endDate.getMonth() + 1).padStart(2, '0');
  const ed = String(endDate.getDate()).padStart(2, '0');
  const dtEnd = `${ey}${emo}${ed}T${eh}${em}00`;

  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const cleanUrl = appUrl.split('#')[0];

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Stimmungskalender//Daily Reminder//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:stimmungskalender-daily-${hh}${mm}@stimmungskalender`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    'RRULE:FREQ=DAILY',
    'SUMMARY:Stimmung eintragen (1–10)',
    `DESCRIPTION:Kurzer Tages-Check-in im Stimmungskalender: ${cleanUrl}`,
    `URL:${cleanUrl}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Wie war dein Tag heute? Trage deine Stimmung (1–10) ein.',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
}
