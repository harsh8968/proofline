// Scheduling agent helpers: clash detection and reading preferred dates out of a company's email reply.
export interface Slot {
  id?: number;
  label?: string;
  starts_at: string | Date;
  ends_at: string | Date;
  venue: string;
}

const t = (d: string | Date) => new Date(d).getTime();
export const overlaps = (a: Slot, b: Slot): boolean => t(a.starts_at) < t(b.ends_at) && t(b.starts_at) < t(a.ends_at);

/** Every event draws on the same final-year pool, so any time overlap is a clash, not just a shared venue. */
export function findClashes(events: Slot[]): [Slot, Slot][] {
  const out: [Slot, Slot][] = [];
  for (let i = 0; i < events.length; i++) for (let j = i + 1; j < events.length; j++) if (overlaps(events[i], events[j])) out.push([events[i], events[j]]);
  return out;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Pulls candidate dates from free text: "14 Jan", "Jan 14th", "2027-01-14", "14/01/2027". Past dates roll to next year. */
export function parseDates(text: string, now = new Date()): Date[] {
  const found: Date[] = [];
  const mk = (y: number, m: number, d: number) => {
    const dt = new Date(Date.UTC(y, m, d, 4, 30)); // 10:00 IST
    if (dt.getUTCMonth() === m && dt.getUTCDate() === d) found.push(dt);
  };
  const lower = text.toLowerCase();
  for (const m of lower.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)) mk(+m[1], +m[2] - 1, +m[3]);
  for (const m of lower.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)) mk(+m[3], +m[2] - 1, +m[1]);
  const mon = MONTHS.join("|");
  const withYear = (mi: number, d: number, y?: string) => {
    let year = y ? +y : now.getUTCFullYear();
    if (!y && Date.UTC(year, mi, d) < now.getTime() - 86_400_000) year++;
    mk(year, mi, d);
  };
  for (const m of lower.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${mon})[a-z]*\\.?,?(?:\\s+(\\d{4}))?`, "g"))) withYear(MONTHS.indexOf(m[2]), +m[1], m[3]);
  for (const m of lower.matchAll(new RegExp(`\\b(${mon})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?(?:\\s+(\\d{4}))?`, "g"))) withYear(MONTHS.indexOf(m[1]), +m[2], m[3]);
  const uniq = new Map(found.map((d) => [d.toISOString().slice(0, 10), d]));
  return [...uniq.values()].sort((a, b) => a.getTime() - b.getTime());
}

/** First preferred date with a clash-free 10:00 slot; otherwise the next clash-free weekday after the last preference. */
export function pickSlot(preferred: Date[], existing: Slot[], hours = 6, now = new Date()): { slot: Slot; reason: string } {
  const at = (d: Date): Slot => ({ starts_at: d, ends_at: new Date(d.getTime() + hours * 3_600_000), venue: "Main Auditorium" });
  for (const d of preferred) {
    if (d.getTime() < now.getTime()) continue;
    const clash = existing.find((e) => overlaps(at(d), e));
    if (!clash) return { slot: at(d), reason: `Company's preferred date ${d.toDateString()} is free.` };
  }
  const start = new Date(Math.max(now.getTime(), ...preferred.map((d) => d.getTime())));
  for (let i = 1; i < 60; i++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + i, 4, 30));
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    if (!existing.some((e) => overlaps(at(d), e))) {
      return { slot: at(d), reason: preferred.length ? "All preferred dates clash with other drives; picked the next free weekday." : "No dates found in the reply; picked the next free weekday." };
    }
  }
  throw new Error("No free slot in the next 60 days");
}
