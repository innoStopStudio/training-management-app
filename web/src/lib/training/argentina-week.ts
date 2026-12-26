/** Semana de lunes a lunes, interpretada en Argentina (UTC−03:00).
 * Se evalúa en el servidor durante la solicitud, nunca al prerenderizar. */
export function argentinaWeek(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (key: string) => Number(parts.find((p) => p.type === key)?.value);
  const date = new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
  const weekDay = date.getUTCDay();
  const previousMonday = weekDay === 0 ? 6 : weekDay - 1;
  date.setUTCDate(date.getUTCDate() - previousMonday);
  const start = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}
