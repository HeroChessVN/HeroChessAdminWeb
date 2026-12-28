// Quyền nghiệp vụ từ /admin/me. Cờ Super Admin độc lập với wildcard.
export const PERMISSION_READ = 'read';
export const PERMISSION_HERO = 'hero';
export const PERMISSION_SHOP = 'shop';
export const PERMISSION_PLAYER = 'player';
export const PERMISSION_GIFTCODE = 'giftcode';
export const PERMISSION_ANALYTICS = 'analytics';
export const PERMISSION_RULESET = 'ruleset';
export const PERMISSION_AUDIT = 'audit';
export const PERMISSION_ADMIN = 'admin';
export const PERMISSION_WILDCARD = '*';

export const ALL_PERMISSIONS = [
  PERMISSION_READ,
  PERMISSION_HERO,
  PERMISSION_SHOP,
  PERMISSION_PLAYER,
  PERMISSION_GIFTCODE,
  PERMISSION_ANALYTICS,
  PERMISSION_RULESET,
  PERMISSION_AUDIT,
  PERMISSION_ADMIN
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

// PermissionSet: quyền đã biết của admin hiện tại; null = chưa xác định (chưa lấy được hoặc bị 403).
export type PermissionSet = ReadonlySet<string> | null;

// hasPermission: quyền ghi của một miền cũng cho đọc miền đó (khớp AccountPolicies.HasPermissionAsync).
// Với `read`: chỉ mở miền dashboard, KHÔNG mở các miền khác (khớp code backend).
export function hasPermission(permissions: PermissionSet, domain: string): boolean {
  if (permissions === null) return false;
  if (permissions.has(PERMISSION_WILDCARD)) return true;
  if (permissions.has(domain)) return true;
  return domain === PERMISSION_READ && permissions.has(PERMISSION_READ);
}

// canWrite: quyền ghi của một miền. Backend không tách read/write trong cùng key,
// nên nếu có key của miền thì coi như được ghi miền đó (server vẫn kiểm tra lại).
export function canWrite(permissions: PermissionSet, domain: string): boolean {
  if (permissions === null) return false;
  return permissions.has(PERMISSION_WILDCARD) || permissions.has(domain);
}

// parsePermissions: chuyển mảng quyền từ API thành Set; null khi chưa xác định.
export function parsePermissions(raw: string[] | null | undefined): PermissionSet {
  if (!raw) return null;
  return new Set(raw.map(x => x.trim().toLowerCase()).filter(Boolean));
}

const permissionLabels: Record<string, [string, string]> = {
  '*': ['Toàn quyền', 'Quản lý các chức năng thông thường, ngoại trừ quyền riêng của Super Admin.'],
  read: ['Tổng quan', 'Xem trang tổng quan.'],
  hero: ['Tướng', 'Quản lý tướng, nội tại và kỹ năng.'],
  shop: ['Cửa hàng', 'Đổi giá và chọn tướng hiển thị trong cửa hàng.'],
  player: ['Người chơi', 'Quản lý tài khoản, số dư và tướng của người chơi.'],
  giftcode: ['Mã quà tặng', 'Tạo và quản lý mã quà tặng.'],
  analytics: ['Thống kê', 'Xem kết quả thi đấu và so sánh tướng, phe, kỹ năng, người chơi.'],
  ruleset: ['Luật chơi', 'Tạo bản nháp, chỉnh luật chơi và phát hành cho trận mới.'],
  audit: ['Nhật ký', 'Xem lịch sử thao tác quản trị.'],
  admin: ['Quản trị viên', 'Quản lý tài khoản và phân quyền quản trị.']
};

export function permissionLabel(key: string): [string, string] {
  return Object.hasOwn(permissionLabels, key) ? permissionLabels[key]! : ['Quyền khác', key];
}
