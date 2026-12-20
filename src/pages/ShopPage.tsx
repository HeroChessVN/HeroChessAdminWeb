import { IntegerInput } from '../components/ui/IntegerInput';
// Vai trò file: Màn Cửa hàng — danh sách hero bán, đổi giá, bật/tắt bán, đổi giá hàng loạt và lịch sử mua.
// Mọi thao tác ghi đều cần `reason` và có hộp thoại xác nhận (theo ADMIN_API_GUIDE).

import { useCallback, useMemo, useState } from 'react';
import { Filter, Palette, Percent, Receipt, RefreshCw, Search, ShoppingBag } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorLabel, buildQuery } from '../lib/api';
import { usePagedResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_SHOP } from '../lib/permissions';
import type {
  AdminBatchPriceResultDto,
  AdminShopHeroDto,
  AdminShopHeroPageDto
} from '../lib/types';
import { validCoin, formatCoin, formatNumber } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { ShopCosmetics } from './ShopCosmetics';
import { PurchaseHistoryPage } from './PurchaseHistoryPage';

interface Filters {
  query: string;
  inShop: '' | 'true' | 'false';
}

const emptyFilters: Filters = { query: '', inShop: '' };

export function ShopPage() {
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const activeTab = requestedTab === 'cosmetics' || requestedTab === 'purchases' ? requestedTab : 'heroes';
  const tabs = [
    { id: 'heroes', label: 'Tướng', icon: ShoppingBag },
    { id: 'cosmetics', label: 'Vật phẩm trang trí', icon: Palette },
    { id: 'purchases', label: 'Lịch sử mua', icon: Receipt }
  ];

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-2 rounded-xl border border-border bg-panel p-2" aria-label="Nội dung cửa hàng">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <Link
              key={tab.id}
              id={`shop-tab-${tab.id}`}
              to={tab.id === 'heroes' ? '/shop' : `/shop?tab=${tab.id}`}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm transition-colors ${
                active ? 'bg-gold-500/15 font-semibold text-gold-400' : 'text-ink-muted hover:bg-surface-2 hover:text-ink'
              }`}
            >
              <Icon size={17} aria-hidden="true" />
              {tab.label}
            </Link>
          );
        })}
      </nav>
      <section aria-labelledby={`shop-tab-${activeTab}`}>
        {activeTab === 'heroes' ? <ShopHeroes /> : activeTab === 'cosmetics' ? <ShopCosmetics /> : <PurchaseHistoryPage />}
      </section>
    </div>
  );
}

function ShopHeroes() {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_SHOP);
  const { notify } = useToast();

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);

  // Đối tượng đang sửa giá / bật-tắt bán.
  const [editing, setEditing] = useState<AdminShopHeroDto | null>(null);
  const [price, setPrice] = useState('');
  const [inShop, setInShop] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  // Đổi giá hàng loạt: chỉ các dòng được tick mới được gửi.
  const [bulkOpen, setBulkOpen] = useState(false);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [bulkReason, setBulkReason] = useState('');
  const [bulkResults, setBulkResults] = useState<AdminBatchPriceResultDto['results'] | null>(null);

  const load = useCallback(
    (cursor: string | null, signal: AbortSignal) =>
      api.get<AdminShopHeroPageDto>(
        `/admin/shop/heroes${buildQuery({
          query: applied.query,
          inShop: applied.inShop === '' ? undefined : applied.inShop,
          cursor: cursor ?? undefined,
          limit: 50
        })}`,
        signal
      ),
    [applied]
  );

  const heroes = usePagedResource(load, [applied]);

  const selectedCount = Object.keys(selected).length;

  const openEdit = (item: AdminShopHeroDto) => {
    setEditing(item);
    setPrice(item.hero.coinPrice);
    setInShop(item.hero.isInShop);
    setReason('');
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!validCoin(price)) {
      notify('Giá phải là số nguyên từ 0 đến 9.223.372.036.854.775.807 xu.', 'danger');
      return;
    }
    if (reason.trim().length === 0) {
      notify('Nhập lý do đổi giá hoặc thay đổi trạng thái hiển thị trong cửa hàng.', 'danger');
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/admin/shop/heroes/${editing.hero.id}`, {
        coinPrice: price,
        isInShop: inShop,
        reason: reason.trim()
      });
      notify(`Đã cập nhật cửa hàng cho tướng ${editing.hero.name}.`);
      setEditing(null);
      heroes.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không cập nhật được cửa hàng.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const toggleInShop = (item: AdminShopHeroDto) => {
    openEdit(item);
    setInShop(!item.hero.isInShop);
  };

  const runBatch = async () => {
    const items = Object.entries(selected).map(([heroId, coinPrice]) => ({ heroId, coinPrice }));
    if (items.length === 0) {
      notify('Chọn ít nhất một tướng để đổi giá hàng loạt.', 'danger');
      return;
    }
    if (bulkReason.trim().length === 0) {
      notify('Bắt buộc có lý do khi đổi giá hàng loạt.', 'danger');
      return;
    }
    if (items.length > 200) {
      notify('Mỗi lần chỉ cập nhật được tối đa 200 tướng.', 'danger');
      return;
    }
    const invalid = items.find(item => !validCoin(item.coinPrice));
    if (invalid) {
      notify(`Giá của tướng ${invalid.heroId.slice(0, 8)}… phải là số nguyên từ 0 đến 9.223.372.036.854.775.807 xu.`, 'danger');
      return;
    }
    setBusy(true);
    try {
      const result = await api.patch<AdminBatchPriceResultDto>('/admin/shop/prices', { items, reason: bulkReason.trim() });
      setBulkResults(result.results);
      const failed = result.results.filter(row => !row.succeeded);
      notify(
        failed.length === 0
          ? `Đã đổi giá ${formatNumber(result.results.length)} tướng.`
          : `Đổi giá ${formatNumber(result.results.length - failed.length)}/${formatNumber(result.results.length)} tướng thành công, ${formatNumber(failed.length)} tướng chưa đổi được giá.`,
        failed.length === 0 ? 'ok' : 'danger'
      );
      setSelected({});
      heroes.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không đổi được giá hàng loạt.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  const bulkRows = useMemo(
    () => heroes.items.filter(item => item.hero.id in selected).map(item => ({ item, coinPrice: selected[item.hero.id] ?? item.hero.coinPrice })),
    [heroes.items, selected]
  );

  return (
    <div className="space-y-5">
      <Card
        title={
          <span className="flex items-center gap-2">
            <ShoppingBag size={18} className="text-gold-500" />
            Danh sách tướng trong cửa hàng
          </span>
        }
        description={`${formatNumber(heroes.total)} tướng. Chọn “Sửa giá” để đổi giá một tướng. Để đổi giá nhiều tướng, đánh dấu các tướng rồi chọn “Đổi giá hàng loạt”.`}
        actions={
          <>
            <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={heroes.reload}>
              Làm mới
            </Button>
            {writable && (
              <Button
                variant="primary"
                icon={<Percent size={15} />}
                onClick={() => {
                  setBulkResults(null);
                  setBulkReason('');
                  setBulkOpen(true);
                }}
              >
                Đổi giá hàng loạt{selectedCount > 0 ? ` (${selectedCount})` : ''}
              </Button>
            )}
          </>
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
            <label className="field-label" htmlFor="shop-search">
              Tìm kiếm
            </label>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
              <input
                id="shop-search"
                className="input pl-8"
                placeholder="Tên hoặc mã tướng"
                value={filters.query}
                onChange={event => setFilters(current => ({ ...current, query: event.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="shop-in-shop">
              Hiển thị trong cửa hàng
            </label>
            <select
              id="shop-in-shop"
              className="input"
              value={filters.inShop}
              onChange={event => setFilters(current => ({ ...current, inShop: event.target.value as Filters['inShop'] }))}
            >
              <option value="">Tất cả</option>
              <option value="true">Đang hiện</option>
              <option value="false">Đang ẩn</option>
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

        {heroes.error ? (
          <ErrorState error={heroes.error} onRetry={heroes.reload} />
        ) : heroes.loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : heroes.items.length === 0 ? (
          <EmptyState title="Không có tướng nào khớp bộ lọc" description="Thử xóa bộ lọc để xem toàn bộ danh mục tướng." />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    {writable && <th className="w-10">Chọn</th>}
                    <th>Tướng</th>
                    <th className="text-right">Giá</th>
                    <th className="text-right">Lượt mua</th>
                    <th>Trạng thái</th>
                    <th className="text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {heroes.items.map(item => (
                    <tr key={item.hero.id}>
                      {writable && (
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Chọn ${item.hero.name}`}
                            checked={item.hero.id in selected}
                            onChange={event =>
                              setSelected(current => {
                                const next = { ...current };
                                if (event.target.checked) next[item.hero.id] = item.hero.coinPrice;
                                else delete next[item.hero.id];
                                return next;
                              })
                            }
                          />
                        </td>
                      )}
                      <td>
                        <p className="font-medium text-ink">{item.hero.name}</p>
                        <p className="font-mono text-xs text-ink-dim">{item.hero.code}</p>
                      </td>
                      <td className="text-right tabular-nums text-ink">{formatCoin(item.hero.coinPrice)}</td>
                      <td className="text-right tabular-nums text-ink-muted">{formatNumber(item.purchaseCount)}</td>
                      <td>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={item.hero.isInShop ? 'gold' : 'neutral'}>{item.hero.isInShop ? 'Đang hiện' : 'Đang ẩn'}</Badge>
                          <Badge tone={item.purchasable ? 'ok' : 'warn'}>{item.purchasable ? 'Có thể mua' : 'Không thể mua'}</Badge>
                          {!item.hero.isEnabled && <Badge tone="danger">Tướng đã tắt</Badge>}
                        </div>
                      </td>
                      <td className="text-right">
                        {writable && (
                          <div className="flex justify-end gap-1.5">
                            <Button variant="secondary" onClick={() => openEdit(item)}>
                              Sửa giá
                            </Button>
                            <Button variant={item.hero.isInShop ? 'danger' : 'ghost'} onClick={() => toggleInShop(item)}>
                              {item.hero.isInShop ? 'Ẩn khỏi cửa hàng' : 'Hiện trong cửa hàng'}
                            </Button>
                          </div>
                        )}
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


      {/* Sửa giá / bật-tắt bán một hero */}
      <ConfirmDialog
        open={editing !== null}
        title={editing ? `Cập nhật cửa hàng — ${editing.hero.name}` : ''}
        description="Giá mới có hiệu lực ngay. Người chơi đang chọn đội hình có thể phải tải lại dữ liệu."
        confirmLabel="Lưu"
        tone="primary"
        loading={busy}
        onCancel={() => setEditing(null)}
        onConfirm={saveEdit}
      >
        <div className="space-y-3">
          <div>
            <label className="field-label" htmlFor="shop-price">
              Giá bán (xu)
            </label>
            <IntegerInput id="shop-price" className="input tabular-nums" value={price} onValueChange={nextValue => setPrice(nextValue)} />
          </div>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={inShop} onChange={event => setInShop(event.target.checked)} />
            Hiển thị trong cửa hàng
          </label>
          <div>
            <label className="field-label" htmlFor="shop-reason">
              Lý do <span className="text-danger">*</span>
            </label>
            <textarea
              id="shop-reason"
              className="input min-h-20"
              value={reason}
              onChange={event => setReason(event.target.value)}
              placeholder="Ví dụ: giảm giá đợt tháng 11"
            />
            <p className="mt-1 text-xs text-ink-dim">Bắt buộc, tối đa 500 ký tự.</p>
          </div>
        </div>
      </ConfirmDialog>

      {/* Đổi giá hàng loạt */}
      <ConfirmDialog
        open={bulkOpen}
        title="Đổi giá hàng loạt"
        description="Hệ thống lưu giá riêng cho từng tướng. Nếu có lỗi, chỉ cần kiểm tra lại các tướng báo lỗi. Giá đã lưu thành công vẫn giữ nguyên."
        confirmLabel="Đổi giá"
        tone="danger"
        loading={busy}
        onCancel={() => {
          setBulkOpen(false);
          setBulkResults(null);
        }}
        onConfirm={runBatch}
      >
        <div className="space-y-3">
          {bulkRows.length === 0 ? (
            <p className="text-sm text-ink-muted">Chưa chọn tướng nào. Đánh dấu ở cột "Chọn" của bảng phía trên.</p>
          ) : (
            <ul className="max-h-56 space-y-2 overflow-y-auto">
              {bulkRows.map(row => (
                <li key={row.item.hero.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{row.item.hero.name}</span>
                  <IntegerInput
                    className="input w-28 tabular-nums"
                    aria-label={`Giá mới cho ${row.item.hero.name}`}
                    value={row.coinPrice}
                    onValueChange={nextValue =>
                      setSelected(current => ({ ...current, [row.item.hero.id]: nextValue }))
                    }
                  />
                </li>
              ))}
            </ul>
          )}
          <div>
            <label className="field-label" htmlFor="bulk-reason">
              Lý do <span className="text-danger">*</span>
            </label>
            <textarea
              id="bulk-reason"
              className="input min-h-20"
              value={bulkReason}
              onChange={event => setBulkReason(event.target.value)}
              placeholder="Ví dụ: đồng giá đợt khuyến mãi tháng 11"
            />
          </div>
          {bulkResults && bulkResults.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border bg-surface-2 p-2 text-xs">
              {bulkResults.map(row => (
                <li key={row.heroId} className={row.succeeded ? 'text-ok' : 'text-danger'}>
                  {row.succeeded ? '✓' : '✗'} {row.heroId.slice(0, 8)}… {row.succeeded ? formatCoin(row.coinPrice) : errorLabel(row.errorCode, row.errorMessage)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
}
