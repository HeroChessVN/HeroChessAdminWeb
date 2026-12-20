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
  if (code.maxRedemptions !== null && code.redemptionCount >= code.maxRedemptions) return 'Hết lượt nhận quà';
  return 'Đang có hiệu lực';
}

export function rewardSummary(code: { rewardKind: string; rewardQuantity: number; rewards?: { coinAmount: number; heroes: { heroName: string }[] } | null }): string {
  if (!code.rewards || code.rewardKind === 'cosmetic') {
    const quantity = code.rewardQuantity.toLocaleString('vi-VN');
    if (code.rewardKind === 'coin') return `${quantity} xu`;
    const label = code.rewardKind === 'cosmetic' ? 'Vật phẩm trang trí' : code.rewardKind === 'hero' ? 'Tướng' : 'Gói quà';
    return `${label} ×${quantity}`;
  }
  return [code.rewards.coinAmount > 0 ? `${code.rewards.coinAmount.toLocaleString('vi-VN')} xu` : '', ...code.rewards.heroes.map(h => h.heroName)].filter(Boolean).join(' + ') || 'Không có quà';
}
