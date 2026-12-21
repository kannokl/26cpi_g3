// グループの週は端末のタイムゾーンに依存せず、日本時間の月曜 00:00 で区切る。
const DAY = 86_400_000;
const JST = 9 * 3_600_000;
export function weekKey(now: number = Date.now()): string {
  const d = new Date(now + JST);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}
export function shiftWeek(key: string, offset: number): string {
  return new Date(Date.parse(`${key}T00:00:00Z`) + offset * 7 * DAY).toISOString().slice(0, 10);
}
export function weekLabel(key: string): string {
  const end = new Date(Date.parse(`${key}T00:00:00Z`) + 6 * DAY).toISOString().slice(0, 10);
  return `${key.replaceAll('-', '/')} 〜 ${end.replaceAll('-', '/')}（日本時間）`;
}
