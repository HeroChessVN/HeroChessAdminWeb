// Vai trò file: Màn Trận đấu — danh sách trận (Ranked, Bot, Custom), chi tiết phe, lineup đã đóng băng,
// snapshot bộ luật và nhật ký hành động dạng JSON.
// Admin xem nhật ký hành động và các trận liên quan khi có dấu hiệu dàn xếp.

import { useSearchParams } from 'react-router-dom';
import { buckets, TrendPlot, useTrendUnit } from '../components/analytics/TrendPlot';
import { dateSpan } from '../lib/trends';
import { periodQuery, type AnalyticsPeriod } from '../lib/analyticsPeriod';
import { AnalyticsPeriodSelect } from '../components/AnalyticsPeriodSelect';
import { useCallback, useMemo, useState } from 'react';
import { Filter, RefreshCw, Swords } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { usePagedResource } from '../lib/useResource';
import type { AdminMatchPageDto } from '../lib/types';
import { formatDateTime, formatNumber } from '../lib/format';
import { matchLabel, matchParticipantName } from '../lib/matchLabels';
import { Card } from '../components/ui/Card';
import { Badge, statusTone } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { MatchDetailDrawer } from '../components/matches/MatchDetailDrawer';

interface Filters {
  mode: '' | 'ranked' | 'bot' | 'custom';
  status: string;
  flaggedOnly: boolean;
}

const emptyFilters: Filters = { mode: '', status: '', flaggedOnly: false };

