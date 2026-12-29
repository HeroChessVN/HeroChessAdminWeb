import { IntegerInput } from '../components/ui/IntegerInput';
// Vai trò file: Màn Cửa hàng — danh sách hero bán, đổi giá, bật/tắt bán, đổi giá hàng loạt và lịch sử mua.
// Mọi thao tác ghi đều cần `reason` và có hộp thoại xác nhận (theo ADMIN_API_GUIDE).

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Eye, EyeOff, Percent, Search, Tag } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, errorLabel, buildQuery } from '../lib/api';
import { useAppliedFilters, usePagedResource } from '../lib/useResource';
import { useTabFocus } from '../lib/useTabFocus';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_SHOP } from '../lib/permissions';
import type {
  AdminBatchPriceResultDto,
  AdminShopHeroDto,
  AdminShopHeroPageDto
} from '../lib/types';
import { validHeroPrice, heroPriceHint, formatCoin, formatNumber } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { TableSkeleton } from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useSort } from '../components/ui/useSort';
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
  const nav = useTabFocus(activeTab);
  const tabs = (
    <nav ref={nav} className="page-tabs" aria-label="Nội dung cửa hàng">
      {[['heroes', 'Tướng'], ['cosmetics', 'Vật phẩm trang trí'], ['purchases', 'Lịch sử mua']].map(([id, label]) => (
        <Link
          key={id}
          to={id === 'heroes' ? '/shop' : `/shop?tab=${id}`}
          aria-current={activeTab === id ? 'page' : undefined}
          className="page-tab"
        >
          {label}
        </Link>
      ))}
    </nav>
  );

  if (activeTab === 'cosmetics') return <ShopCosmetics tabs={tabs} />;
  if (activeTab === 'purchases') return <PurchaseHistoryPage tabs={tabs} />;
  return <ShopHeroes tabs={tabs} />;
}

