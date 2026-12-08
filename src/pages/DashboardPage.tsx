import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { OutcomeBars } from '../components/analytics/OutcomeBars';
import { matchLabel } from '../lib/matchLabels';
import { Activity, Coins, LayoutDashboard, RefreshCw, Swords, Trophy, Users } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { periodQuery, type AnalyticsPeriod } from '../lib/analyticsPeriod';
import { AnalyticsPeriodSelect } from '../components/AnalyticsPeriodSelect';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, PERMISSION_ANALYTICS } from '../lib/permissions';
import type { AdminBalanceAnalyticsDto, AdminBotAnalyticsDto, AdminStatsDto } from '../lib/types';
import { formatDateTime, formatNumber, formatPercent } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { CardSkeleton, Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';

type Mode = 'ranked' | 'bot';

export function DashboardPage() {
  const [mode, setMode] = useState<Mode>('ranked');
  const [period, setPeriod] = useState<AnalyticsPeriod>('30');
  const range = useMemo(() => periodQuery(period), [period]);
  const { permissions } = useAuth();
  // Panel cân bằng/bot cần quyền 'analytics'; quyền 'read' chỉ mở KPI tổng quan.
  const canSeeAnalytics = hasPermission(permissions, PERMISSION_ANALYTICS);

  const stats = useResource<AdminStatsDto>(signal => api.get(`/admin/stats${buildQuery(range)}`, signal), [period]);
  // Không gọi API analytics nếu tài khoản thiếu quyền — tránh 403 gây nhiễu giao diện.
  const balance = useResource<AdminBalanceAnalyticsDto | null>(
    signal => (canSeeAnalytics ? api.get(`/admin/analytics/balance${buildQuery({ mode, ...range })}`, signal) : Promise.resolve(null)),
    [mode, canSeeAnalytics, period]
  );
  const bot = useResource<AdminBotAnalyticsDto | null>(
    signal => (canSeeAnalytics ? api.get(`/admin/analytics/bot${buildQuery(range)}`, signal) : Promise.resolve(null)),
    [canSeeAnalytics, period]
  );

  const reloadAll = () => {
    stats.reload();
    balance.reload();
    bot.reload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-ink">
            <LayoutDashboard size={19} className="text-gold-500" />
            Tổng quan vận hành
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            {stats.data ? `Cập nhật lúc ${formatDateTime(stats.data.generatedAt)}` : 'Đang tải số liệu…'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3"><AnalyticsPeriodSelect value={period} onChange={setPeriod} />
        <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={reloadAll}>
          Làm mới
        </Button></div>
      </div>

      <p className="text-xs text-ink-muted">Khoảng thời gian lọc theo ngày tạo trận. Các chỉ số ghi “Hiện tại” phản ánh số liệu tại thời điểm cập nhật.</p>
      {stats.error ? (
        <Card>
          <ErrorState error={stats.error} onRetry={stats.reload} />
        </Card>
      ) : stats.loading ? (
        <CardSkeleton count={4} />
      ) : stats.data ? (
        <KpiGrid stats={stats.data} />
      ) : null}

      {canSeeAnalytics && (
        <section className="space-y-3">
          <div className="flex justify-end"><Link className="font-semibold text-gold-500 hover:underline" to={'/analytics' + buildQuery({ mode, period })}>Xem phân tích chi tiết</Link></div>
          <div className="grid gap-5 xl:grid-cols-2">
            <BalancePanel mode={mode} onModeChange={setMode} data={balance.data} loading={balance.loading} error={balance.error} onRetry={balance.reload} />
            <BotPanel data={bot.data} loading={bot.loading} error={bot.error} onRetry={bot.reload} />
          </div>
        </section>
      )}
    </div>
  );
}

function KpiGrid({ stats }: { stats: AdminStatsDto }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={<span className="flex items-center gap-2"><Users size={17} className="text-gold-500" /> Người chơi</span>} description="Trạng thái tài khoản hiện tại">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Metric label="Tổng tài khoản" value={formatNumber(stats.totalPlayers)} />
            <Metric label="Đang hoạt động" value={formatNumber(stats.activePlayers)} />
            <Metric label="Bị khóa" value={formatNumber(stats.disabledPlayers)} />
          </div>
        </Card>
        <Card title={<span className="flex items-center gap-2"><Trophy size={17} className="text-gold-500" /> Trận đấu</span>} description="Theo khoảng thời gian đã chọn">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Metric label="Tổng số trận" value={formatNumber(stats.totalMatches)} />
            <Metric label="Đã kết thúc" value={formatNumber(stats.completedMatches)} />
            <Metric label="Xếp hạng" value={formatNumber(stats.rankedMatches)} />
            <Metric label="Đấu với máy" value={formatNumber(stats.botMatches)} />
          </div>
          <p className="mt-2 text-xs text-ink-muted">{formatNumber(stats.activeMatches)} trận đang diễn ra</p>
        </Card>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Card title={<span className="flex items-center gap-2"><Swords size={16} className="text-gold-500" /> Danh mục Hero</span>} description="Hiện tại · không gồm Hero thử nghiệm và quân Tốt">
          <p className="text-2xl font-semibold tabular-nums">{formatNumber(stats.totalHeroes)}</p>
          <p className="text-sm text-ink-muted">{formatNumber(stats.enabledHeroes)} khả dụng · {formatNumber(stats.inShopHeroes)} đang mở bán</p>
        </Card>
        <Card title={<span className="flex items-center gap-2"><Coins size={16} className="text-gold-500" /> Tổng Coin lưu thông</span>} description="Tổng số dư ví hiện tại">
          <p className="text-2xl font-semibold tabular-nums">{formatNumber(stats.totalCoinBalance)}</p>
        </Card>
        <Card title={<span className="flex items-center gap-2"><Activity size={16} className="text-gold-500" /> Tài khoản quản trị</span>} description="Số tài khoản hiện tại">
          <p className="text-2xl font-semibold tabular-nums">{formatNumber(stats.adminCount)}</p>
        </Card>
      </div>
    </div>
  );
}
// BalancePanel: Báo cáo cân bằng theo mode. `value` null = chưa đủ dữ liệu — hiện rõ, không tự tính.
function BalancePanel({
  mode,
  onModeChange,
  data,
  loading,
  error,
  onRetry
}: {
  mode: Mode;
  onModeChange: (mode: Mode) => void;
  data: AdminBalanceAnalyticsDto | null;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  return (
    <Card
      title="Thống kê cân bằng"
      description="Tỷ lệ chọn Hero, kết quả theo phe và lượt sử dụng kỹ năng. Số liệu Hero không gồm Hero thử nghiệm và quân Tốt."
      actions={
        <div className="flex rounded-lg border border-border bg-surface-2 p-0.5" role="tablist" aria-label="Chọn chế độ">
          {(['ranked', 'bot'] as Mode[]).map(item => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={mode === item}
              onClick={() => onModeChange(item)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${mode === item ? 'bg-gold-500/15 text-gold-400' : 'text-ink-muted hover:text-ink'}`}
            >
              {matchLabel('mode', item)}
            </button>
          ))}
        </div>
      }
    >
      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : loading ? (
        <div className="space-y-3" role="status" aria-label="Đang tải dữ liệu">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : !data || (data.heroes.length === 0 && data.factions.length === 0) ? (
        <EmptyState
          title="Chưa có trận đấu để phân tích"
          description={`Chưa có trận ${matchLabel('mode', mode).toLocaleLowerCase('vi')} đã kết thúc trong khoảng thời gian này.`}
        />
      ) : (
        <BalanceContent data={data} />
      )}
    </Card>
  );
}

function BalanceContent({ data }: { data: AdminBalanceAnalyticsDto }) {
  const topHeroes = useMemo(() => [...data.heroes].sort((a, b) => b.picks - a.picks).slice(0, 8), [data.heroes]);
  const topFactions = useMemo(() => [...data.factions].sort((a, b) => b.matches - a.matches).slice(0, 8), [data.factions]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label="Số trận" value={formatNumber(data.matchCount)} />
        <Metric
          label="Tỷ lệ thắng của bên đi trước"
          value={formatPercent(data.firstMoveAdvantage.value)}
          hint={`cỡ mẫu ${formatNumber(data.firstMoveAdvantage.sampleSize)}`}
        />
        <Metric
          label="Thời lượng trung bình"
          value={data.averageDurationSeconds === null ? '—' : `${formatNumber(Math.round(data.averageDurationSeconds * 10) / 10)} giây`}
        />
        <Metric label="Kỹ năng đã sử dụng" value={formatNumber(data.skills.filter(skill => skill.uses > 0).length)} />
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Hero được chọn nhiều nhất</p>
        {topHeroes.length === 0 ? (
          <EmptyState title="Chưa có dữ liệu chọn hero" />
        ) : (
          <ul className="space-y-1.5">
            {topHeroes.map(hero => (
              <li key={hero.heroId} className="flex items-center gap-3 text-sm">
                <span className="w-32 shrink-0 truncate text-ink">{hero.heroName}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-gold-600/70" style={{ width: `${Math.min(100, hero.pickRate ?? 0)}%` }} />
                </span>
                <span className="w-16 shrink-0 text-right tabular-nums text-ink-muted">{formatPercent(hero.pickRate)}</span>
                <span className="w-24 shrink-0 text-right tabular-nums text-ink-dim">Thắng {formatPercent(hero.winRate)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Hiệu suất theo phe</p>
        {topFactions.length === 0 ? (
          <EmptyState title="Chưa có dữ liệu phe" />
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Phe</th>
                  <th className="text-right">Trận</th>
                  <th className="text-right">Thắng</th>
                  <th className="text-right">Hòa</th>
                  <th className="text-right">Thua</th>
                  <th className="text-right">Tỷ lệ thắng</th>
                </tr>
              </thead>
              <tbody>
                {topFactions.map(faction => (
                  <tr key={faction.factionCode}>
                    <td className="font-medium text-ink">{matchLabel('faction', faction.factionCode)}</td>
                    <td className="text-right tabular-nums">{formatNumber(faction.matches)}</td>
                    <td className="text-right tabular-nums text-ok">{formatNumber(faction.wins)}</td>
                    <td className="text-right tabular-nums text-ink-muted">{formatNumber(faction.draws)}</td>
                    <td className="text-right tabular-nums text-danger">{formatNumber(faction.losses)}</td>
                    <td className="text-right tabular-nums">{formatPercent(faction.winRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// BotPanel: Hiệu suất bot — tách riêng khỏi cân bằng PvP (theo ADMIN_API_GUIDE).
function BotPanel({ data, loading, error, onRetry }: { data: AdminBotAnalyticsDto | null; loading: boolean; error: unknown; onRetry: () => void }) {
  return (
    <Card title="Kết quả đấu với máy" description="Tỷ lệ thắng của máy theo độ khó và theo bộ luật.">
      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : loading ? (
        <div className="space-y-3" role="status" aria-label="Đang tải dữ liệu">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : !data || data.botMatches === 0 ? (
        <EmptyState title="Chưa có trận đấu với máy" description="Chưa có trận nào kết thúc với bot nên chưa có số liệu để hiển thị." />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric label="Trận đấu với máy" value={formatNumber(data.botMatches)} />
            <Metric label="Máy thắng" value={formatNumber(data.botWins)} />
            <Metric label="Người chơi thắng" value={formatNumber(data.playerWins)} />
            <Metric label="Tỷ lệ thắng của máy" value={formatPercent(data.botWinRate)} />
          </div>

          <OutcomeBars group="Kết quả" view="chart" labels={["Máy thắng", "Hòa", "Người chơi thắng"]}
            rows={[{ key: "overall", label: "Kết quả chung", wins: data.botWins, draws: data.draws,
              losses: data.playerWins, matches: data.botMatches, winRate: data.botWinRate }]} />
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Theo độ khó</p>
            {data.byDifficulty.length === 0 ? (
              <EmptyState title="Chưa có dữ liệu độ khó" />
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Độ khó</th>
                      <th className="text-right">Trận</th>
                      <th className="text-right">Máy thắng</th>
                      <th className="text-right">Hòa</th>
                      <th className="text-right">Người chơi thắng</th>
                      <th className="text-right">Tỷ lệ thắng của máy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byDifficulty.map(row => (
                      <tr key={row.difficulty}>
                        <td className="font-medium text-ink">{matchLabel('difficulty', row.difficulty)}</td>
                        <td className="text-right tabular-nums">{formatNumber(row.matches)}</td>
                        <td className="text-right tabular-nums text-ok">{formatNumber(row.wins)}</td>
                        <td className="text-right tabular-nums text-ink-muted">{formatNumber(row.draws)}</td>
                        <td className="text-right tabular-nums text-danger">{formatNumber(row.losses)}</td>
                        <td className="text-right tabular-nums">{formatPercent(row.winRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Theo bộ luật</p>
            {data.byRuleset.length === 0 ? (
              <EmptyState title="Chưa có dữ liệu bộ luật" />
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Bộ luật</th>
                      <th className="text-right">Trận</th>
                      <th className="text-right">Máy thắng</th>
                      <th className="text-right">Tỷ lệ thắng của máy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.byRuleset.map(row => (
                      <tr key={row.rulesetId}>
                        <td className="font-medium text-ink">{row.rulesetCode ?? '—'}</td>
                        <td className="text-right tabular-nums">{formatNumber(row.matches)}</td>
                        <td className="text-right tabular-nums text-ok">{formatNumber(row.wins)}</td>
                        <td className="text-right tabular-nums">{formatPercent(row.winRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

        </div>
      )}
    </Card>
  );
}

// Metric: Ô số nhỏ trong panel.
function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2.5">
      <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-dim">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{value}</p>
      {hint && <p className="text-[0.68rem] text-ink-dim">{hint}</p>}
    </div>
  );
}
