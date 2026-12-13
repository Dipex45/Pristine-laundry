import type { OpeningHours } from '@shared/approval';

export function hoursConfigured(h: OpeningHours) {
  return Object.values(h).some((d) => d !== null);
}

/** Open/closed right now in Lagos time; null when hours have not been set yet. */
export function openNow(h: OpeningHours, now = new Date()): boolean | null {
  if (!hoursConfigured(h)) return null;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')!.value);
  const hm = `${parts.find((p) => p.type === 'hour')!.value}:${parts.find((p) => p.type === 'minute')!.value}`;
  const today = h[wd];
  return !!today && hm >= today.open && hm < today.close;
}

export function to12h(hm: string) {
  const [h, m] = hm.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const hr = h % 12 || 12;
  return m ? `${hr}:${String(m).padStart(2, '0')}${suffix}` : `${hr}${suffix}`;
}
