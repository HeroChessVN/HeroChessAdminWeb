import { matchLabel } from '../lib/matchLabels';
// Vai trò file: Trang quản lý Hero — danh sách, tìm kiếm, lọc, phân trang cursor, tạo/sửa/bật-tắt/gán phe.
// Mọi thao tác ghi đều gửi `reason` bắt buộc và có hộp thoại xác nhận.

import { useCallback, useMemo, useState } from 'react';
import { Filter, Plus, RefreshCw, Search, Swords } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { loadChessClasses } from '../lib/chessClasses';
import { usePagedResource, useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_HERO, PERMISSION_SHOP } from '../lib/permissions';
import type { AdminFactionDto, AdminHeroDto, AdminHeroPageDto, ChessClassDto } from '../lib/types';
import { formatCoin, formatNumber } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { HeroWorkshop } from '../components/heroes/HeroWorkshop';
import { HeroForm } from '../components/heroes/HeroForm';
import { HeroDetailDrawer } from '../components/heroes/HeroDetailDrawer';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { classLabel } from '../lib/classLabel';

interface Filters {
  query: string;
  classCode: string;
  factionCode: string;
  enabled: '' | 'true' | 'false';
  inShop: '' | 'true' | 'false';
}

const emptyFilters: Filters = { query: '', classCode: '', factionCode: '', enabled: '', inShop: '' };

export function HeroesPage() {
  const [tab, setTab] = useState('Tướng');
  const { permissions } = useAuth();
  return <div className="space-y-4">
    <nav className="flex flex-wrap gap-2" aria-label="Danh mục tướng">
      {['Tướng', 'Nhân vật lịch sử', 'Nội tại tướng', 'Bảng điểm đội hình'].map(t =>
        <Button key={t} aria-pressed={t === tab} variant={t === tab ? 'primary' : 'secondary'} onClick={() => setTab(t)}>{t}</Button>)}
    </nav>
    {tab === 'Tướng' ? <HeroList /> : <HeroWorkshop key={tab} tab={tab} writable={canWrite(permissions, PERMISSION_HERO)} />}
  </div>;
}

