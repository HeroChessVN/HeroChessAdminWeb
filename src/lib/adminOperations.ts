import type { AdminBatchPriceResultDto } from './types.ts';
export type LookupItem = { id: string; type: string; name: string; hint?: string };
export const lookupKey = (type: string, id: string) => type + ':' + id.toLowerCase();
export function searchText(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .trim();
}
export function matchesLookup(items: LookupItem[], query: string) {
  const terms = searchText(query).split(/\s+/);
  return items.filter((item) => {
    const text = searchText([item.name, item.hint, item.id].join(' '));
    return terms.every((word) => text.includes(word));
  });
}
export function dateRange(days: number, now = Date.now()) {
  if (!days) return { from: '', to: '' };
  const day = 86400000;
  const today = new Date(now + 7 * 3600000);
  const from = new Date(today.getTime() - (days - 1) * day).toISOString().slice(0, 10);
  return { from: from + 'T00:00', to: today.toISOString().slice(0, 10) + 'T23:59' };
}
export type PriceLine = { heroId: string; name: string; before: string; coinPrice: string };
type Result = AdminBatchPriceResultDto['results'][number];
export type PriceResult = PriceLine & { result: Result };
export function mergeResults(existing: PriceResult[], sent: PriceLine[], results: Result[]) {
  const rows = new Map(existing.map((row) => [row.heroId, row]));
  const responses = new Map(results.map((r) => [r.heroId, r]));
  for (const item of sent) {
    const result = responses.get(item.heroId) ?? {
      heroId: item.heroId,
      succeeded: false,
      coinPrice: null,
      errorCode: 'MISSING_RESULT',
      errorMessage: 'Chưa có kết quả. Kiểm tra giá trước khi thử lại.'
    };
    rows.set(item.heroId, { ...item, result });
  }
  return [...rows.values()];
}
export function retryPrices(rows: PriceResult[]) {
  return rows
    .filter((r) => !r.result.succeeded && r.result.errorCode !== 'MISSING_RESULT')
    .map(({ heroId, coinPrice }) => ({ heroId, coinPrice }));
}
export function priceDelta(before: string, after: string) {
  const difference = Number(after) - Number(before);
  if (!after || !Number.isSafeInteger(difference)) return '';
  if (!difference) return 'Không đổi';
  const amount = (difference > 0 ? '+' : '') + difference.toLocaleString('vi-VN') + ' xu';
  const percent = Number(before)
    ? (difference / Number(before)).toLocaleString('vi-VN', {
        style: 'percent',
        signDisplay: 'always',
        maximumFractionDigits: 1
      })
    : '';
  return percent ? amount + ' (' + percent + ')' : amount;
}
