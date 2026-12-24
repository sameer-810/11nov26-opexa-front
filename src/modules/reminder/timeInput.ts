// 12-hour time for the Set reminder form. The screen shows and accepts "04:30 PM"; the server and toInstant() keep the
// 24-hour "HH:mm" they always had, so everything below converts at the edge of the form and nothing else changes.
export type Period = 'AM' | 'PM';
export type Clock12 = { hour: number; minute: number; period: Period }; // hour 1-12

const two = (n: number) => String(n).padStart(2, '0');

// 24-hour hour -> 12-hour hour and period. 0 -> 12 AM, 12 -> 12 PM, 16 -> 4 PM.
export function to12(hour24: number): { hour: number; period: Period } {
  return { hour: hour24 % 12 === 0 ? 12 : hour24 % 12, period: hour24 >= 12 ? 'PM' : 'AM' };
}

// 12-hour parts -> "HH:mm" (24 hours). 12 AM -> 00, 12 PM -> 12, 4 PM -> 16.
export function to24({ hour, minute, period }: Clock12): string {
  return `${two((hour % 12) + (period === 'PM' ? 12 : 0))}:${two(minute)}`;
}

// "16:30" -> "04:30 PM". Anything that is not a valid HH:mm gives ''.
export function formatTime12(hhmm: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return '';
  const { hour, period } = to12(Number(m[1]));
  return `${two(hour)}:${m[2]} ${period}`;
}

export function formatClock12({ hour, minute, period }: Clock12): string {
  return `${two(hour)}:${two(minute)} ${period}`;
}

// What the person typed -> 12-hour parts, or null. Accepts "4:30 pm", "04:30PM", "4pm", "4.30 p.m.".
// A time typed with no AM/PM must be 24-hour "HH:mm" (how it was always typed), so older habits keep working.
export function parseClock(text: string): Clock12 | null {
  const t = text.trim().toUpperCase();
  const m12 = /^(\d{1,2})(?:[:.](\d{2}))?\s*([AP])\.?\s*M?\.?$/.exec(t);
  if (m12) {
    const hour = Number(m12[1]);
    const minute = m12[2] === undefined ? 0 : Number(m12[2]);
    return hour >= 1 && hour <= 12 && minute <= 59 ? { hour, minute, period: m12[3] === 'A' ? 'AM' : 'PM' } : null;
  }
  const m24 = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (m24 && Number(m24[1]) <= 23 && Number(m24[2]) <= 59) return { ...to12(Number(m24[1])), minute: Number(m24[2]) };
  return null;
}

// What the person typed -> the "HH:mm" 24-hour time the server expects, or null when it is not a valid time.
export function parseTimeInput(text: string): string | null {
  const c = parseClock(text);
  return c ? to24(c) : null;
}
