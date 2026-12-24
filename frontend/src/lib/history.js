import { LOCALE, formatNumber } from "./format";

/**
 * Everything the History view derives from the daily series. The API sends
 * days as 'YYYY-MM-DD' in UTC, and they stay strings and stay UTC here: the
 * formatters in lib/format.js convert to the viewer's timezone, which would
 * label every day as the one before for anyone west of Greenwich.
 */

const utc = (day) => new Date(`${day}T00:00:00Z`);

const dayFormat = (options) => {
  const f = new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", ...options });
  return (day) => (day ? f.format(utc(day)) : "—");
};

/** 6 Sept 2026 */
export const formatDay = dayFormat({ day: "numeric", month: "short", year: "numeric" });
/** Sunday, 6 September 2026, for the readout and screen readers. */
export const formatFullDay = dayFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const formatDayMonth = dayFormat({ day: "numeric", month: "short" });
const formatMonth = dayFormat({ month: "short" });
const formatYear = dayFormat({ year: "numeric" });

/** "12 to 14 Aug 2026", "30 Oct to 2 Nov 2026", or one date for one day. */
export function formatSpanOfDays(from, to) {
  if (from === to) return formatDay(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} to ${formatDay(to)}`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${formatDayMonth(from)} to ${formatDay(to)}`;
  return `${formatDay(from)} to ${formatDay(to)}`;
}

export const RANGES = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "all", label: "All" },
];

export const METRICS = [
  { value: "events", label: "Events", title: "Events per day", unit: ["event", "events"] },
  { value: "logins", label: "Logins", title: "Login attempts per day", unit: ["login attempt", "login attempts"] },
  { value: "commands", label: "Commands", title: "Commands typed per day", unit: ["command", "commands"] },
  {
    value: "uniqueIps",
    label: "Addresses",
    title: "Attacking addresses per day",
    unit: ["address", "addresses"],
  },
];

export const countOf = (n, [one, many]) => `${formatNumber(n)} ${n === 1 ? one : many}`;

/** The last `range` days; anything that is not a number of days is all of them. */
export function sliceRange(days, range) {
  const n = Number(range);
  return Number.isInteger(n) && n > 0 ? days.slice(-n) : days;
}

/**
 * Runs of consecutive days sharing a state, as index pairs. The line is drawn
 * per run of counted days, so it stops at a gap instead of bridging it.
 */
export function runsOf(days, state) {
  const runs = [];
  days.forEach((d, i) => {
    if (d.state !== state) return;
    const last = runs[runs.length - 1];
    if (last && last.end === i - 1) last.end = i;
    else runs.push({ start: i, end: i });
  });
  return runs;
}

/**
 * How many days one bar of the year chart stands for. A bar and the gap beside
 * it need about two pixels between them, so on a phone a year is in weeks.
 */
export const daysPerBar = (width, days) => (width / Math.max(days, 1) >= 1.8 ? 1 : 7);

/**
 * Where the x-axis gets its labels: the first of the month once the range
 * covers a few of them, evenly spaced days below that. January carries the
 * year, and so does the first label when no January is among them.
 */
export function axisLabels(days, maxLabels) {
  if (days.length === 0) return [];
  const months = days.map((d, i) => ({ day: d.day, i })).filter((d) => d.day.endsWith("-01"));
  if (months.length < 4) {
    const step = Math.max(1, Math.ceil(days.length / maxLabels));
    return days
      .map((d, i) => ({ i, text: formatDayMonth(d.day) }))
      .filter((l) => l.i % step === 0);
  }
  // Steps that divide twelve, so the same months are labelled every year.
  const step = [1, 2, 3, 4, 6, 12].find((s) => months.length / s <= maxLabels) ?? 12;
  const kept = months.filter((m) => (Number(m.day.slice(5, 7)) - 1) % step === 0);
  const hasJanuary = kept.some((m) => m.day.slice(5, 7) === "01");
  return kept.map((m, k) => ({
    i: m.i,
    text:
      m.day.slice(5, 7) === "01" || (!hasJanuary && k === 0)
        ? `${formatMonth(m.day)} ${formatYear(m.day)}`
        : formatMonth(m.day),
  }));
}

/**
 * Pushes numbered markers apart where they would overlap: left to right, each
 * at least `gap` after the one before, then back in from the right edge.
 */
export function spreadMarkers(xs, gap, max) {
  const out = [];
  xs.forEach((x, i) => out.push(i === 0 ? x : Math.max(x, out[i - 1] + gap)));
  for (let i = out.length - 1; i >= 0; i--) {
    const limit = i === out.length - 1 ? max : out[i + 1] - gap;
    out[i] = Math.min(out[i], limit);
  }
  return out;
}

/** The incident a day falls in, if any. */
export const incidentOn = (incidents, day) => incidents.find((i) => day >= i.from && day <= i.to) ?? null;

/**
 * What the data holds for an incident's days: which are missing, and whether
 * that is known yet. Read from the series and never assumed, because an outage
 * whose log was replayed afterwards leaves no gap at all.
 */
export function coverage(incident, days) {
  const own = days.filter((d) => d.day >= incident.from && d.day <= incident.to);
  const missing = own.filter((d) => d.state === "empty").map((d) => d.day);
  if (own.length === 0 || own.some((d) => d.state === "pending")) return { state: "unknown", missing };
  return { state: missing.length > 0 ? "missing" : "complete", missing };
}

/** Consecutive days folded into spans: "12 to 14 Aug 2026 and 20 Aug 2026". */
export function describeDays(list) {
  const spans = [];
  for (const day of list) {
    const last = spans[spans.length - 1];
    if (last && utc(day) - utc(last.to) === 86_400_000) last.to = day;
    else spans.push({ from: day, to: day });
  }
  return spans.map((s) => formatSpanOfDays(s.from, s.to)).join(", ").replace(/, ([^,]*)$/, " and $1");
}

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const median = (values) => {
  const v = [...values].sort((a, b) => a - b);
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
};

/**
 * The median finished day for each weekday, Monday first. Medians, because one
 * botnet hammering for an afternoon would decide a mean by itself.
 *
 * Null until every weekday has a few days behind it.
 */
export function weekdayPattern(days, today, metric = "events") {
  const byWeekday = WEEKDAYS.map(() => []);
  for (const d of days) {
    if (d.state === "counted" && d.day < today) byWeekday[(utc(d.day).getUTCDay() + 6) % 7].push(d[metric]);
  }
  if (byWeekday.some((v) => v.length < 4)) return null;
  const rows = byWeekday.map((v, i) => ({ name: WEEKDAYS[i], median: Math.round(median(v)), days: v.length }));
  const ranked = [...rows].sort((a, b) => b.median - a.median);
  const top = ranked[0];
  const bottom = ranked[ranked.length - 1];
  return { rows, top, bottom, spread: bottom.median > 0 ? top.median / bottom.median - 1 : null };
}

// With some fifty days behind each median, chance alone can put close to a
// fifth between the busiest weekday and the quietest. Below this it is not a
// pattern.
const NOTICEABLE = 0.25;

/** Do the attackers keep a working week? A sentence, or "" while it is too early to say. */
export function weekdaySentence(pattern) {
  if (!pattern || pattern.spread == null) return "";
  const { top, bottom, spread } = pattern;
  const more = `${Math.round(spread * 100)}%`;
  return spread < NOTICEABLE
    ? `There is hardly a weekly rhythm: the busiest weekday, ${top.name}, is only ${more} above the quietest, ${bottom.name}.`
    : `${top.name} is the busiest weekday, ${more} above ${bottom.name}, the quietest.`;
}
