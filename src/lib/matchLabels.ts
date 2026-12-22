const labels = {
  acquisition: { test: 'Cấp thử nghiệm', admin: 'Quản trị viên cấp', starter: 'Cấp ban đầu', purchase: 'Mua bằng xu', shop: 'Cửa hàng', gift_code: 'Mã quà tặng' },
  wallet: {
    starter: 'Xu khởi đầu', test: 'Xu thử nghiệm',
    hero_purchase: 'Mua tướng', admin_adjustment: 'Điều chỉnh số dư', match_reward: 'Thưởng trận đấu',
    cosmetic_purchase: 'Mua vật phẩm trang trí', piece_cosmetic_purchase: 'Mua bộ quân', board_cosmetic_purchase: 'Mua bàn cờ',
    gift_code: 'Mã quà tặng', gift_code_redemption: 'Đổi mã quà tặng'
  },
  moderation: { ban: 'Khóa tài khoản', unban: 'Mở khóa tài khoản', disable: 'Khóa tài khoản', enable: 'Mở khóa tài khoản', warn: 'Cảnh cáo' },
  reward: { hero: 'Tướng', cosmetic: 'Vật phẩm trang trí', coin: 'Xu', bundle: 'Gói quà' },
  audience: { selected: 'Chỉ tài khoản được chọn', all: 'Tất cả người chơi' },
  usageMode: { per_player: 'Một lần mỗi tài khoản', single_use: 'Chỉ một tài khoản được nhận' },
  mode: { ranked: 'Xếp hạng', bot: 'Đấu với máy', custom: 'Phòng tùy chỉnh' },
  status: { selecting: 'Đang chọn đội hình', active: 'Đang diễn ra', completed: 'Đã kết thúc', cancelled: 'Đã hủy', abandoned: 'Bỏ dở' },
  side: { red: 'Phe Đỏ', black: 'Phe Đen' },
  result: { red_win: 'Phe Đỏ thắng', black_win: 'Phe Đen thắng', draw: 'Hòa' },
  outcome: { win: 'Thắng', loss: 'Thua', draw: 'Hòa' },
  participant: { human: 'Người chơi', bot: 'Máy' },
  difficulty: { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó', unknown: 'Chưa xác định' },
  faction: { tran: 'Trần', 'hau-le': 'Hậu Lê', 'tay-son': 'Tây Sơn' },
  reason: {
    checkmate: 'Chiếu hết', resign: 'Đầu hàng', timeout: 'Hết thời gian', afk: 'Người chơi vắng mặt',
    timeout_in_check: 'Hết thời gian khi đang bị chiếu', no_legal_actions: 'Không còn hành động hợp lệ',
    stalemate: 'Không còn hành động hợp lệ', draw: 'Hòa', agreement: 'Thỏa thuận hòa',
    action_limit_draw: 'Hòa do đạt giới hạn hành động', cancelled: 'Trận đã hủy',
    action_limit_sp: 'Đạt giới hạn hành động, phân định theo điểm đội hình',
    selection_timeout: 'Hết thời gian chọn đội hình', selection_cancelled: 'Hủy chọn đội hình',
    server_restart: 'Máy chủ khởi động lại', bot_configuration_error: 'Lỗi cấu hình máy'
  },
  action: {
    start: 'Bắt đầu trận', move: 'Di chuyển quân', hero_active: 'Dùng kỹ năng tướng',
    team_skill: 'Dùng kỹ năng đội', end_turn: 'Kết thúc lượt', undo: 'Hoàn tác',
    resign: 'Đầu hàng', timeout: 'Hết thời gian', cancel: 'Hủy trận'
  }
} satisfies Record<string, Readonly<Record<string, string>>>;

export function matchLabel(group: keyof typeof labels, value: string | null | undefined): string {
  if (!value) return '—';
  const groupLabels: Readonly<Record<string, string>> = labels[group];
  return Object.hasOwn(groupLabels, value) ? groupLabels[value]! : value;
}

export function matchParticipantName(side: { displayName: string | null; isBot: boolean; difficulty: string | null }): string {
  if (side.isBot) return side.difficulty && side.difficulty !== 'unknown' ? 'Máy (' + matchLabel('difficulty', side.difficulty) + ')' : 'Máy (chưa rõ độ khó)';
  return side.displayName || 'Chưa rõ người chơi';
}
