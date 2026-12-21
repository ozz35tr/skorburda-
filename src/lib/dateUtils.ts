const DEFAULT_TZ = 'Europe/Istanbul';

export function getTodayIso(timeZone = DEFAULT_TZ): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

export function shiftDateIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function getDateStrip(selectedDate: string, todayIso: string): Array<{
  iso: string;
  topLabel: string;
  bottomLabel: string;
  isToday: boolean;
}> {
  const offsets = [-3, -2, -1, 0, 1, 2, 3];
  return offsets.map((offset) => {
    const iso = shiftDateIso(selectedDate, offset);
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    const isToday = iso === todayIso;
    const isYesterday = iso === shiftDateIso(todayIso, -1);
    const isTomorrow = iso === shiftDateIso(todayIso, 1);

    let topLabel: string;
    if (isToday) topLabel = 'Bugün';
    else if (isYesterday) topLabel = 'Dün';
    else if (isTomorrow) topLabel = 'Yarın';
    else {
      topLabel = new Intl.DateTimeFormat('tr-TR', {
        weekday: 'short',
        timeZone: 'UTC',
      })
        .format(dt)
        .replace('.', '');
    }

    const bottomLabel = new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: 'short',
      timeZone: 'UTC',
    })
      .format(dt)
      .replace('.', '');

    return { iso, topLabel, bottomLabel, isToday };
  });
}

export function formatLongDateTr(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    weekday: 'long',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatClockTr(isoString: string | null): string {
  if (!isoString) return '—';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(dt);
}
