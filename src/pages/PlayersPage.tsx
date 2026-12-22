import { IntegerInput } from '../components/ui/IntegerInput';
// Vai trò file: Màn Người chơi — danh sách, tìm kiếm, lọc trạng thái, ban/mở khoá, điều chỉnh ví, cấp/thu hero.
// Thao tác nhạy cảm đều qua hộp thoại xác nhận và bắt buộc có `reason`.

import { useCallback, useState } from 'react';
import { Ban, Filter, RefreshCw, Search, UserCheck, Users, Wallet } from 'lucide-react';
import { ApiError, api, buildQuery } from '../lib/api';
import { usePagedResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_PLAYER } from '../lib/permissions';
import type { AdminPlayerDetailDto, AdminPlayerDto, AdminPlayerPageDto } from '../lib/types';
import { maxCoin, validCoin, formatCoin, formatNumber } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge, statusTone } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PlayerDetailDrawer } from '../components/players/PlayerDetailDrawer';
import { useToast } from '../components/ui/Toast';

interface Filters {
  query: string;
  status: '' | 'active' | 'disabled';
}

const emptyFilters: Filters = { query: '', status: '' };
const playerIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

type DialogKind = 'ban' | 'coins' | null;

export function PlayersPage() {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_PLAYER);
  const { notify } = useToast();

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [dialog, setDialog] = useState<DialogKind>(null);
  const [target, setTarget] = useState<AdminPlayerDto | null>(null);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (cursor: string | null, signal: AbortSignal): Promise<AdminPlayerPageDto> => {
      const query = applied.query.trim();
      if (playerIdPattern.test(query)) {
        try {
          const { player } = await api.get<AdminPlayerDetailDto>(`/admin/players/${query.toLowerCase()}`, signal);
          const items = !applied.status || player.status === applied.status ? [player] : [];
          return { items, nextCursor: null, total: items.length };
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) return { items: [], nextCursor: null, total: 0 };
          throw error;
        }
      }
      return api.get<AdminPlayerPageDto>(
        `/admin/players${buildQuery({
          query: applied.query,
          status: applied.status === '' ? undefined : applied.status,
          cursor: cursor ?? undefined,
          limit: 50
        })}`,
        signal
      );
    },
    [applied]
  );

  const players = usePagedResource(load, [applied]);

  const openBan = (player: AdminPlayerDto) => {
    setTarget(player);
    setDialog('ban');
    setReason('');
  };

  const openCoins = (player: AdminPlayerDto) => {
    setTarget(player);
    setDialog('coins');
    setAmount('');
    setReason('');
  };

  const submitBan = async () => {
    if (!target) return;
    if (reason.trim().length === 0) {
      notify('Bắt buộc có lý do khi khóa hoặc mở khóa tài khoản.', 'danger');
      return;
    }
    const nextStatus = target.status === 'disabled' ? 'active' : 'disabled';
    setBusy(true);
    try {
      await api.patch(`/admin/players/${target.id}/status`, { status: nextStatus, reason: reason.trim() });
      notify(
        nextStatus === 'disabled'
          ? `Đã khóa tài khoản ${target.displayName}. Người chơi sẽ bị đăng xuất khỏi phiên hiện tại.`
          : `Đã mở khóa tài khoản ${target.displayName}.`
      );
      setDialog(null);
      players.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không đổi được trạng thái tài khoản.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const submitCoins = async () => {
    if (!target) return;
    if (!validCoin(amount) || BigInt(amount) === 0n) {
      notify('Nhập số xu cần cộng bằng số nguyên lớn hơn 0. Số dư mới không được vượt giới hạn của ví.', 'danger');
      return;
    }
    if (BigInt(target.coinBalance) + BigInt(amount) > maxCoin) {
      notify('Số dư sau khi cộng vượt quá giới hạn của ví.', 'danger');
      return;
    }
    if (reason.trim().length === 0) {
      notify('Bắt buộc có lý do khi điều chỉnh xu.', 'danger');
      return;
    }
    setBusy(true);
    try {
      const result = await api.post<{ balanceBefore: string; balanceAfter: string }>(`/admin/players/${target.id}/coins`, {
        amount: amount.trim(),
        reason: reason.trim()
      });
      notify(
        `Số dư ${target.displayName}: ${formatCoin(result.balanceBefore)} → ${formatCoin(result.balanceAfter)}.`
      );
      setDialog(null);
      players.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không điều chỉnh được xu.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title={
          <span className="flex items-center gap-2">
            <Users size={18} className="text-gold-500" />
            Danh sách người chơi
          </span>
        }
        description={`${formatNumber(players.total)} tài khoản. Tìm theo mã, tên hoặc email. Mở “Chi tiết” để xem lịch sử giao dịch và quản lý tướng.`}
        actions={
          <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={players.reload}>
            Làm mới
          </Button>
        }
      >
        <form
          className="mb-4 grid gap-3 sm:grid-cols-3"
          onSubmit={event => {
            event.preventDefault();
            setApplied(filters);
          }}
        >
          <div>
            <label className="field-label" htmlFor="player-search">
              Tìm kiếm
            </label>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
              <input
                id="player-search"
                className="input pl-8"
                placeholder="Mã, tên hiển thị hoặc email"
                value={filters.query}
                onChange={event => setFilters(current => ({ ...current, query: event.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="player-status">
              Trạng thái
            </label>
            <select
              id="player-status"
              className="input"
              value={filters.status}
              onChange={event => setFilters(current => ({ ...current, status: event.target.value as Filters['status'] }))}
            >
              <option value="">Tất cả</option>
              <option value="active">Đang hoạt động</option>
              <option value="disabled">Đã khóa</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" icon={<Filter size={15} />} className="flex-1">
              Lọc
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFilters(emptyFilters);
                setApplied(emptyFilters);
              }}
            >
              Xóa bộ lọc
            </Button>
          </div>
        </form>

        {players.error ? (
          <ErrorState error={players.error} onRetry={players.reload} />
        ) : players.loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : players.items.length === 0 ? (
          // Không có dữ liệu giả: rỗng là rỗng thật từ API.
          <EmptyState
            title={applied.query || applied.status ? 'Không có người chơi nào khớp bộ lọc' : 'Chưa có người chơi'}
            description={
              applied.query || applied.status
                ? 'Thử xóa bộ lọc để xem toàn bộ người chơi.'
                : 'Chưa có tài khoản người chơi nào.'
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Người chơi</th>
                    <th className="text-right">Điểm xếp hạng (Elo)</th>
                    <th className="text-right">Số trận</th>
                    <th className="text-right">Số dư xu</th>
                    <th className="text-right">Tướng</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {players.items.map(player => (
                    <tr key={player.id}>
                      <td>
                        <button
                          type="button"
                          onClick={() => setSelectedId(player.id)}
                          className="text-left font-medium text-ink hover:text-gold-400"
                        >
                          {player.displayName}
                        </button>
                        <p className="text-xs text-ink-dim">{player.email ?? '—'}</p>
                      </td>
                      <td className="text-right tabular-nums text-ink-muted">{formatNumber(player.elo)}</td>
                      <td className="text-right tabular-nums text-ink-muted">
                        {formatNumber(player.wins)}/{formatNumber(player.draws)}/{formatNumber(player.losses)}
                      </td>
                      <td className="text-right tabular-nums text-ink">{formatCoin(player.coinBalance)}</td>
                      <td className="text-right tabular-nums text-ink-muted">{formatNumber(player.ownedHeroes)}</td>
                      <td>
                        <Badge tone={statusTone(player.status)}>{player.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}</Badge>
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button variant="ghost" onClick={() => setSelectedId(player.id)}>
                            Chi tiết
                          </Button>
                          {writable && (
                            <>
                              <Button variant="secondary" icon={<Wallet size={14} />} onClick={() => openCoins(player)}>
                                Cộng xu
                              </Button>
                              <Button
                                variant={player.status === 'disabled' ? 'secondary' : 'danger'}
                                icon={player.status === 'disabled' ? <UserCheck size={14} /> : <Ban size={14} />}
                                onClick={() => openBan(player)}
                              >
                                {player.status === 'disabled' ? 'Mở khóa' : 'Khóa'}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {players.nextCursor && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" onClick={players.loadMore} loading={players.loadingMore}>
                  Tải thêm
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

      <ConfirmDialog
        open={dialog === 'ban'}
        title={target?.status === 'disabled' ? `Mở khóa tài khoản ${target?.displayName ?? ''}` : `Khóa tài khoản ${target?.displayName ?? ''}`}
        description={
          target?.status === 'disabled'
            ? 'Người chơi sẽ đăng nhập lại được ngay.'
            : 'Người chơi sẽ bị đăng xuất và không thể đăng nhập lại cho đến khi bạn mở khóa tài khoản.'
        }
        confirmLabel={target?.status === 'disabled' ? 'Mở khóa' : 'Khóa tài khoản'}
        tone={target?.status === 'disabled' ? 'primary' : 'danger'}
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={submitBan}
      >
        <label className="field-label" htmlFor="ban-reason">
          Lý do <span className="text-danger">*</span>
        </label>
        <textarea
          id="ban-reason"
          className="input min-h-20"
          maxLength={500}
          value={reason}
          onChange={event => setReason(event.target.value)}
          placeholder="Ví dụ: phát hiện gian lận xếp hạng 12/11"
        />
        <p className="mt-1 text-xs text-ink-dim">Bắt buộc, tối đa 500 ký tự. Lý do được ghi vào nhật ký thao tác.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'coins'}
        title={`Cộng xu — ${target?.displayName ?? ''}`}
        description="Số xu bạn nhập sẽ được cộng vào số dư hiện tại. Lịch sử ví sẽ ghi lại số xu đã cộng và lý do."
        confirmLabel="Cộng xu"
        tone="danger"
        loading={busy}
        onCancel={() => setDialog(null)}
        onConfirm={submitCoins}
      >
        <div className="space-y-3">
          <div>
            <label className="field-label" htmlFor="coin-amount">
              Số xu cần cộng <span className="text-danger">*</span>
            </label>
            <IntegerInput
              id="coin-amount"
              className="input tabular-nums"
              placeholder="500"
              value={amount}
              onValueChange={nextValue => setAmount(nextValue)}
            />
            <p className="mt-1 text-xs text-ink-dim">Số dư hiện tại: {formatCoin(target?.coinBalance ?? null)}</p>
          </div>
          <div>
            <label className="field-label" htmlFor="coin-reason">
              Lý do <span className="text-danger">*</span>
            </label>
            <textarea
              id="coin-reason"
              className="input min-h-20"
              maxLength={500}
              value={reason}
              onChange={event => setReason(event.target.value)}
              placeholder="Ví dụ: bồi thường do gián đoạn dịch vụ ngày 16/11"
            />
          </div>
        </div>
      </ConfirmDialog>

      {selectedId && (
        <PlayerDetailDrawer
          playerId={selectedId}
          writable={writable}
          onClose={() => setSelectedId(null)}
          onChanged={() => players.reload()}
        />
      )}
    </div>
  );
}
