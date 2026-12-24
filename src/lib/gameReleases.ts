export const ruleLabels: Record<string, string> = {
  maxRooks: 'Xe tối đa', maxCannons: 'Pháo tối đa', maxHorses: 'Mã tối đa', maxElephants: 'Tượng tối đa',
  minSoldiers: 'Tốt tối thiểu', maxSoldiers: 'Tốt tối đa',
  minArmyPieces: 'Số quân tối thiểu', maxArmyPieces: 'Số quân tối đa',
  minMajorAndSupportPieces: 'Tổng Xe, Pháo, Mã và Tượng tối thiểu',
  setupBudget: 'Giới hạn tổng điểm đội hình', heroSpMaximum: 'Điểm đội hình tối đa mỗi tướng', turnSeconds: 'Thời gian mỗi lượt (giây)',
  actionLimit: 'Số hành động tối đa / trận', queueSeconds: 'Thời gian chờ ghép trận (giây)', selectionSeconds: 'Thời gian chọn đội hình (giây)',
  eloWindow: 'Chênh lệch điểm xếp hạng khi ghép trận', eloKFactor: 'Hệ số điều chỉnh điểm xếp hạng (K)', winnerCoinReward: 'Xu thưởng khi thắng', drawCoinReward: 'Xu thưởng khi hòa'
};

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
  if (values.minSoldiers! > values.maxSoldiers!) errors.minSoldiers = 'INVALID_PIECE_RANGE';
  if (values.minArmyPieces! > 3 + values.maxSoldiers! + values.maxRooks! + values.maxCannons! + values.maxHorses! + values.maxElephants!)
    errors.minArmyPieces = 'INSUFFICIENT_CAPACITY';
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
    REQUIRED: 'Hãy nhập giá trị cho thông số này.', POLICY_REQUIRED: 'Hãy nhập mức tối thiểu, tối đa và mức tăng mỗi bước.', UNKNOWN_PARAMETER: 'Thông số không được hỗ trợ.',
    INVALID_POLICY: 'Kiểm tra mức tối thiểu, tối đa và mức tăng mỗi bước theo giới hạn hệ thống.', VALUE_OUTSIDE_POLICY: 'Nhập số trong khoảng cho phép và đúng mức tăng mỗi bước.',
    INVALID_PIECE_RANGE: 'Số Tốt tối thiểu vượt số tối đa.', INSUFFICIENT_CAPACITY: 'Tổng giới hạn các hệ không đủ số quân tối thiểu.', DRAW_EXCEEDS_WINNER_REWARD: 'Xu thưởng hòa không được lớn hơn thưởng thắng.', UNSUPPORTED_K_FACTOR: 'Hệ số K chỉ nhận 16, 24, 32, 40 hoặc 48.'
  };
  const errors = value.errors && typeof value.errors === 'object' && !Array.isArray(value.errors) ? value.errors as Record<string, unknown> : value;
  const result = Object.entries(errors).filter(([, reason]) => typeof reason === 'string')
    .map(([field, reason]) => (labels[field] ?? field) + ': ' + (reasons[String(reason)] ?? 'Thông số không hợp lệ.'));
  if (Array.isArray(value.invalidHeroes)) for (const id of value.invalidHeroes) {
    if (typeof id === 'string') result.push('Điểm đội hình tướng ' + (heroes.find(h => h.id === id)?.name ?? id) + ' vượt giới hạn của phiên bản. Sửa điểm đội hình rồi phát hành lại.');
  }
  const balance: Record<string, string> = { UNSUPPORTED_COMMAND: 'Kỹ năng chỉ huy chưa được máy chủ hỗ trợ',
    SP_BASELINE_REQUIRED: 'Bản nháp này dùng danh mục cũ. Ghi lại các điểm đã chỉnh riêng rồi sao chép danh mục hiện tại vào bản nháp',
    SP_CATALOG_CHANGED: 'Danh mục tướng đã thay đổi. Kiểm tra điểm đội hình và nội tại trước khi sao chép lại danh mục vào bản nháp',
    MISSING_SUPPORT_HEROES: 'Không lập được đội hợp lệ. Kiểm tra nhân vật đang bật, số quân từng hệ và ngân sách SP.',
    UNSUPPORTED_HERO_TRAIT: 'Năng lực tướng chưa được hỗ trợ', HERO_TIMING: 'Thời gian hiệu lực tướng không hợp lệ', HERO_PARAMETERS: 'Tham số tướng không hợp lệ',
    HERO_TRAIT_CLASS: 'Năng lực không phù hợp loại quân', HERO_CLASS: 'Loại quân không hợp lệ', HERO_FACTION: 'Kiểm tra lại phe đã gán cho tướng',
    SKILL_TIMING: 'Thời gian hiệu lực kỹ năng không hợp lệ', MISSING_REQUIRED_HERO_CLASSES: 'Hãy kiểm tra xem đã bật quân Tướng, hai quân Sĩ thuộc hai nhân vật khác nhau và quân Tốt chưa',
    MISSING_COMMON_COMMANDS: 'Cần ít nhất ba kỹ năng chung đang bật', UNSUPPORTED_SKILL_TIMING: 'Phiên bản thời gian hiệu lực không được hỗ trợ' };
  if (Array.isArray(value.balanceErrors)) for (const item of value.balanceErrors) {
    if (typeof item !== 'string') continue;
    const [code, id] = item.split(':');
    result.push((balance[code!] ?? 'Cấu hình trò chơi không hợp lệ') + (id ? ': ' + (heroes.find(h => h.id === id)?.name ?? id) : '') + '.');
  }
  return result;
}
