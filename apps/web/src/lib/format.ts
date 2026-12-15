import type { Sex, Speaker } from "./types";

const SEX_LABELS: Record<Sex, string> = { FEMALE: "Female", MALE: "Male", OTHER: "Other" };

export function sexLabel(sex: Sex) {
  return SEX_LABELS[sex];
}

export function ageFrom(dateOfBirth: string, today = new Date()) {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  let age = today.getFullYear() - year;
  const beforeBirthday =
    today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day);
  if (beforeBirthday) age -= 1;
  return age;
}

export function greeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** "Dr. Avery Chen" → "Dr. Chen" */
export function formalName(name: string) {
  const parts = name.trim().split(/\s+/);
  const hasTitle = /^dr\.?$/i.test(parts[0] ?? "");
  const surname = parts[parts.length - 1];
  return hasTitle && parts.length > 1 ? `Dr. ${surname}` : name;
}

export function initials(name: string) {
  const parts = name
    .replace(/^dr\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

const DAY_MS = 86_400_000;

/** "Today", "Yesterday", "Mon", or "Mar 2" / "Mar 2, 2024" for older dates. */
export function relativeDay(iso: string, now = new Date()) {
  const date = new Date(iso);
  const days = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 1 && days < 7) return date.toLocaleDateString(undefined, { weekday: "long" });
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}

export function timeOfDay(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function longDate(now = new Date()) {
  return now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** Seconds as a media clock: "0:07", "12:30", "1:02:05". */
export function clock(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function speakerLabel(speaker: Speaker) {
  return speaker === "DOCTOR" ? "Doctor" : "Patient";
}

/** "Mar 2, 2026 at 4:20 PM" */
export function dateTime(iso: string) {
  const date = new Date(iso);
  const day = date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  return `${day} at ${timeOfDay(iso)}`;
}