function HeroList() {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_HERO);
  const { notify } = useToast();

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminHeroDto | 'new' | null>(null);
  const [toggling, setToggling] = useState<AdminHeroDto | null>(null);
  const [toggleReason, setToggleReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    (cursor: string | null, signal: AbortSignal) =>
      api.get<AdminHeroPageDto>(
        `/admin/heroes${buildQuery({
          query: applied.query,
          classCode: applied.classCode,
          factionCode: applied.factionCode,
          enabled: applied.enabled === '' ? undefined : applied.enabled,
          inShop: applied.inShop === '' ? undefined : applied.inShop,
          cursor: cursor ?? undefined,
          limit: 50
        })}`,
        signal
      ),
    [applied]
  );

  const heroes = usePagedResource(load, [applied]);
  const factions = useResource<AdminFactionDto[]>(signal => api.get<AdminFactionDto[]>('/admin/factions', signal), []);
  // Lớp quân lấy nguyên từ DB; nhãn hiển thị theo name_vi của bảng chess_class.
  const classes = useResource<ChessClassDto[]>(signal => loadChessClasses(signal), []);

  const classCodes = useMemo(() => {
    const codes = new Set((classes.data ?? []).map(item => item.code));
    for (const hero of heroes.items) codes.add(hero.classCode);
    return [...codes].sort();
  }, [classes.data, heroes.items]);

  const hasAppliedFilters = Object.values(applied).some(Boolean);

  const toggleEnabled = async () => {
    if (!toggling) return;
    // Reason bắt buộc: nếu thiếu thì audit log sẽ ghi dòng rỗng và không truy vết được.
    if (toggleReason.trim().length === 0) {
      notify('Nhập lý do bật hoặc tắt tướng.', 'danger');
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/admin/heroes/${toggling.id}`, { isEnabled: !toggling.isEnabled, reason: toggleReason.trim() });
      notify(`Đã ${toggling.isEnabled ? 'tắt' : 'bật'} tướng ${toggling.name}.`);
      setToggling(null);
      setToggleReason('');
      heroes.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không thể cập nhật trạng thái tướng.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title={
          <span className="flex items-center gap-2">
            <Swords size={18} className="text-gold-500" />
            Danh mục tướng
          </span>
        }
        description={`${formatNumber(heroes.total)} tướng. Tìm theo tên hoặc mã, lọc theo loại quân, phe và trạng thái. Mở chi tiết tướng để gán phe.`}
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={heroes.reload}>
              Làm mới
            </Button>
            {writable && (
              <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>
                Thêm tướng
              </Button>
            )}
          </>
        }
      >
        <form
          className="mb-5 grid gap-3 rounded-lg border border-border bg-surface-2 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]"
          onSubmit={event => {
            event.preventDefault();
            setApplied(filters);
          }}
        >
          <div className="sm:col-span-2 xl:col-span-1">
            <label className="field-label" htmlFor="hero-search">
              Tìm kiếm
            </label>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
              <input
                id="hero-search"
                className="input pl-8"
                placeholder="Tên hoặc mã tướng"
                value={filters.query}
                onChange={event => setFilters(current => ({ ...current, query: event.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="hero-class">
              Loại quân
            </label>
            <select id="hero-class" className="input" value={filters.classCode} onChange={event => setFilters(current => ({ ...current, classCode: event.target.value }))}>
              <option value="">Tất cả</option>
              {classCodes.map(code => (
                <option key={code} value={code}>
                  {classLabel(code, classes.data)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="hero-faction">
              Phe
            </label>
            <select id="hero-faction" className="input" value={filters.factionCode} onChange={event => setFilters(current => ({ ...current, factionCode: event.target.value }))}>
              <option value="">Tất cả</option>
              {(factions.data ?? []).map(faction => (
                <option key={faction.id} value={faction.code}>
                  {faction.name} ({faction.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="hero-enabled">
              Trạng thái sử dụng
            </label>
            <select id="hero-enabled" className="input" value={filters.enabled} onChange={event => setFilters(current => ({ ...current, enabled: event.target.value as Filters['enabled'] }))}>
              <option value="">Tất cả</option>
              <option value="true">Đã bật</option>
              <option value="false">Đã tắt</option>
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="hero-listing">Hiển thị trong cửa hàng</label>
            <select id="hero-listing" className="input" value={filters.inShop} onChange={event => setFilters(current => ({ ...current, inShop: event.target.value as Filters['inShop'] }))}>
              <option value="">Tất cả</option>
              <option value="true">Đang hiện</option>
              <option value="false">Đang ẩn</option>
            </select>
          </div>
          <div className="flex flex-wrap justify-end gap-2 sm:col-span-2 xl:col-span-5">
            <Button type="submit" variant="secondary" icon={<Filter size={15} />}>
              Áp dụng bộ lọc
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFilters(emptyFilters);
                setApplied(emptyFilters);
              }}
            >
              Đặt lại
            </Button>
          </div>
        </form>

        {heroes.error ? (
          <ErrorState error={heroes.error} onRetry={heroes.reload} />
        ) : heroes.loading ? (
          <TableSkeleton rows={6} columns={8} />
        ) : heroes.items.length === 0 ? (
          <EmptyState
            title={hasAppliedFilters ? "Không tìm thấy tướng phù hợp" : "Danh mục chưa có tướng"}
            description={hasAppliedFilters ? "Thay đổi từ khóa hoặc đặt lại bộ lọc." : undefined}
            action={
              writable ? (
                <Button variant="secondary" icon={<Plus size={15} />} onClick={() => setEditing('new')}>
                  Thêm tướng
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tướng</th>
                    <th>Loại quân</th>
                    <th>Phe</th>
                    <th className="text-right">Điểm đội hình</th>
                    <th className="text-right">Giá (xu)</th>
                    <th>Trạng thái sử dụng</th>
                    <th>Cửa hàng</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {heroes.items.map(hero => (
                    <tr key={hero.id}>
                      <td>
                        <button type="button" onClick={() => setSelectedId(hero.id)} aria-label={`Xem chi tiết ${hero.name}`} className="text-left font-semibold text-ink hover:text-gold-400 hover:underline">
                          {hero.name}
                        </button>
                        <p className="font-mono text-xs text-ink-dim">{hero.code}</p>
                      </td>
                      <td className="text-ink-muted">{classLabel(hero.classCode, classes.data)}</td>
                      <td className="text-ink-muted">{hero.factionCodes.length > 0 ? hero.factionCodes.map(code => matchLabel('faction', code)).join(', ') : '—'}</td>
                      <td className="text-right tabular-nums text-ink-muted">{formatNumber(hero.setupPoints)}</td>
                      <td className="text-right tabular-nums text-ink">{formatCoin(hero.coinPrice)}</td>
                      <td>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={hero.isEnabled ? 'ok' : 'danger'}>{hero.isEnabled ? 'Đã bật' : 'Đã tắt'}</Badge>
                          {hero.isStarter && <Badge tone="info">Cấp khi đăng ký</Badge>}
                          {hero.isTestFixture && <Badge tone="warn">Dữ liệu thử nghiệm</Badge>}
                        </div>
                      </td>
                      <td>
                        <Badge tone={hero.isInShop ? 'gold' : 'neutral'}>{hero.isInShop ? 'Đang hiện' : 'Đang ẩn'}</Badge>
                      </td>
                      <td className="text-right">
                        <div className="flex justify-end gap-1.5 whitespace-nowrap">
                          {writable && (
                            <Button variant="secondary" onClick={() => setEditing(hero)}>
                              Chỉnh sửa
                            </Button>
                          )}
                          {writable && (
                            <Button variant={hero.isEnabled ? 'danger' : 'secondary'} onClick={() => setToggling(hero)}>
                              {hero.isEnabled ? 'Tắt' : 'Bật'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {heroes.nextCursor && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" onClick={heroes.loadMore} loading={heroes.loadingMore}>
                  Tải thêm
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

      {selectedId && (
        <HeroDetailDrawer
          heroId={selectedId}
          writable={writable}
          onClose={() => setSelectedId(null)}
          onChanged={() => heroes.reload()}
        />
      )}

      {editing && (
        <HeroForm
          canEditPrice={canWrite(permissions, PERMISSION_SHOP)}
          hero={editing === 'new' ? null : editing}
          classes={classes.data ?? []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            heroes.reload();
          }}
        />
      )}

      <ConfirmDialog
        open={toggling !== null}
        title={toggling?.isEnabled ? `Tắt tướng "${toggling.name}"` : `Bật tướng "${toggling?.name ?? ''}"`}
        description={toggling?.isEnabled ? 'Người chơi sẽ không thể chọn tướng này khi tạo đội hình mới. Hệ thống sẽ ghi lại thao tác này.' : 'Người chơi có thể chọn tướng này nếu đội hình đáp ứng luật chơi. Hệ thống sẽ ghi lại thao tác này.'}
        confirmLabel={toggling?.isEnabled ? 'Tắt tướng' : 'Bật tướng'}
        tone={toggling?.isEnabled ? 'danger' : 'primary'}
        loading={busy}
        onCancel={() => {
          setToggling(null);
          setToggleReason('');
        }}
        onConfirm={toggleEnabled}
      >
        <label className="field-label" htmlFor="toggle-reason">
          Lý do <span className="text-danger">*</span>
        </label>
        <textarea
          id="toggle-reason"
          className="input min-h-20"
          value={toggleReason}
          onChange={event => setToggleReason(event.target.value)}
          placeholder="Ví dụ: cân bằng lại độ mạnh sau bản cập nhật 1.4"
        />
        <p className="mt-1 text-xs text-ink-dim">Bắt buộc, tối đa 500 ký tự.</p>
      </ConfirmDialog>
    </div>
  );
}
