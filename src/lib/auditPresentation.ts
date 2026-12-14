import { formatCoin, formatDateTime } from './format';
import type { AdminAuditDto } from './types';

export const auditActions: Readonly<Record<string, string>> = {
  'admin.account.create': 'Tạo tài khoản quản trị',
  'admin.account.update': 'Cập nhật tài khoản quản trị',
  'admin.account.delete': 'Xóa tài khoản quản trị',
  'admin.password.update': 'Đổi mật khẩu quản trị',
  'admin.permissions.update': 'Cập nhật quyền truy cập',
  'faction.create': 'Tạo phe',
  'faction.update': 'Cập nhật phe',
  'giftcode.create': 'Tạo Gift Code',
  'giftcode.update': 'Cập nhật Gift Code',
  'character.create': 'Thêm nhân vật lịch sử',
  'character.update': 'Cập nhật nhân vật lịch sử',
  'character.delete': 'Xóa nhân vật lịch sử',
  'trait.create': 'Thêm Hero Trait',
  'trait.update': 'Cập nhật Hero Trait',
  'trait.delete': 'Xóa Hero Trait',
  'hero.sp.trait': 'Tính lại SP khi sửa Trait',
  'release.sync_sp': 'Đồng bộ SP khi phát hành',
  'release.hero_sp': 'Chỉnh SP Hero trong bản nháp',
  'hero.create': 'Thêm Hero',
  'hero.update': 'Cập nhật Hero',
  'hero.faction.set': 'Cập nhật phe của Hero',
  'hero.price.update': 'Cập nhật giá niêm yết',
  'hero.shop.set': 'Cập nhật niêm yết',
  'player.ban': 'Khóa tài khoản người chơi',
  'player.unban': 'Mở khóa tài khoản người chơi',
  'player.coins.adjust': 'Điều chỉnh số dư Coin',
  'player.hero.grant': 'Cấp Hero',
  'player.hero.revoke': 'Thu hồi Hero',
  'price.update': 'Cập nhật giá niêm yết',
  'skill.update': 'Cập nhật kỹ năng',
  'skill.timing.update': 'Cập nhật thời lượng kỹ năng'
};

export const auditEntities: Readonly<Record<string, string>> = {
  admin: 'Tài khoản quản trị', player: 'Người chơi', hero: 'Hero', faction: 'Phe',
  historical_character: 'Nhân vật lịch sử', game_release: 'Phiên bản luật',
  gift_code: 'Gift Code', team_skill: 'Kỹ năng đội', hero_trait: 'Nội tại Hero',
  cosmetic: 'Cosmetic', board_cosmetic: 'Bàn cờ', piece_cosmetic: 'Bộ quân'
};

export const auditGroups = {
  hero: 'Hero',
  skill: 'Kỹ năng',
  coin: 'Coin',
  giftcode: 'Gift Code',
  shop: 'Cửa hàng',
  player: 'Người chơi',
  faction: 'Phe',
  admin: 'Tài khoản quản trị'
};

export type AuditGroup = keyof typeof auditGroups;

function groupForAction(action: string): string {
  if (action === 'price.update' || action === 'hero.price.update' || action === 'hero.shop.set') return 'shop';
  if (action.startsWith('player.coins.')) return 'coin';
  return action.split('.')[0] ?? '';
}

export function auditActionOptions(group: AuditGroup | '') {
  return Object.entries(auditActions).filter(([action]) => !group || groupForAction(action) === group);
}

const fieldLabels: Readonly<Record<string, string>> = {
  name: 'Tên', displayName: 'Tên hiển thị', code: 'Mã', email: 'Email', description: 'Mô tả',
  status: 'Trạng thái tài khoản', isEnabled: 'Trạng thái sử dụng', isInShop: 'Niêm yết cửa hàng',
  isStarter: 'Cấp ban đầu', isActive: 'Trạng thái Gift Code', deleted: 'Đã xóa',
  balance: 'Số dư', amount: 'Mức điều chỉnh', coinPrice: 'Giá niêm yết', setupPoints: 'Điểm đội hình',
  maxUses: 'Số lần sử dụng tối đa', cooldownTurns: 'Hồi chiêu', expiresAt: 'Hạn sử dụng',
  maxRedemptions: 'Giới hạn lượt đổi', maxPerPlayer: 'Giới hạn mỗi người chơi',
  rewardKind: 'Loại phần thưởng', rewardQuantity: 'Số lượng phần thưởng', rewardHeroId: 'ID Hero thưởng',
  heroCode: 'Mã Hero', heroId: 'ID Hero', classCode: 'Loại quân', assetKey: 'Mã tài nguyên',
  traitId: 'ID nội tại', characterId: 'ID nhân vật', factions: 'Phe', permissions: 'Quyền truy cập',
  rewardCoins: 'Coin thưởng', rewardHeroIds: 'Hero thưởng', audience: 'Đối tượng nhận',
  usageMode: 'Hình thức sử dụng', playerIds: 'Người chơi nhận mã', data: 'Thông tin đã ghi nhận'
};

