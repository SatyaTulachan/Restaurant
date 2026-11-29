// All business times are Asia/Kathmandu wall-clock strings from the API, e.g. "2026-11-29T18:30:00".

export function money(value) {
  const n = Number(value || 0);
  return "Rs " + n.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function ktmToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kathmandu" }).format(new Date());
}

export function addDays(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Epoch ms of a Kathmandu wall-clock string, independent of the browser's own timezone. */
export function ktmMillis(s) {
  return Date.parse(s.slice(0, 19) + "+05:45");
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDateTime(s) {
  if (!s) return "—";
  const [d, t] = s.slice(0, 16).split("T");
  const [y, m, day] = d.split("-").map(Number);
  let [h, min] = t.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${day} ${MONTHS[m - 1]} ${y}, ${h}:${String(min).padStart(2, "0")} ${ap}`;
}

export function fmtTime(s) {
  return s ? fmtDateTime(s).split(", ")[1] : "—";
}

export function fmtDate(d) {
  const [y, m, day] = d.split("-").map(Number);
  return `${day} ${MONTHS[m - 1]} ${y}`;
}

export function elapsed(s, now = Date.now()) {
  if (!s) return "";
  const mins = Math.max(0, Math.floor((now - ktmMillis(s)) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ${mins % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function elapsedMinutes(s, now = Date.now()) {
  return Math.max(0, Math.floor((now - ktmMillis(s)) / 60000));
}

export function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });
}

export const label = (s) => (s ? s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase()) : "");
