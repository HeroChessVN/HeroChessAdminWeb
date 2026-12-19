type Policy = { minimum: number; maximum: number; step: number };

export function validateConfiguration(values: Record<string, number>, policies: Record<string, Policy>,
  metadata: { technicalLimits: Record<string, Policy>; eloKFactors: number[] }) {
  const errors: Record<string, string> = {};
  for (const [key, limit] of Object.entries(metadata.technicalLimits)) {
    const p = policies[key], value = values[key];
    if (!p || ![p.minimum, p.maximum, p.step].every(Number.isSafeInteger) || p.minimum < limit.minimum ||
        p.maximum > limit.maximum || p.minimum > p.maximum || p.step < 1 || p.step > 2147483647)
      errors[key] = 'INVALID_POLICY';
    else if (value === undefined || !Number.isSafeInteger(value) || value < p.minimum || value > p.maximum || (value - p.minimum) % p.step !== 0)
      errors[key] = 'VALUE_OUTSIDE_POLICY';
  }
  if (values.drawCoinReward! > values.winnerCoinReward!) errors.drawCoinReward = 'DRAW_EXCEEDS_WINNER_REWARD';
  if (!metadata.eloKFactors.includes(values.eloKFactor!)) errors.eloKFactor = 'UNSUPPORTED_K_FACTOR';
  return errors;
}

export function validHeroSp(input: string, classCode: string, maximum: number) {
  return /^\d+$/.test(input) && Number(input) >= (classCode === 'GENERAL' ? 0 : 1) && Number(input) <= maximum;
}

// Chuyển lỗi nghiệp vụ release thành nội dung đọc được; không đưa JSON nội bộ vào giao diện.
export function gameReleaseIssues(details: unknown, labels: Record<string, string>, heroes: { id: string; name: string }[] = []): string[] {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return [];
  const value = details as Record<string, unknown>;
  const reasons: Record<string, string> = {
    REQUIRED: 'Chưa có dữ liệu bắt buộc.', POLICY_REQUIRED: 'Chưa có miền giá trị.', UNKNOWN_PARAMETER: 'Thông số không được hỗ trợ.',
    INVALID_POLICY: 'Miền hoặc bước không hợp lệ; kiểm tra biên kỹ thuật.', VALUE_OUTSIDE_POLICY: 'Giá trị nằm ngoài miền hoặc không đúng bước.',
    DRAW_EXCEEDS_WINNER_REWARD: 'Xu thưởng hòa không được lớn hơn thưởng thắng.', UNSUPPORTED_K_FACTOR: 'K chỉ nhận 16, 24, 32, 40 hoặc 48.'
  };
  const errors = value.errors && typeof value.errors === 'object' && !Array.isArray(value.errors) ? value.errors as Record<string, unknown> : value;
  const result = Object.entries(errors).filter(([, reason]) => typeof reason === 'string')
    .map(([field, reason]) => (labels[field] ?? field) + ': ' + (reasons[String(reason)] ?? 'Thông số không hợp lệ.'));
  if (Array.isArray(value.invalidHeroes)) for (const id of value.invalidHeroes) {
    if (typeof id === 'string') result.push('Điểm đội hình tướng ' + (heroes.find(h => h.id === id)?.name ?? id) + ' vượt giới hạn của phiên bản. Sửa điểm đội hình rồi phát hành lại.');
  }
  const balance: Record<string, string> = { UNSUPPORTED_COMMAND: 'Kỹ năng chỉ huy chưa được máy chủ hỗ trợ',
    SP_BASELINE_REQUIRED: 'Nháp này thuộc bản cũ. Ghi lại các mức điểm đội hình riêng rồi nhập lại danh mục trước khi phát hành',
    SP_CATALOG_CHANGED: 'Dữ liệu tướng đã đổi. Kiểm tra điểm đội hình và nội tại rồi nhập lại danh mục để tránh ghi đè',
    MISSING_SUPPORT_HEROES: 'Chưa đủ nhân vật thuộc nhóm Xe, Pháo, Mã và Tượng để tạo đội hình hợp lệ.',
    UNSUPPORTED_HERO_TRAIT: 'Năng lực tướng chưa được hỗ trợ', HERO_TIMING: 'Thời gian hiệu lực tướng không hợp lệ', HERO_PARAMETERS: 'Tham số tướng không hợp lệ',
    HERO_TRAIT_CLASS: 'Năng lực không phù hợp loại quân', HERO_CLASS: 'Loại quân không hợp lệ', HERO_FACTION: 'Liên kết phe tướng không hợp lệ',
    SKILL_TIMING: 'Thời gian hiệu lực kỹ năng không hợp lệ', MISSING_REQUIRED_HERO_CLASSES: 'Thiếu Tướng, hai Sĩ khác nhân vật hoặc Tốt đang bật',
    MISSING_COMMON_COMMANDS: 'Cần ít nhất ba kỹ năng chung đang bật', UNSUPPORTED_SKILL_TIMING: 'Phiên bản thời gian hiệu lực không được hỗ trợ' };
  if (Array.isArray(value.balanceErrors)) for (const item of value.balanceErrors) {
    if (typeof item !== 'string') continue;
    const [code, id] = item.split(':');
    result.push((balance[code!] ?? 'Cấu hình trò chơi không hợp lệ') + (id ? ': ' + (heroes.find(h => h.id === id)?.name ?? id) : '') + '.');
  }
  return result;
}
