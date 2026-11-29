import { Temporal } from "@js-temporal/polyfill";
import type { Entry } from "./model";
export function instant(date: string, time: string, zone: string) {
  return Temporal.ZonedDateTime.from(`${date}T${time}[${zone}]`, {
    disambiguation: "reject",
  }).epochMilliseconds;
}
export function entryBounds(e: Entry) {
  const start = instant(e.date, e.start || "09:00", e.zone);
  const end = e.end
    ? instant(e.endDate || e.date, e.end, e.endZone || e.zone)
    : start + e.duration * 60000;
  if (end <= start) throw Error("End must be after start.");
  return { start, end };
}
export function minutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export function formatTravelDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = String(minutes % 60).padStart(2, "0");
  return `${hours}:${remainder} hours`;
}

export function formatTime(value: string) {
  if (!value) return "Any time";
  const [h, m] = value.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

// Keep an explicit end consistent when a user changes the duration in the simple form.
export function entryWithDuration(entry: Entry, duration: number): Entry {
  const next = { ...entry, duration };
  if (
    entry.date &&
    entry.start &&
    entry.end &&
    Number.isInteger(duration) &&
    duration > 0
  ) {
    const end = Temporal.Instant.fromEpochMilliseconds(
      instant(entry.date, entry.start, entry.zone) + duration * 60000,
    ).toZonedDateTimeISO(entry.endZone || entry.zone);
    next.endDate = end.toPlainDate().toString();
    next.end = `${String(end.hour).padStart(2, "0")}:${String(end.minute).padStart(2, "0")}`;
  }
  return next;
}
