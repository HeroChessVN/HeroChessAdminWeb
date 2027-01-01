// Chỉ dùng mã do máy chủ trả về, không suy ra mã từ nội dung thông báo.
export function apiProblem(payload: unknown, headers: Headers) {
  const body = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const requestId = [
    body.requestId,
    body.traceId,
    headers.get('x-request-id'),
    headers.get('x-correlation-id')
  ].find((id): id is string => typeof id === 'string' && /^[a-z0-9_.:\/-]{1,160}$/i.test(id));
  const message = [body.message, body.detail, body.title].find(
    (v): v is string => typeof v === 'string' && v.trim() !== ''
  );
  const code = typeof body.code === 'string' ? body.code : null;
  return {
    code,
    message,
    requestId,
    details: body.details ?? (body.errors ? { errors: body.errors } : undefined)
  };
}
export function loadTitle(path: string) {
  const section = path.split('?')[0]?.split('/').filter(Boolean) ?? [];
  const domain = section[0] === 'admin' ? section[1] : section[0];
  const names: Record<string, string> = {
    players: 'thông tin người chơi',
    heroes: 'danh mục tướng',
    'hero-workshop': 'nội tại và điểm đội hình',
    'hero-options': 'tùy chọn tướng',
    skills: 'kỹ năng',
    'skill-timings': 'thông số kỹ năng',
    'game-releases': 'phiên bản luật',
    'game-release': 'luật đang áp dụng',
    'gift-codes': 'mã quà tặng',
    shop: 'cửa hàng',
    accounts: 'tài khoản quản trị',
    matches: 'trận đấu',
    audit: 'nhật ký thao tác',
    analytics: 'thống kê'
  };
  const name = section.at(-1) === 'balance' ? 'danh mục của phiên bản' : names[domain ?? ''];
  return name ? 'Không tải được ' + name : undefined;
}
