import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HeroRanking } from '../components/analytics/HeroRanking';
import { OutcomeBars } from '../components/analytics/OutcomeBars';
import { loadHeroCatalog } from '../lib/adminHeroCatalog';
import { loadChessClasses } from '../lib/chessClasses';
import { matchLabel } from '../lib/matchLabels';
import { useAuth } from '../auth/AuthContext';
import { hasPermission, PERMISSION_HERO } from '../lib/permissions';
import { BarChart3, Bot, RefreshCw, TrendingUp } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { periodQuery, type AnalyticsPeriod } from '../lib/analyticsPeriod';
import { AnalyticsPeriodSelect } from '../components/AnalyticsPeriodSelect';
import { useResource } from '../lib/useResource';
import type { AdminBalanceAnalyticsDto, AdminBotAnalyticsDto } from '../lib/types';
import { formatNumber, formatPercent } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Skeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';

type Mode = 'ranked' | 'bot';

export function AnalyticsPage() {
  const [params] = useSearchParams();
  const initialPeriod = params.get('period');
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'bot' ? 'bot' : 'ranked');
  const [period, setPeriod] = useState<AnalyticsPeriod>(initialPeriod === '7' || initialPeriod === '90' || initialPeriod === 'all' ? initialPeriod : '30');
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [heroClass, setHeroClass] = useState('');
  const [rankMetric, setRankMetric] = useState<'winRate' | 'picks'>('winRate');
  const { permissions } = useAuth();
  const canReadCatalog = hasPermission(permissions, PERMISSION_HERO);
  const catalog = useResource(signal => canReadCatalog ? loadHeroCatalog(signal) : Promise.resolve(null), [canReadCatalog]);
  const classes = useResource(signal => canReadCatalog ? loadChessClasses(signal) : Promise.resolve(null), [canReadCatalog]);
  const range = useMemo(() => periodQuery(period), [period]);

  const balance = useResource<AdminBalanceAnalyticsDto>(signal => api.get(`/admin/analytics/balance${buildQuery({ mode, ...range })}`, signal), [mode, period]);
  const bot = useResource<AdminBotAnalyticsDto>(signal => api.get(`/admin/analytics/bot${buildQuery(range)}`, signal), [period]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight text-ink">
            <BarChart3 size={19} className="text-gold-500" />
            Kết quả trận và cân bằng
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">
            Dữ liệu từ các trận đã kết thúc, lọc theo ngày tạo trận.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2"><AnalyticsPeriodSelect value={period} onChange={setPeriod} />
          <div className="flex rounded-lg border border-border bg-surface-2 p-0.5" role="tablist" aria-label="Chọn chế độ">
            {(['ranked', 'bot'] as Mode[]).map(item => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={mode === item}
                onClick={() => setMode(item)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${mode === item ? 'bg-gold-500/15 text-gold-400' : 'text-ink-muted hover:text-ink'}`}
              >
                {matchLabel('mode', item)}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg border border-border bg-surface-2 p-0.5" role="group" aria-label="Dạng hiển thị">
            {(['chart', 'table'] as const).map(item => (
              <Button key={item} variant="ghost" aria-pressed={view === item} className={view === item ? "bg-panel text-ink" : ""} onClick={() => setView(item)}>
                {item === 'chart' ? 'Biểu đồ' : 'Bảng số liệu'}
              </Button>
            ))}
          </div>
          <Button
            variant="secondary"
            icon={<RefreshCw size={15} />}
            onClick={() => {
              balance.reload();
              bot.reload();
              catalog.reload();
              classes.reload();
            }}
          >
            Làm mới
          </Button>
        </div>
      </div>

      {balance.error ? (
        <Card>
          <ErrorState error={balance.error} onRetry={balance.reload} />
        </Card>
      ) : balance.loading ? (
        <Card>
          <Skeleton className="h-64 w-full" />
        </Card>
      ) : balance.data ? (
        <>
          <Card
            title={
              <span className="flex items-center gap-2">
                <TrendingUp size={17} className="text-gold-500" />
                Tổng quan · {matchLabel('mode', mode)}
              </span>
            }
            description={`${formatNumber(balance.data.matchCount)} trận · ${formatNumber(balance.data.playerMatchCount)} lượt thi đấu của người chơi.`}
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="Số trận" value={formatNumber(balance.data.matchCount)} />
              <Metric
                label="Tỷ lệ thắng của bên đi trước"
                value={formatPercent(balance.data.firstMoveAdvantage.value)}
                hint={`cỡ mẫu ${formatNumber(balance.data.firstMoveAdvantage.sampleSize)}`}
              />
              <Metric
                label="Thời lượng trung bình"
                value={
                  balance.data.averageDurationSeconds === null
                    ? 'chưa đủ dữ liệu'
                    : `${formatNumber(Math.round(balance.data.averageDurationSeconds * 10) / 10)} giây`
                }
              />
              <Metric label="Kỹ năng đã sử dụng" value={formatNumber(balance.data.skills.filter(skill => skill.uses > 0).length)} />
            </div>
          </Card>

          <Card title="Kết quả theo phe" description="Thắng, hòa và thua theo số trận ghi nhận của từng phe.">
            <OutcomeBars group="Phe" view={view} rows={balance.data.factions.map(faction => ({
              ...faction, key: faction.factionCode, label: matchLabel('faction', faction.factionCode)
            }))} />
          </Card>
          <HeroRanking heroes={balance.data.heroes} catalog={canReadCatalog ? catalog.data : null} classes={classes.data}
            view={view} onShowTable={() => setView('table')} group={heroClass} onGroupChange={setHeroClass}
            metric={rankMetric} onMetricChange={setRankMetric} />
          <Card title="Tần suất sử dụng kỹ năng" description="Số lượt dùng thực tế theo kỹ năng đã xuất hiện trong trận.">
            {balance.data.skills.length === 0 ? (
              <EmptyState title="Chưa có kỹ năng nào được sử dụng" />
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Kỹ năng</th>
                      <th>Mã</th>
                      <th className="text-right">Số lượt dùng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {balance.data.skills.map(skill => (
                      <tr key={skill.skillId}>
                        <td className="text-ink">{skill.skillName}</td>
                        <td className="font-mono text-xs text-ink-dim">{skill.skillCode}</td>
                        <td className="text-right tabular-nums text-ink">{formatNumber(skill.uses)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}

      <Card
        title={
          <span className="flex items-center gap-2">
            <Bot size={17} className="text-gold-500" />
            Kết quả đấu với máy
          </span>
        }
        description="Kết quả từ góc nhìn của máy."
      >
        {bot.error ? (
          <ErrorState error={bot.error} onRetry={bot.reload} />
        ) : bot.loading ? (
          <Skeleton className="h-48 w-full" />
        ) : !bot.data || bot.data.botMatches === 0 ? (
          <EmptyState title="Chưa có trận đấu với máy" description="Chưa ghi nhận trận đấu với máy đã kết thúc trong khoảng thời gian này." />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="Trận đấu với máy" value={formatNumber(bot.data.botMatches)} />
              <Metric label="Máy thắng" value={formatNumber(bot.data.botWins)} />
              <Metric label="Người chơi thắng" value={formatNumber(bot.data.playerWins)} />
              <Metric label="Tỷ lệ thắng của máy" value={formatPercent(bot.data.botWinRate)} />
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Theo độ khó</p>
              <OutcomeBars group="Độ khó" view={view} labels={['Máy thắng', 'Hòa', 'Người chơi thắng']}
                rows={bot.data.byDifficulty.map(row => ({ ...row, key: row.difficulty, label: matchLabel('difficulty', row.difficulty) }))} />
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Theo bộ luật</p>
              <OutcomeBars group="Bộ luật" view={view} labels={['Máy thắng', 'Hòa', 'Người chơi thắng']}
                rows={bot.data.byRuleset.map(row => ({ ...row, key: row.rulesetId, label: row.rulesetCode ?? 'Chưa xác định' }))} />
            </div>
          </div>
        )}
      </Card>

    </div>
  );
}

// Metric: Ô số nhỏ.
function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2.5">
      <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-dim">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-ink">{value}</p>
      {hint && <p className="text-[0.68rem] text-ink-dim">{hint}</p>}
    </div>
  );
}
