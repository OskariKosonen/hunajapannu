import { formatNumber } from "./format";

/**
 * What the data adds up to, as sentences.
 *
 * Each finding needs its own denominator to exist, and says nothing when the
 * numbers are missing or too small to mean anything: a fresh database should
 * show no findings rather than "1 of 1 networks sent half of all attacks".
 *
 * `parts` alternates plain text and { strong } figures so the component never
 * has to find the number inside a string.
 */

const percent = (part, whole) => `${Math.round((part / whole) * 100)}%`;

export function concentrationFinding(d) {
  const half = d?.thresholds?.find((t) => t.share === 0.5)?.networks;
  // Below a few dozen networks the split says more about the sample than the internet.
  if (!half || !(d.networks >= 50)) return null;
  return {
    id: "concentration",
    view: "origins",
    link: "Origins",
    parts: [
      { strong: `${formatNumber(half)} of ${formatNumber(d.networks)}` },
      ` networks sent half of all attacks.`,
    ],
  };
}

export function passwordFinding(d) {
  if (!(d?.attempts >= 1000) || !d.kinds?.same) return null;
  return {
    id: "passwords",
    view: "credentials",
    link: "Credentials",
    parts: [
      { strong: percent(d.kinds.same, d.attempts) },
      ` of login attempts use the username again as the password, like admin / admin.`,
    ],
  };
}

export function clientFinding(d) {
  const top = d?.hassh?.reduce((a, b) => (b.ips > (a?.ips ?? 0) ? b : a), null);
  if (!(top?.ips >= 20) || !(top.countries >= 3)) return null;
  return {
    id: "clients",
    view: "botnet",
    link: "Botnet",
    parts: [
      { strong: `${formatNumber(top.ips)} addresses in ${formatNumber(top.countries)} countries` },
      ` used an identical SSH client in the past ${d.days} days.`,
    ],
  };
}

export function commandFinding(rows) {
  const top = rows?.[0];
  const total = Number(top?.total);
  // Only for the command it describes; another one would need another sentence.
  if (!(total >= 1000) || !/^uname\b/.test(top.command)) return null;
  return {
    id: "commands",
    view: "commands",
    link: "Commands",
    parts: [
      { strong: `${formatNumber(total)} times` },
      `, a bot's command was the same one: uname, which asks what kind of system it has reached.`,
    ],
  };
}

export const findingsFrom = ({ concentration, anatomy, clients, commands }) =>
  [
    concentrationFinding(concentration),
    passwordFinding(anatomy),
    clientFinding(clients),
    commandFinding(commands),
  ].filter(Boolean);
