export const zones = ['UTC', 'America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];

const hour = 3600000;

/** Resolve wall times independently of the machine’s time zone. */
export function clockFor(timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: 'short', day: 'numeric', weekday: 'short',
    hour: '2-digit', minute: '2-digit', timeZoneName: 'longOffset',
  });
  const offset = (ms: number) => {
    const name = fmt.formatToParts(ms).find(p => p.type === 'timeZoneName')?.value ?? '';
    const match = name.match(/([+-])(\d\d):(\d\d)(?::(\d\d))?/);
    return match ? (match[1] === '-' ? -1 : 1) *
      (Number(match[2]) * hour + Number(match[3]) * 60000 + Number(match[4] || 0) * 1000) : 0;
  };
  function resolve(wall: number) {
    const before = offset(wall - 24 * hour);
    const after = offset(wall + 24 * hour);
    const candidates = Array.from(new Set([wall - before, wall - after]))
      .filter(time => time + offset(time) === wall).sort((a, b) => a - b);
    // A repeated time uses the earlier occurrence. A skipped time advances
    // by the size of the gap for subsequent calendar recurrences.
    return { date: new Date(candidates[0] ?? wall - before), skipped: !candidates.length, repeated: candidates.length > 1 };
  }
  const format = (date: Date) => fmt.format(date).replace(/GMT([+-])/, 'UTC$1').replace('GMT', 'UTC+00:00');
  return { offset, resolve, format };
}

export type Retention = { anchor: string; daily: number; weekly: number; monthly: number };

export function schedule(anchor: string, counts: number[]) {
  const end = new Date(anchor + 'T00:00:00Z');
  const points = new Map<string, string[]>();
  const add = (day: Date, period: string) => {
    const date = day.toISOString().slice(0, 10);
    points.set(date, [...(points.get(date) ?? []), period]);
  };
  for (let index = 0; index < counts[0]; index++) {
    const day = new Date(end);
    day.setUTCDate(day.getUTCDate() - index);
    add(day, 'Daily');
  }
  for (let index = 0; index < counts[1]; index++) {
    const day = new Date(end);
    day.setUTCDate(day.getUTCDate() - day.getUTCDay() - 7 * index);
    add(day, 'Weekly');
  }
  // Day zero of the following month handles leap days and uneven month lengths.
  const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0));
  const month = end.getUTCMonth() + (last <= end ? 1 : 0);
  for (let index = 0; index < counts[2]; index++) {
    add(new Date(Date.UTC(end.getUTCFullYear(), month - index, 0)), 'Monthly');
  }
  return [...points].sort(([left], [right]) => right.localeCompare(left));
}
