export const comparisonMinimum = 10;
export const enoughData = (count: number) => count >= comparisonMinimum;
export const sampleLabel = (count: number) => enoughData(count) ? 'Đủ dữ liệu' : 'Chưa đủ dữ liệu';

export type HeroTrendDay = { day: string; lineups: number; picks: number; matches?: number; draws?: number; wins: number; decided: number };
export type MatchTrendDay = { day: string; matches: number; draws?: number; wins: number; decided: number };
export type Unit = 'day' | 'week' | 'month';
export const units = { day: 'Ngày', week: 'Tuần', month: 'Tháng' };
const dayMs = 86400000;
const asDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const vnDay = (iso: string) => asDay(Date.parse(iso) + 7 * 3600000);
export const dateLabel = (day: string) => day.split('-').reverse().join('/');
export function dateSpan(start: string, end: string) {
  const from = vnDay(start), to = vnDay(end);
  return from === to ? dateLabel(from) : dateLabel(from) + ' – ' + dateLabel(to);
}
const percent = (n: number, total: number) => total > 0 ? n * 100 / total : null;

// Dates from the API are already calendar dates in Vietnam. Use UTC for date arithmetic only.
export function buckets(rows: (HeroTrendDay | MatchTrendDay)[], unit: Unit, from?: string, to?: string) {
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last) return [];
  const start = from ? vnDay(from) : first.day;
  const end = to ? vnDay(to) : last.day;
  const result = [];
  let index = 0;
  while (index < rows.length && rows[index]!.day < start) index++;
  for (let cursor = Date.parse(start); cursor <= Date.parse(end);) {
    const d = new Date(cursor);
    const next = unit === 'month' ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
      : cursor + dayMs * (unit === 'week' ? 7 - (d.getUTCDay() + 6) % 7 : 1);
    const until = asDay(Math.min(next - dayMs, Date.parse(end)));
    let wins = 0, decided = 0, picks = 0, lineups = 0, matches = 0, draws = 0;
    while (index < rows.length && rows[index]!.day <= until) {
      const row = rows[index++]!;
      wins += row.wins;
      decided += row.decided;
      matches += row.matches ?? 0;
      draws += row.draws ?? 0;
      if ('lineups' in row) {
        picks += row.picks;
        lineups += row.lineups;
      }
    }
    const day = asDay(cursor);
    result.push({ day, until, wins, draws, decided, picks, lineups, matches,
      win: percent(wins, decided), pick: percent(picks, lineups) });
    cursor = next;
  }
  return result;
}


export type Bucket = ReturnType<typeof buckets>[number];
export function total(points: Bucket[]) {
  const sum = (key: 'wins' | 'decided' | 'picks' | 'matches' | 'lineups') =>
    points.reduce((n, p) => n + p[key], 0);
  const wins = sum('wins'), decided = sum('decided'), picks = sum('picks'), lineups = sum('lineups');
  return { wins, decided, picks, lineups, matches: sum('matches'), win: percent(wins, decided), pick: percent(picks, lineups) };
}

export function windowFor(day: string, until: string, range: { from?: string; to?: string }) {
  const start = day + 'T00:00:00+07:00';
  const end = until + 'T23:59:59.999999+07:00';
  return {
    from: range.from && Date.parse(range.from) > Date.parse(start) ? range.from : start,
    to: range.to && Date.parse(range.to) <= Date.parse(end) ? range.to : end
  };
}

// Evenly spaced labels: every point when they fit, otherwise every nth one.
export function tickIndexes(count: number, limit: number) {
  const step = Math.max(1, Math.ceil(count / limit));
  return Array.from({ length: Math.ceil(count / step) }, (_, i) => i * step);
}

export const minimumLinePoints = 3;

// Ignore empty margins, but never suggest a continuous trend across a missing interval.
export function automaticChart(series: { values: (number | null)[] }[]): 'bar' | 'line' {
  const continuous = series.every(({ values }) => {
    const first = values.findIndex(v => v !== null);
    let last = values.length - 1;
    while (last >= 0 && values[last] === null) last--;
    return first >= 0 && last - first + 1 >= minimumLinePoints && !values.slice(first, last + 1).includes(null);
  });
  return series.length && continuous ? 'line' : 'bar';
}
