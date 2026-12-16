import { formatCoin, formatNumber } from './format.ts';

export function positiveInteger(value: string): number {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > 2147483647)
    throw new Error('Nhập số nguyên từ 1 đến 2.147.483.647.');
  return Number(value);
}
export function optionalLimit(value: string): number | null { return value.trim() === '' ? null : positiveInteger(value); }
export function localDateTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
export function giftState(code: { isActive: boolean; startsAt: string; expiresAt: string | null; maxRedemptions: number | null; redemptionCount: number }, now = Date.now()): string {
  if (!code.isActive) return 'Đã ngừng sử dụng';
  if (now < Date.parse(code.startsAt)) return 'Chưa bắt đầu';
  if (code.expiresAt && now >= Date.parse(code.expiresAt)) return 'Hết hạn';
  if (code.maxRedemptions !== null && code.redemptionCount >= code.maxRedemptions) return 'Hết lượt quy đổi';
  return 'Đang có hiệu lực';
}

export function rewardSummary(code: { rewardKind: string; rewardQuantity: number; rewards?: { coinAmount: number; heroes: { heroName: string }[] } | null }): string {
  if (!code.rewards || code.rewardKind === 'cosmetic') return code.rewardKind === 'coin' ? `${formatCoin(code.rewardQuantity)} Coin` : `${code.rewardKind} ×${formatNumber(code.rewardQuantity)}`;
  return [code.rewards.coinAmount > 0 ? `${formatCoin(code.rewards.coinAmount)} Coin` : '', ...code.rewards.heroes.map(h => h.heroName)].filter(Boolean).join(' + ') || 'Không có quà';
}
