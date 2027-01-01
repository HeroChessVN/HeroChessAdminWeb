import {useSearchParams} from 'react-router-dom';
import { CatalogStatus, CatalogBadge, useCatalogStatus } from '../components/releases/CatalogStatus';
import { matchLabel } from '../lib/matchLabels';
// Vai trò file: Trang quản lý Hero — danh sách, tìm kiếm, lọc, phân trang cursor, tạo/sửa/bật-tắt/gán phe.
// Mọi thao tác ghi đều gửi `reason` bắt buộc và có hộp thoại xác nhận.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pencil, Plus, Power, PowerOff, Search } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { loadChessClasses } from '../lib/chessClasses';
import { useAppliedFilters, usePagedResource, useResource } from '../lib/useResource';
import { useTabFocus } from '../lib/useTabFocus';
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
import { useSort } from '../components/ui/useSort';
import { classLabel } from '../lib/classLabel';

interface Filters {
  query: string;
  classCode: string;
  factionCode: string;
  enabled: '' | 'true' | 'false';
  inShop: '' | 'true' | 'false';
}

const emptyFilters: Filters = { query: '', classCode: '', factionCode: '', enabled: '', inShop: '' };

const tabs = ['Tướng', 'Nhân vật lịch sử', 'Nội tại tướng', 'Bảng điểm đội hình'] as const;

export function HeroesPage() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<string>(params.get('section') === 'sp' ? tabs[3] : params.get('section') === 'hero_trait' ? tabs[2] : params.get('section') === 'historical_character' ? tabs[1] : tabs[0]);
  const { permissions } = useAuth();
  const nav = useTabFocus(tab);
  const tabNav = (
    <nav ref={nav} className="page-tabs" aria-label="Danh mục tướng">
      {tabs.map(label => (
        <button key={label} type="button" className="page-tab" aria-pressed={label === tab} onClick={() => setTab(label)}>
          {label}
        </button>
      ))}
    </nav>
  );
  return <CatalogStatus kind="hero">{tab === 'Tướng'
    ? <HeroList tabs={tabNav} />
    : <HeroWorkshop key={tab} tab={tab} tabs={tabNav} writable={canWrite(permissions, PERMISSION_HERO)} />}</CatalogStatus>;
}

