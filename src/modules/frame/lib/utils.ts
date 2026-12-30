import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** "1h 47m" / "47m" -- compact enough for a poster caption. */
export function formatRuntime(minutes: number | null | undefined): string {
  if (!minutes || minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

export function formatHours(minutes: number): string {
  return `${Math.round(minutes / 60)}`;
}

/** Belgian-style one decimal: 8,7 */
export function formatScore(score: number | null | undefined): string {
  if (!score) return "–";
  return score.toFixed(1).replace(".", ",");
}

export function episodeCode(season: number, episode: number): string {
  return `S${season} E${episode}`;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

export function shortMonth(date: Date): string {
  return MONTHS[date.getMonth()];
}

export function toDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  let normalized = trimmed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    normalized = `${trimmed}T00:00:00`;
  } else if (/^\d{4}-\d{2}-\d{2} /.test(trimmed)) {
    // PocketBase stores UTC timestamps with a space separator ("2026-05-01 12:00:00.000Z").
    normalized = trimmed.replace(" ", "T");
  }
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function dateKey(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Formats a Date or timestamp as a local YYYY-MM-DD value for <input type="date">. */
export function localDateInputValue(value: Date | string | null | undefined): string {
  const date = value instanceof Date ? value : toDate(value);
  return date ? dateKey(date) : "";
}

/**
 * Parses a <input type="date"> value (YYYY-MM-DD) into an ISO timestamp at local noon
 * so timezone offsets never shift the calendar day, returning null if empty/invalid.
 */
export function fromLocalDateInput(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day), 12, 0, 0, 0);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  ) {
    return null;
  }
  return date.toISOString();
}

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/** "Today" / "Yesterday" / "Tomorrow" / "12 May 2026" for history & calendar headers. */
export function relativeDayLabel(date: Date, now = new Date()): string {
  const a = startOfDay(date).getTime();
  const b = startOfDay(now).getTime();
  const diffDays = Math.round((b - a) / 86_400_000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays === -1) return "Tomorrow";
  if (diffDays < 7 && diffDays > 0) {
    return date.toLocaleDateString("en-GB", { weekday: "long" });
  }
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

export function formatDate(value: string | null | undefined): string {
  const date = toDate(value);
  if (!date) return "";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function yearRange(start: number | null, end: number | null, inProduction: boolean): string {
  if (!start) return "";
  if (inProduction || !end) return `${start} – Present`;
  return start === end ? `${start}` : `${start} – ${end}`;
}

export function debounce<T extends (...args: never[]) => void>(fn: T, ms: number) {
  let timer: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