export function MatchesPage() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [params, setParams] = useSearchParams();
  const selectedPeriod = params.get('period');
  const period: AnalyticsPeriod = selectedPeriod === '7' || selectedPeriod === '30' || selectedPeriod === '90' ? selectedPeriod : 'all';
  const { unit, controls } = useTrendUnit(period);
  const since = params.get('since');
  const until = params.get('until');
  const [refresh, setRefresh] = useState(0);
  const range = useMemo(() => since && until && Date.parse(since) <= Date.parse(until)
    ? { from: since, to: until } : periodQuery(period), [since, until, period, refresh]);
  const [days, setDays] = useState<AdminMatchPageDto['trend']>();
  function setPeriod(value: AnalyticsPeriod) {
    const q = new URLSearchParams(params);
    q.set('period', value);
    for (const key of ['since', 'until', 'trendUnit']) q.delete(key);
    setParams(q);
  }

  const load = useCallback(
    async (cursor: string | null, signal: AbortSignal) => {
      const page = await api.get<AdminMatchPageDto>(
        `/admin/matches${buildQuery({
          ...range,
          mode: applied.mode === '' ? undefined : applied.mode,
          status: applied.status === '' ? undefined : applied.status,
          flaggedOnly: applied.flaggedOnly || undefined,
          cursor: cursor ?? undefined,
          limit: 50
        })}`,
        signal
      );
      if (!cursor && !signal.aborted) setDays(page.trend);
      return page;
    },
    [applied, range]
  );

  const matches = usePagedResource(load, [applied, range]);
  const points = buckets((days ?? []).map(d => ({ ...d, wins: 0, decided: 0 })), unit, range.from, range.to);
  const total = days?.reduce((sum, d) => sum + d.matches, 0) ?? matches.total;

  return (
    <div className="space-y-5">
      <Card
        title={
          <span className="flex items-center gap-2">
            <Swords size={18} className="text-gold-500" />
            Danh sách trận đấu
          </span>
        }
        description={`${matches.loading ? 'Đang tải danh sách…' : formatNumber(total) + ' trận.'} Lọc theo giờ Việt Nam. Trận hoàn tất tính theo lúc kết thúc, các trận khác tính theo lúc tạo. Danh sách gồm cả trận đã hủy nếu chọn tất cả trạng thái. Nhãn “Cần kiểm tra” giúp bạn tìm các trận ngắn lặp lại giữa cùng hai người chơi.`}
        actions={
          <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={() => setRefresh(n => n + 1)}>
            Làm mới
          </Button>
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <AnalyticsPeriodSelect value={period} onChange={setPeriod} />
          {since && until && range.from === since && <Button variant="ghost" onClick={() => setPeriod(period)}>
            {dateSpan(since, until)} · Xem cả kỳ
          </Button>}
        </div>
        <form
          className="mb-4 grid gap-3 sm:grid-cols-3"
          onSubmit={event => {
            event.preventDefault();
            setApplied(filters);
          }}
        >
          <div>
            <label className="field-label" htmlFor="match-mode">
              Chế độ
            </label>
            <select
              id="match-mode"
              className="input"
              value={filters.mode}
              onChange={event => setFilters(current => ({ ...current, mode: event.target.value as Filters['mode'] }))}
            >
              <option value="">Tất cả</option>
              <option value="ranked">{matchLabel('mode', 'ranked')}</option>
              <option value="bot">{matchLabel('mode', 'bot')}</option>
              <option value="custom">{matchLabel('mode', 'custom')}</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="match-status">
              Trạng thái
            </label>
            <select
              id="match-status"
              className="input"
              value={filters.status}
              onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}
            >
              <option value="">Tất cả</option>
              <option value="active">{matchLabel('status', 'active')}</option>
              <option value="completed">{matchLabel('status', 'completed')}</option>
              <option value="selecting">{matchLabel('status', 'selecting')}</option>
              <option value="cancelled">{matchLabel('status', 'cancelled')}</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" variant="primary" icon={<Filter size={15} />} className="flex-1">
              Áp dụng bộ lọc
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFilters(emptyFilters);
                setApplied(emptyFilters);
                setPeriod('all');
              }}
            >
              Đặt lại
            </Button>
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-3">
            <input type="checkbox" checked={filters.flaggedOnly}
              onChange={event => setFilters(current => ({ ...current, flaggedOnly: event.target.checked }))} />
            Chỉ hiện trận xếp hạng cần kiểm tra
          </label>
        </form>

        {matches.error ? (
          <ErrorState error={matches.error} onRetry={matches.reload} />
        ) : matches.loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : matches.items.length === 0 ? (
          <EmptyState title="Không có trận nào khớp bộ lọc" />
        ) : (
          <>
            {!!points.length && <div className="mb-5 border-y border-border py-4">
              <TrendPlot key={unit} unit={unit} controls={controls} countOnly volume="Số trận theo thời gian (giờ Việt Nam)"
                range={range} lines={[{ key: 'matches', label: 'Số trận', points, color: '#27688c' }]} />
            </div>}
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Thời gian trận</th>
                    <th>Chế độ</th>
                    <th>Hai bên thi đấu</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Hành động</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.items.map(match => (
                    <tr key={match.id}>
                      <td className="whitespace-nowrap text-ink-muted">
                        <div>Tạo lúc {formatDateTime(match.createdAt)}</div>
                        {match.endedAt && <div>Kết thúc lúc {formatDateTime(match.endedAt)}</div>}
                      </td>
                      <td>
                        <Badge tone={match.mode === 'ranked' ? 'gold' : 'info'}>{matchLabel('mode', match.mode)}</Badge>
                      </td>
                      <td>
                        <div className="space-y-0.5">
                          {match.sides.map(side => (
                            <p key={side.side} className="text-xs text-ink-muted">
                              <span className="font-semibold uppercase text-ink-dim">{matchLabel('side', side.side)}</span>{' '}
                              {matchParticipantName(side)} · {formatNumber(side.heroCount)} quân
                            </p>
                          ))}
                        </div>
                      </td>
                      <td>
                        <Badge tone={match.status === 'active' ? 'ok' : statusTone(match.status)}>{matchLabel('status', match.status)}</Badge>
                        {match.fairPlay && (
                          <div className="mt-2 space-y-1 text-xs">
                            <Badge tone="warn">Cần kiểm tra</Badge>
                            <p>{match.fairPlay.winnerId ? 'Cùng một người thắng cả' : 'Hai người chơi hòa cả'} 3 trận trong 24 giờ.</p>
                            <p>Mỗi trận có tối đa 6 hành động. Trận đang xem có {formatNumber(match.fairPlay.countedActions)}.</p>
                            <div className="flex gap-3">
                              {match.fairPlay.previousMatchIds.map((id, index) => (
                                <button key={id} type="button" className="underline text-gold-500"
                                  onClick={() => setSelectedId(id)}>
                                  {index === 0 ? 'Trận gần nhất' : 'Trận trước đó'}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        {match.result && <p className="mt-0.5 text-xs text-ink-dim">{matchLabel('result', match.result)}</p>}
                      </td>
                      <td className="text-right tabular-nums text-ink-muted">{formatNumber(match.actionCount)}</td>
                      <td className="text-right">
                        <Button variant="ghost" onClick={() => setSelectedId(match.id)}>
                          Chi tiết
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {matches.nextCursor && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" onClick={matches.loadMore} loading={matches.loadingMore}>
                  Tải thêm
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

      {selectedId && <MatchDetailDrawer matchId={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  );
}
