import { ruleLabels } from './gameReleases';
import { permissionLabel } from './permissions';
import { classLabel } from './classLabel';
import { matchLabel } from './matchLabels';
import { formatCoin, formatDateTime, formatNumber } from './format';
import type { AdminAuditDto } from './types';

export const auditActions: Readonly<Record<string, string>> = {
  'admin.account.create': 'Tạo tài khoản quản trị',
  'admin.account.update': 'Cập nhật tài khoản quản trị',
  'admin.account.delete': 'Xóa tài khoản quản trị',
  'admin.password.update': 'Đổi mật khẩu quản trị',
  'admin.permissions.update': 'Cập nhật quyền truy cập',
  'faction.create': 'Tạo phe',
  'faction.update': 'Cập nhật phe',
  'giftcode.create': 'Tạo mã quà tặng',
  'giftcode.update': 'Cập nhật mã quà tặng',
  'character.create': 'Thêm nhân vật lịch sử',
  'character.update': 'Cập nhật nhân vật lịch sử',
  'character.delete': 'Xóa nhân vật lịch sử',
  'trait.create': 'Thêm nội tại tướng',
  'trait.update': 'Cập nhật nội tại tướng',
  'trait.delete': 'Xóa nội tại tướng',
  'hero.sp.trait': 'Tính lại điểm đội hình khi sửa nội tại',
  'release.create': 'Tạo bản nháp luật',
  'release.policy.update': 'Cập nhật giới hạn thông số',
  'admin.owner.bootstrap': 'Thiết lập Super Admin',
  'release.update': 'Cập nhật bản nháp luật',
  'release.import_catalog': 'Sao chép danh mục vào bản nháp',
  'release.publish': 'Phát hành phiên bản luật',
  'release.sync_sp': 'Đồng bộ điểm đội hình khi phát hành',
  'release.hero_sp': 'Chỉnh điểm đội hình tướng trong bản nháp',
  'hero.create': 'Thêm tướng',
  'hero.update': 'Cập nhật tướng',
  'hero.faction.set': 'Cập nhật phe của tướng',
  'hero.price.update': 'Đổi giá bán tướng',
  'hero.shop.set': 'Đổi trạng thái hiển thị trong cửa hàng',
  'player.ban': 'Khóa tài khoản người chơi',
  'player.unban': 'Mở khóa tài khoản người chơi',
  'player.coins.adjust': 'Điều chỉnh số dư xu',
  'player.hero.grant': 'Cấp tướng',
  'player.hero.revoke': 'Thu hồi tướng',
  'price.update': 'Đổi giá bán vật phẩm',
  'skill.update': 'Cập nhật kỹ năng',
  'skill.timing.update': 'Cập nhật thời lượng kỹ năng'
};

export const auditEntities: Readonly<Record<string, string>> = {
  admin: 'Tài khoản quản trị', player: 'Người chơi', hero: 'Tướng', faction: 'Phe',
  historical_character: 'Nhân vật lịch sử', game_release: 'Phiên bản luật', gameplay_parameter_policy: 'Giới hạn thông số',
  gift_code: 'Mã quà tặng', team_skill: 'Kỹ năng đội', hero_trait: 'Nội tại tướng',
  cosmetic: 'Vật phẩm trang trí', board_cosmetic: 'Bàn cờ', piece_cosmetic: 'Bộ quân'
};

export const auditGroups = {
  hero: 'Tướng',
  skill: 'Kỹ năng',
  coin: 'Xu',
  giftcode: 'Mã quà tặng',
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
  isSuperAdmin: 'Super Admin', ...ruleLabels, rulesetId: 'Mã bộ luật', release: 'Phiên bản luật', heroes: 'Danh sách tướng', characters: 'Nhân vật lịch sử',
  traits: 'Nội tại tướng', heroTraits: 'Nội tại tướng', teamSkills: 'Kỹ năng đội', skills: 'Kỹ năng',
  parameterPolicy: 'Giới hạn thông số', configuration: 'Thông số luật chơi', balance: 'Số dư',
  balanceSnapshot: 'Danh mục đã chốt', publishedAt: 'Ngày phát hành', createdAt: 'Ngày tạo',
  updatedAt: 'Ngày cập nhật', version: 'Phiên bản', id: 'Mã nhận diện', implementationKey: 'Mã cơ chế',
  parameters: 'Thông số', minClientVersion: 'Phiên bản trò chơi tối thiểu', changelogTitle: 'Tiêu đề cập nhật',
  changelogBody: 'Nội dung cập nhật', releaseId: 'Mã phiên bản luật', schemaVersion: 'Phiên bản cấu trúc',
  name: 'Tên', displayName: 'Tên hiển thị', code: 'Mã', email: 'Email', description: 'Mô tả',
  status: 'Trạng thái', isEnabled: 'Trạng thái sử dụng', isInShop: 'Hiển thị trong cửa hàng',
  isStarter: 'Cấp ban đầu', isActive: 'Trạng thái mã quà tặng', deleted: 'Đã xóa',
  amount: 'Mức điều chỉnh', coinPrice: 'Giá bán (xu)', setupPoints: 'Điểm đội hình',
  maxUses: 'Số lần sử dụng tối đa', cooldownTurns: 'Hồi chiêu', expiresAt: 'Hạn sử dụng',
  maxRedemptions: 'Tổng số lượt nhận tối đa', maxPerPlayer: 'Giới hạn mỗi người chơi',
  rewardKind: 'Loại phần thưởng', rewardQuantity: 'Số lượng phần thưởng', rewardHeroId: 'Mã tướng thưởng',
  heroCode: 'Mã tướng', heroId: 'Mã tướng', classCode: 'Loại quân', assetKey: 'Mã tài nguyên',
  traitId: 'Mã nội tại', characterId: 'Mã nhân vật', factions: 'Phe', permissions: 'Quyền truy cập',
  rewardCoins: 'Xu thưởng', rewardHeroIds: 'Tướng thưởng', audience: 'Người được nhận quà',
  usageMode: 'Hình thức sử dụng', playerIds: 'Người chơi nhận mã', data: 'Thông tin đã ghi nhận'
};