function ShopHeroes({ tabs }: { tabs: ReactNode }) {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_SHOP);
  const { notify } = useToast();

  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const applied = useAppliedFilters(filters);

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

  const sort = useSort(heroes.items, [
    ['Tướng', item => item.hero.name],
    ['Giá', item => Number(item.hero.coinPrice)],
    ['Lượt mua', item => item.purchaseCount],
    ['Trạng thái', item => `${item.hero.isInShop ? 'Đang hiện' : 'Đang ẩn'} ${item.purchasable ? 'Có thể mua' : 'Không thể mua'}`],
    ['Thao tác']
  ]);
  // Sắp xếp chỉ đúng khi đã có đủ dòng, nên tải nốt các trang còn lại.
  const { loadMore, error: loadError } = heroes;
  useEffect(() => {
    if (sort.active && !loadError) loadMore();
  }, [sort.active, loadError, loadMore]);

  const selectedCount = Object.keys(selected).length;

  const openEdit = (item: AdminShopHeroDto) => {
    setEditing(item);
    setPrice(item.hero.coinPrice);
    setInShop(item.hero.isInShop);
    setReason('');
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!validHeroPrice(price)) {
      notify(heroPriceHint, 'danger');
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
    const invalid = items.find(item => !validHeroPrice(item.coinPrice));
    if (invalid) {
      notify(heroPriceHint, 'danger');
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
        title="Danh sách tướng trong cửa hàng"
        tabs={tabs}
        filters={
          <>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-dim" />
              <input
                id="shop-search" aria-label="Tìm kiếm"
                className="input pl-8"
                placeholder="Tên hoặc mã tướng"
                value={filters.query}
                onChange={event => setFilters(current => ({ ...current, query: event.target.value }))}
              />
            </div>
            <select
              id="shop-in-shop" aria-label="Hiển thị trong cửa hàng"
              className="input"
              value={filters.inShop}
              onChange={event => setFilters(current => ({ ...current, inShop: event.target.value as Filters['inShop'] }))}
            >
              <option value="">Hiển thị</option>
              <option value="true">Đang hiện</option>
              <option value="false">Đang ẩn</option>
            </select>
          </>
        }
        actions={
          writable && (
            <Button
              variant="primary"
              icon={<Percent size={15} />}
              disabled={selectedCount === 0}
              title={selectedCount === 0 ? 'Chọn tướng ở cột Chọn trước' : undefined}
              onClick={() => {
                setBulkResults(null);
                setBulkReason('');
                setBulkOpen(true);
              }}
            >
              Đổi giá hàng loạt{selectedCount > 0 ? ` (${selectedCount})` : ''}
            </Button>
          )
        }
      >
        {heroes.error ? (
          <ErrorState error={heroes.error} onRetry={heroes.reload} />
        ) : heroes.loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : heroes.items.length === 0 ? (
          <EmptyState title="Không có tướng nào khớp bộ lọc" description="Thử đổi từ khóa hoặc chọn lại bộ lọc." />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    {writable && <th className="w-10">Chọn</th>}
                    {sort.head}
                  </tr>
                </thead>
                <tbody>
                  {sort.sorted.map(item => (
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
                      </td>
                      <td className="tabular-nums text-ink">{formatCoin(item.hero.coinPrice)}</td>
                      <td className="tabular-nums text-ink-muted">{formatNumber(item.purchaseCount)}</td>
                      <td>
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={item.hero.isInShop ? 'gold' : 'neutral'}>{item.hero.isInShop ? 'Đang hiện' : 'Đang ẩn'}</Badge>
                          <Badge tone={item.purchasable ? 'ok' : 'warn'}>{item.purchasable ? 'Có thể mua' : 'Không thể mua'}</Badge>
                          {!item.hero.isEnabled && <Badge tone="danger">Tướng đã tắt</Badge>}
                        </div>
                      </td>
                      <td>
                        {writable && (
                          <div className="-ml-2 flex gap-0.5">
                            <Button variant="secondary" title="Sửa giá" icon={<Tag size={16} />} onClick={() => openEdit(item)} />
                            <Button variant={item.hero.isInShop ? 'danger' : 'ghost'} title={item.hero.isInShop ? 'Ẩn khỏi cửa hàng' : 'Hiện trong cửa hàng'} icon={item.hero.isInShop ? <EyeOff size={16} /> : <Eye size={16} />} onClick={() => toggleInShop(item)} />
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
        description={heroPriceHint + ' Giá mới có hiệu lực ngay.'}
        confirmLabel="Lưu"
        tone="primary"
        form
        loading={busy}
        onCancel={() => setEditing(null)}
        onConfirm={saveEdit}
      >
        <div className="space-y-3">
          <div>
            <label className="field-label" htmlFor="shop-price">
              Giá bán (xu)
            </label>
            <IntegerInput id="shop-price" aria-required className="input tabular-nums" value={price} onValueChange={nextValue => setPrice(nextValue)} />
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
              className="input min-h-20" aria-required maxLength={500}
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
        description={heroPriceHint + ' Nếu có lỗi, chỉ cần kiểm tra lại các tướng báo lỗi. Giá đã lưu thành công vẫn giữ nguyên.'}
        confirmLabel="Đổi giá"
        cancelLabel={bulkResults ? 'Đóng' : 'Hủy'}
        confirmDisabled={bulkRows.length === 0}
        tone="primary"
        form
        loading={busy}
        onCancel={() => {
          setBulkOpen(false);
          setBulkResults(null);
        }}
        onConfirm={runBatch}
      >
        <div className="space-y-3">
          {bulkRows.length > 0 && (<>
            <ul className="max-h-56 space-y-2 overflow-y-auto">
              {bulkRows.map(row => (
                <li key={row.item.hero.id} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{row.item.hero.name}</span>
                  <IntegerInput
                    className="input w-28 tabular-nums" aria-required
                    aria-label={`Giá mới cho ${row.item.hero.name}`}
                    value={row.coinPrice}
                    onValueChange={nextValue =>
                      setSelected(current => ({ ...current, [row.item.hero.id]: nextValue }))
                    }
                  />
                </li>
              ))}
            </ul>
          <div>
            <label className="field-label" htmlFor="bulk-reason">
              Lý do <span className="text-danger">*</span>
            </label>
            <textarea
              id="bulk-reason"
              className="input min-h-20" aria-required maxLength={500}
              value={bulkReason}
              onChange={event => setBulkReason(event.target.value)}
              placeholder="Ví dụ: đồng giá đợt khuyến mãi tháng 11"
            />
          </div>
          </>)}
          {bulkResults && bulkResults.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border bg-surface-2 p-2 text-xs">
              {bulkResults.map(row => (
                <li key={row.heroId} className={row.succeeded ? 'text-ok' : 'text-danger'}>
                  {row.succeeded ? '✓' : '✗'} {heroes.items.find(item => item.hero.id === row.heroId)?.hero.name ?? row.heroId.slice(0, 8)}: {row.succeeded ? formatCoin(row.coinPrice) : errorLabel(row.errorCode, row.errorMessage)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </ConfirmDialog>
    </div>
  );
}