function HeroList({ tabs }: { tabs: ReactNode }) {
  const { permissions } = useAuth();
  const sync = useCatalogStatus();
  const traits = new Map(sync.rows?.map(row => [row.key, row.catalog?.fields['Nội tại']]));
  const writable = canWrite(permissions, PERMISSION_HERO);
  const { notify } = useToast();

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const applied = useAppliedFilters(filters);
  const [heroParams, setHeroParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState<string | null>(heroParams.get('hero'));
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

  const sort = useSort(heroes.items, [
    ['Tướng', hero => hero.name],
    ['Loại quân', hero => classLabel(hero.classCode, classes.data)],
    ['Phe', hero => hero.factionCodes.map(code => matchLabel('faction', code)).join(', ') || null],
    ['Điểm đội hình', hero => hero.setupPoints],
    ['Giá (xu)', hero => Number(hero.coinPrice)],
    ['Trạng thái sử dụng', hero => hero.isEnabled ? 'Đã bật' : 'Đã tắt'],
    ['Cửa hàng', hero => hero.isInShop ? 'Đang hiện' : 'Đang ẩn'],
    ['Thao tác']
  ]);
  // Sắp xếp chỉ đúng khi đã có đủ dòng, nên tải nốt các trang còn lại.
  const { loadMore, error: loadError } = heroes;
  useEffect(() => {
    if (sort.active && !loadError) loadMore();
  }, [sort.active, loadError, loadMore]);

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
      heroes.reload(); sync.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không thể cập nhật trạng thái tướng.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title="Danh mục tướng"
        tabs={tabs}
        filters={
          <>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
              <input
                id="hero-search" aria-label="Tìm kiếm"
                className="input pl-8"
                placeholder="Tên hoặc mã tướng"
                value={filters.query}
                onChange={event => setFilters(current => ({ ...current, query: event.target.value }))}
              />
            </div>
            <select id="hero-class" aria-label="Loại quân" className="input" value={filters.classCode} onChange={event => setFilters(current => ({ ...current, classCode: event.target.value }))}>
              <option value="">Loại quân</option>
              {classCodes.map(code => (
                <option key={code} value={code}>
                  {classLabel(code, classes.data)}
                </option>
              ))}
            </select>
            <select id="hero-faction" aria-label="Phe" className="input" value={filters.factionCode} onChange={event => setFilters(current => ({ ...current, factionCode: event.target.value }))}>
              <option value="">Phe</option>
              {(factions.data ?? []).map(faction => (
                <option key={faction.id} value={faction.code}>
                  {faction.name}
                </option>
              ))}
            </select>
            <select id="hero-enabled" aria-label="Trạng thái" className="input" value={filters.enabled} onChange={event => setFilters(current => ({ ...current, enabled: event.target.value as Filters['enabled'] }))}>
              <option value="">Trạng thái</option>
              <option value="true">Đã bật</option>
              <option value="false">Đã tắt</option>
            </select>
            <select id="hero-listing" aria-label="Cửa hàng" className="input" value={filters.inShop} onChange={event => setFilters(current => ({ ...current, inShop: event.target.value as Filters['inShop'] }))}>
              <option value="">Cửa hàng</option>
              <option value="true">Hiện cửa hàng</option>
              <option value="false">Ẩn cửa hàng</option>
            </select>
          </>
        }
        actions={
          writable && (
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing('new')}>
              Thêm tướng
            </Button>
          )
        }
      >
        {heroes.error ? (
          <ErrorState error={heroes.error} onRetry={heroes.reload} />
        ) : heroes.loading ? (
          <TableSkeleton rows={6} columns={8} />
        ) : heroes.items.length === 0 ? (
          <EmptyState
            title={hasAppliedFilters ? "Không tìm thấy tướng phù hợp" : "Danh mục chưa có tướng"}
            description={hasAppliedFilters ? "Thử đổi từ khóa hoặc chọn lại bộ lọc." : undefined}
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
            <div className="table-scroll max-h-[68vh] [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10">
              <table className="data-table">
                <thead>
                  <tr>
                    {sort.head}
                  </tr>
                </thead>
                <tbody>
                  {sort.sorted.map(hero => (
                    <tr key={hero.id}>
                      <td>
                        <button type="button" onClick={() => setSelectedId(hero.id)} aria-label={`Xem chi tiết ${hero.name}`} className="text-left font-semibold text-ink hover:text-gold-400 hover:underline">
                          {hero.name}
                        </button>
                        <p className="text-xs text-ink-muted">Nội tại · {traits.get('hero:' + hero.id) ?? hero.traitCode ?? (hero.traitId ? 'Đã gán' : 'Chưa gán')}</p>
                        <CatalogBadge kind="hero" id={hero.id} />
                      </td>
                      <td className="text-ink-muted">{classLabel(hero.classCode, classes.data)}</td>
                      <td className="text-ink-muted">{hero.factionCodes.length > 0 ? hero.factionCodes.map(code => matchLabel('faction', code)).join(', ') : '—'}</td>
                      <td className="tabular-nums text-ink-muted">{formatNumber(hero.setupPoints)}</td>
                      <td className="tabular-nums text-ink">{formatCoin(hero.coinPrice)}</td>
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
                      <td>
                        <div className="-ml-2 flex gap-0.5">
                          {writable && (
                            <Button variant="secondary" title="Chỉnh sửa" icon={<Pencil size={16} />} onClick={() => setEditing(hero)} />
                          )}
                          {writable && (
                            <Button variant={hero.isEnabled ? 'danger' : 'secondary'} title={hero.isEnabled ? 'Tắt' : 'Bật'} icon={hero.isEnabled ? <PowerOff size={16} /> : <Power size={16} />} onClick={() => setToggling(hero)} />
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
          onClose={() => { setSelectedId(null); if (heroParams.has('hero')) setHeroParams({}, {replace:true}); }}
          onChanged={() => { heroes.reload(); sync.reload(); }}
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
            heroes.reload(); sync.reload();
          }}
        />
      )}

      <ConfirmDialog
        open={toggling !== null}
        dirty={!!toggleReason}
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
          className="input min-h-20" aria-required maxLength={500}
          value={toggleReason}
          onChange={event => setToggleReason(event.target.value)}
          placeholder="Ví dụ: cân bằng lại độ mạnh sau bản cập nhật 1.4"
        />
        <p className="mt-1 text-xs text-ink-dim">Bắt buộc, tối đa 500 ký tự.</p>
      </ConfirmDialog>
    </div>
  );
}