const options: Readonly<Record<string, readonly [string, string]>> = {
  isEnabled: ['Đã tắt', 'Đã bật'],
  isInShop: ['Đang ẩn', 'Đang hiện'],
  isStarter: ['Không cấp', 'Cấp khi đăng ký'],
  isActive: ['Đã ngừng sử dụng', 'Đang có hiệu lực']
};

type Snapshot = Record<string, unknown>;
type Change = { key: string; label: string; before: string | null; after: string | null };

function object(value: unknown): Snapshot {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Snapshot : {};
}

function snapshot(row: AdminAuditDto, value: unknown): Snapshot {
  if (row.action === 'release.sync_sp' && Array.isArray(value)) {
    return Object.fromEntries(value.map(item => {
      const hero = object(item);
      return ['setupPoints:' + hero.id, hero.setupPoints];
    }));
  }
  if (row.entityType === 'gameplay_parameter_policy') {
    return Object.fromEntries(Object.entries(object(object(value).policy)).map(([name, limit]) => {
      const p = object(limit);
      return [name, String(p.minimum) + '–' + String(p.maximum) + ' (bước ' + String(p.step) + ')'];
    }));
  }
  if (row.entityType === 'game_release' && object(value).release) {
    const { release, ...rest } = object(value);
    const { configuration, ...metadata } = object(release);
    return { ...rest, ...metadata, ...object(configuration) };
  }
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
  if (Array.isArray(value) && value.some(item => item !== null && typeof item === 'object')) {
    const units: Record<string, string> = {
      heroes: 'tướng', traits: 'nội tại', heroTraits: 'nội tại', characters: 'nhân vật',
      skills: 'kỹ năng', teamSkills: 'kỹ năng', factions: 'phe'
    };
    return `${formatNumber(value.length)} ${Object.hasOwn(units, key) ? units[key] : 'mục'}`;
  }
  if (Array.isArray(value)) return value.length
    ? value.map(item => display(key, item)).join(', ')
    : 'Không có';
  if (typeof value === 'boolean') return (Object.hasOwn(options, key) ? options[key]?.[Number(value)] : undefined) ?? (value ? 'Có' : 'Không');
  if (key === 'release' && typeof object(value).version === 'string') return String(object(value).version);
  if (typeof value !== 'string' && typeof value !== 'number') return 'Xem chi tiết trong phần dữ liệu gốc';
  if (typeof value === 'string') {
    if (key === 'permissions') return permissionLabel(value)[0];
    if (key === 'classCode') return classLabel(value);
    if (key === 'factions') return matchLabel('faction', value);
    if (key === 'rewardKind') return matchLabel('reward', value);
    if (key === 'usageMode' || key === 'audience') return matchLabel(key, value);
  }
  if (key === 'status' && value === 'draft') return 'Bản nháp';
  if (key === 'status' && value === 'published') return 'Đã phát hành';
  if (key === 'status' && value === 'active') return 'Đang hoạt động';
  if (key === 'status' && value === 'disabled') return 'Đã khóa';
  if (key === 'amount' || key === 'balance' || key === 'coinPrice' || key === 'rewardCoins') {
    const coin = formatCoin(value);
    return `${key === 'amount' && /^\d*[1-9]\d*$/.test(String(value)) ? '+' : ''}${coin} xu`;
  }
  if (['expiresAt', 'createdAt', 'publishedAt', 'updatedAt'].includes(key) && typeof value === 'string') return formatDateTime(value);
  if (typeof value === 'number') return formatNumber(value) + (key === 'cooldownTurns' ? ' lượt chung' : key === 'maxUses' ? ' lần/trận' : '');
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
    const previous = display(key, before[key]);
    const current = display(key, after[key]);
    changes.push({
      key, label: key.startsWith('setupPoints:') ? 'Điểm đội hình của tướng ' + shortAuditId(key.slice(12))
        : Object.hasOwn(fieldLabels, key) ? fieldLabels[key]! : 'Thông tin khác',
      before: previous, after: previous === current ? 'Đã cập nhật nội dung' : current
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
      before: display(key === 'maxUses' ? key : 'cooldownTurns', oldTimer?.value),
      after: display(key === 'maxUses' ? key : 'cooldownTurns', newTimer?.value)
    });
  }

  const knownAction = Object.hasOwn(auditActions, row.action) ? auditActions[row.action] : undefined;
  const entity = Object.hasOwn(auditEntities, row.entityType) ? auditEntities[row.entityType] : 'Mục khác';
  const target = after.version ?? before.version ?? after.displayName ?? before.displayName ?? after.name ?? before.name ?? after.code ?? before.code;
  const action = row.action === 'hero.shop.set' && typeof after.isInShop === 'boolean'
    ? after.isInShop ? 'Hiện tướng trong cửa hàng' : 'Ẩn tướng khỏi cửa hàng'
    : knownAction ?? 'Thao tác quản trị';
  return { action, entity, target: typeof target === 'string' ? target : null, changes };
}

export function shortAuditId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}