const options: Readonly<Record<string, readonly [string, string]>> = {
  isEnabled: ['Đã vô hiệu hóa', 'Khả dụng'],
  isInShop: ['Chưa niêm yết', 'Đã niêm yết'],
  isStarter: ['Không cấp', 'Cấp khi đăng ký'],
  isActive: ['Đã ngừng sử dụng', 'Đang có hiệu lực']
};

type Snapshot = Record<string, unknown>;
type Change = { key: string; label: string; before: string | null; after: string | null };

function object(value: unknown): Snapshot {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Snapshot : {};
}

function snapshot(row: AdminAuditDto, value: unknown): Snapshot {
  if (Array.isArray(value)) {
    const key = row.action === 'hero.faction.set' ? 'factions' : row.entityType === 'admin' ? 'permissions' : 'data';
    return { [key]: value.every(item => typeof item === 'string') ? [...value].sort() : value };
  }
  if (value === undefined || value === null) return {};
  return typeof value === 'object' ? object(value) : { data: value };
}

function display(key: string, value: unknown): string | null {
  if (value === undefined) return null;
  if (value === null) return 'Chưa thiết lập';
  if (Array.isArray(value)) return value.length
    ? value.map(item => display('', item)).join(', ')
    : 'Không có';
  if (typeof value === 'boolean') return (Object.hasOwn(options, key) ? options[key]?.[Number(value)] : undefined) ?? (value ? 'Có' : 'Không');
  if (typeof value !== 'string' && typeof value !== 'number') return 'Xem dữ liệu kỹ thuật';
  if (key === 'status' && value === 'active') return 'Hoạt động';
  if (key === 'status' && value === 'disabled') return 'Bị khóa';
  if (key === 'amount' || key === 'balance' || key === 'coinPrice' || key === 'rewardCoins') {
    const coin = formatCoin(value);
    return `${key === 'amount' && /^\d*[1-9]\d*$/.test(String(value)) ? '+' : ''}${coin} Coin`;
  }
  if (key === 'expiresAt' && typeof value === 'string') return formatDateTime(value);
  if (key === 'cooldownTurns') return `${value} lượt`;
  return String(value) || 'Trống';
}

function timers(value: unknown) {
  return new Map(Array.isArray(value) ? value.flatMap(item => {
    const timer = object(item);
    return typeof timer.key === 'string' ? [[timer.key, timer] as const] : [];
  }) : []);
}

export function auditPresentation(row: AdminAuditDto) {
  const before = snapshot(row, row.beforeData);
  const after = snapshot(row, row.afterData);
  const changes: Change[] = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (key === 'revision' || key === 'timers' || JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
    changes.push({
      key, label: Object.hasOwn(fieldLabels, key) ? fieldLabels[key]! : key,
      before: display(key, before[key]), after: display(key, after[key])
    });
  }
  const oldTimers = timers(before.timers);
  const newTimers = timers(after.timers);
  for (const key of new Set([...oldTimers.keys(), ...newTimers.keys()])) {
    const oldTimer = oldTimers.get(key);
    const newTimer = newTimers.get(key);
    if (oldTimer?.value === newTimer?.value) continue;
    changes.push({
      key: `timer:${key}`, label: String(newTimer?.label ?? oldTimer?.label ?? key),
      before: display('cooldownTurns', oldTimer?.value), after: display('cooldownTurns', newTimer?.value)
    });
  }

  const knownAction = Object.hasOwn(auditActions, row.action) ? auditActions[row.action] : undefined;
  const entity = Object.hasOwn(auditEntities, row.entityType) ? auditEntities[row.entityType] : row.entityType;
  const target = after.displayName ?? before.displayName ?? after.name ?? before.name ?? after.code ?? before.code;
  const action = row.action === 'hero.shop.set' && typeof after.isInShop === 'boolean'
    ? after.isInShop ? 'Niêm yết Hero' : 'Gỡ niêm yết Hero'
    : knownAction ?? 'Thao tác quản trị';
  return { action, entity, target: typeof target === 'string' ? target : null, changes };
}

export function shortAuditId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}
