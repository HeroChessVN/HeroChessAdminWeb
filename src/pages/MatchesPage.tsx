// Vai trò file: Màn Trận đấu — danh sách trận (Ranked, Bot, Custom), chi tiết phe, lineup đã đóng băng,
// snapshot bộ luật và nhật ký hành động dạng JSON.
// Admin xem nhật ký hành động và các trận liên quan khi có dấu hiệu dàn xếp.

import { Eye } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { buckets, TrendPlot, useTrendUnit } from '../components/analytics/TrendPlot';
import { dateSpan } from '../lib/trends';
import { periodQuery, type AnalyticsPeriod } from '../lib/analyticsPeriod';
import { useCallback, useMemo, useState } from 'react';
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
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [params, setParams] = useSearchParams();
  const selectedPeriod = params.get('period');
  const period: AnalyticsPeriod = selectedPeriod === '7' || selectedPeriod === '30' || selectedPeriod === '90' ? selectedPeriod : 'all';
  const { unit, controls } = useTrendUnit(period);
  const since = params.get('since');
  const until = params.get('until');
  const range = useMemo(() => since && until && Date.parse(since) <= Date.parse(until)
    ? { from: since, to: until } : periodQuery(period), [since, until, period]);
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
          mode: filters.mode === '' ? undefined : filters.mode,
          status: filters.status === '' ? undefined : filters.status,
          flaggedOnly: filters.flaggedOnly || undefined,
          cursor: cursor ?? undefined,
          limit: 50
        })}`,
        signal
      );
      if (!cursor && !signal.aborted) setDays(page.trend);
      return page;
    },
    [filters, range]
  );

  const matches = usePagedResource(load, [filters, range]);
  const points = buckets((days ?? []).map(d => ({ ...d, wins: 0, decided: 0 })), unit, range.from, range.to);

  return (
    <div className="space-y-5">
      <Card
        title="Danh sách trận đấu"
        filters={
          <>
            <select id="match-period" aria-label="Thời gian" className="input" value={period === 'all' ? '' : period}
              onChange={event => setPeriod((event.target.value || 'all') as AnalyticsPeriod)}>
              <option value="">Thời gian</option>
              <option value="7">7 ngày</option>
              <option value="30">30 ngày</option>
              <option value="90">90 ngày</option>
            </select>
            <select
              id="match-mode" aria-label="Chế độ"
              className="input"
              value={filters.mode}
              onChange={event => setFilters(current => ({ ...current, mode: event.target.value as Filters['mode'] }))}
            >
              <option value="">Chế độ</option>
              <option value="ranked">{matchLabel('mode', 'ranked')}</option>
              <option value="bot">{matchLabel('mode', 'bot')}</option>
              <option value="custom">{matchLabel('mode', 'custom')}</option>
            </select>
            <select
              id="match-status" aria-label="Trạng thái"
              className="input"
              value={filters.status}
              onChange={event => setFilters(current => ({ ...current, status: event.target.value }))}
            >
              <option value="">Trạng thái</option>
              <option value="active">{matchLabel('status', 'active')}</option>
              <option value="completed">{matchLabel('status', 'completed')}</option>
              <option value="selecting">{matchLabel('status', 'selecting')}</option>
              <option value="cancelled">{matchLabel('status', 'cancelled')}</option>
            </select>
          </>
        }
        actions={
          <Button title="Chỉ hiện trận xếp hạng cần kiểm tra" aria-pressed={filters.flaggedOnly}
            className={filters.flaggedOnly ? 'border-gold-500 bg-gold-500/10 text-gold-500' : ''}
            onClick={() => setFilters(current => ({ ...current, flaggedOnly: !current.flaggedOnly }))}>
            Cần kiểm tra
          </Button>
        }
      >
        {since && until && range.from === since && <Button variant="ghost" className="mb-4" onClick={() => setPeriod(period)}>
          {dateSpan(since, until)} · Xem cả kỳ
        </Button>}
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
                range={range} lines={[{ key: 'matches', label: 'Số trận', points, color: 'var(--color-gold-500)' }]} />
            </div>}
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Thời gian trận</th>
                    <th>Chế độ</th>
                    <th>Hai bên thi đấu</th>
                    <th>Trạng thái</th>
                    <th>Hành động</th>
                    <th>Thao tác</th>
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
                      <td className="tabular-nums text-ink-muted">{formatNumber(match.actionCount)}</td>
                      <td>
                        <Button variant="ghost" className="-ml-2" title="Chi tiết" icon={<Eye size={16} />} onClick={() => setSelectedId(match.id)} />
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
