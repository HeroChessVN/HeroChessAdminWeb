import { Tag } from 'lucide-react';
import { IntegerInput } from '../components/ui/IntegerInput';
import { useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_SHOP } from '../lib/permissions';
import { validCoin, formatCoin } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import { useSort } from '../components/ui/useSort';

interface ShopCosmetic {
  id: string;
  kind: 'board' | 'piece';
  code: string;
  name: string;
  coinPrice: string;
  isEnabled: boolean;
}

export function ShopCosmetics({ tabs }: { tabs: ReactNode }) {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_SHOP);
  const { notify } = useToast();
  const cosmetics = useResource(signal => api.get<ShopCosmetic[]>('/admin/shop/cosmetics', signal), []);
  const sort = useSort(cosmetics.data ?? [], [
    ['Vật phẩm trang trí', item => item.name],
    ['Loại', item => item.kind === 'board' ? 'Bàn cờ' : 'Bộ quân'],
    ['Giá bán (xu)', item => Number(item.coinPrice)],
    ['Trạng thái', item => item.isEnabled ? 'Đang mở bán' : 'Đã ngừng bán'],
    ['Thao tác']
  ]);
  const [editing, setEditing] = useState<ShopCosmetic | null>(null);
  const [price, setPrice] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!editing || busy || !writable) return;
    if (!validCoin(price)) {
      notify('Giá phải là số nguyên từ 0 đến 9.223.372.036.854.775.807 xu.', 'danger');
      return;
    }
    if (!reason.trim() || reason.trim().length > 500) {
      notify('Nhập lý do thay đổi, tối đa 500 ký tự.', 'danger');
      return;
    }
    setBusy(true);
    try {
      await api.patch(`/admin/${editing.kind === 'board' ? 'board-cosmetics' : 'piece-cosmetics'}/${editing.id}/price`, {
        coinPrice: price,
        reason: reason.trim()
      });
      notify(`Đã cập nhật giá ${editing.name}.`);
      setEditing(null);
      cosmetics.reload();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không cập nhật được giá vật phẩm trang trí.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card
        title="Giá bàn cờ và bộ quân"
        tabs={tabs}
      >
        {cosmetics.error ? <ErrorState error={cosmetics.error} onRetry={cosmetics.reload} />
          : cosmetics.loading ? <TableSkeleton rows={4} columns={5} />
          : !cosmetics.data?.length ? <EmptyState title="Chưa có vật phẩm trang trí" />
          : (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr>{sort.head}</tr></thead>
                <tbody>
                  {sort.sorted.map(item => (
                    <tr key={`${item.kind}-${item.id}`}>
                      <td><p className="font-medium text-ink">{item.name}</p></td>
                      <td>{item.kind === 'board' ? 'Bàn cờ' : 'Bộ quân'}</td>
                      <td className="tabular-nums text-ink">{formatCoin(item.coinPrice)}</td>
                      <td><Badge tone={item.isEnabled ? 'ok' : 'neutral'}>{item.isEnabled ? 'Đang mở bán' : 'Đã ngừng bán'}</Badge></td>
                      <td>
                        {item.code === 'mac-dinh' ? <span className="text-xs text-ink-muted">Mặc định · miễn phí</span>
                          : writable && <Button variant="secondary" className="-ml-2" title="Sửa giá" aria-label={`Sửa giá ${item.name}`} icon={<Tag size={16} />} onClick={() => {
                            setEditing(item);
                            setPrice(item.coinPrice);
                            setReason('');
                          }} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Card>
      <ConfirmDialog
        open={editing !== null}
        dirty={!!editing && (price !== editing.coinPrice || !!reason)}
        title={editing ? `Sửa giá ${editing.kind === 'board' ? 'bàn cờ' : 'bộ quân'} — ${editing.name}` : ''}
        description={editing ? `Giá hiện tại: ${formatCoin(editing.coinPrice)} xu. Trạng thái: ${editing.isEnabled ? 'Đang mở bán' : 'Đã ngừng bán'}. Thay đổi sẽ được ghi vào nhật ký quản trị.` : ''}
        confirmLabel="Lưu giá"
        tone="primary"
        form
        loading={busy}
        onCancel={() => { if (!busy) setEditing(null); }}
        onConfirm={save}
      >
        <div className="space-y-3">
          <div>
            <label className="field-label" htmlFor="cosmetic-price">Giá mới (xu)</label>
            <IntegerInput id="cosmetic-price" aria-required className="input tabular-nums" value={price} disabled={busy} onValueChange={nextValue => setPrice(nextValue)} />
          </div>
          <div>
            <label className="field-label" htmlFor="cosmetic-reason">Lý do <span className="text-danger">*</span></label>
            <textarea id="cosmetic-reason" aria-required className="input min-h-20" value={reason} maxLength={500} disabled={busy} onChange={event => setReason(event.target.value)} placeholder="Ví dụ: điều chỉnh giá bán tháng 12" />
            <p className="mt-1 text-xs text-ink-dim">Bắt buộc, tối đa 500 ký tự.</p>
          </div>
        </div>
      </ConfirmDialog>
    </>
  );
}
