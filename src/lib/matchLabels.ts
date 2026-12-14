const labels = {
  mode: { ranked: 'Xếp hạng', bot: 'Đấu với máy', custom: 'Phòng tùy chỉnh' },
  status: { selecting: 'Đang chọn đội hình', active: 'Đang diễn ra', completed: 'Đã kết thúc', cancelled: 'Đã hủy', abandoned: 'Bỏ dở' },
  side: { red: 'Phe Đỏ', black: 'Phe Đen' },
  result: { red_win: 'Phe Đỏ thắng', black_win: 'Phe Đen thắng', draw: 'Hòa' },
  outcome: { win: 'Thắng', loss: 'Thua', draw: 'Hòa' },
  participant: { human: 'Người chơi', bot: 'Máy' },
  difficulty: { easy: 'Dễ', medium: 'Trung bình', hard: 'Khó' },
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
    start: 'Bắt đầu trận', move: 'Di chuyển quân', hero_active: 'Dùng kỹ năng Hero',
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
  return side.displayName ?? (side.isBot ? side.difficulty ? `Máy (${matchLabel('difficulty', side.difficulty)})` : 'Máy' : '—');
}
