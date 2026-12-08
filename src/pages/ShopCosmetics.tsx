import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../lib/api';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_SHOP } from '../lib/permissions';
import { formatCoin } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';

interface ShopCosmetic {
  id: string;
  kind: 'board' | 'piece';
  code: string;
  name: string;
  coinPrice: string;
  isEnabled: boolean;
}

export function ShopCosmetics() {
  const { permissions } = useAuth();
  const writable = canWrite(permissions, PERMISSION_SHOP);
  const { notify } = useToast();
  const cosmetics = useResource(signal => api.get<ShopCosmetic[]>('/admin/shop/cosmetics', signal), []);
  const [editing, setEditing] = useState<ShopCosmetic | null>(null);
  const [price, setPrice] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!editing || busy || !writable) return;
    if (!/^\d+$/.test(price) || BigInt(price) > 9223372036854775807n) {
      notify('Giá phải là số nguyên từ 0 đến 9223372036854775807.', 'danger');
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
      notify(cause instanceof Error ? cause.message : 'Không cập nhật được giá cosmetic.', 'danger');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card
        title="Cosmetic — Bàn cờ và bộ quân"
        description="Giá mới áp dụng cho các lượt mua tiếp theo. Bàn cờ và bộ quân mặc định luôn miễn phí."
        actions={<Button variant="secondary" icon={<RefreshCw size={15} />} onClick={cosmetics.reload}>Làm mới</Button>}
      >
        {cosmetics.error ? <ErrorState error={cosmetics.error} onRetry={cosmetics.reload} />
          : cosmetics.loading ? <TableSkeleton rows={4} columns={5} />
          : !cosmetics.data?.length ? <EmptyState title="Chưa có cosmetic" />
          : (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Cosmetic</th><th>Loại</th><th className="text-right">Giá coin</th><th>Trạng thái</th><th className="text-right">Thao tác</th></tr></thead>
                <tbody>
                  {cosmetics.data.map(item => (
                    <tr key={`${item.kind}-${item.id}`}>
                      <td><p className="font-medium text-ink">{item.name}</p><p className="font-mono text-xs text-ink-dim">{item.code}</p></td>
                      <td>{item.kind === 'board' ? 'Bàn cờ' : 'Bộ quân'}</td>
                      <td className="text-right tabular-nums text-ink">{formatCoin(item.coinPrice)}</td>
                      <td><Badge tone={item.isEnabled ? 'ok' : 'neutral'}>{item.isEnabled ? 'Đang mở bán' : 'Đã ngừng bán'}</Badge></td>
                      <td className="text-right">
                        {item.code === 'mac-dinh' ? <span className="text-xs text-ink-muted">Mặc định · miễn phí</span>
                          : writable && <Button variant="secondary" aria-label={`Sửa giá ${item.name}`} onClick={() => {
                            setEditing(item);
                            setPrice(item.coinPrice);
                            setReason('');
                          }}>Sửa giá</Button>}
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
        title={editing ? `Sửa giá ${editing.kind === 'board' ? 'bàn cờ' : 'bộ quân'} — ${editing.name}` : ''}
        description={editing ? `Giá hiện tại: ${formatCoin(editing.coinPrice)} Coin. Trạng thái: ${editing.isEnabled ? 'Đang mở bán' : 'Đã ngừng bán'}. Thay đổi sẽ được ghi vào nhật ký quản trị.` : ''}
        confirmLabel="Lưu giá"
        tone="primary"
        loading={busy}
        onCancel={() => { if (!busy) setEditing(null); }}
        onConfirm={save}
      >
        <div className="space-y-3">
          <div>
            <label className="field-label" htmlFor="cosmetic-price">Giá coin mới</label>
            <input id="cosmetic-price" className="input tabular-nums" inputMode="numeric" value={price} disabled={busy} onChange={event => setPrice(event.target.value)} />
          </div>
          <div>
            <label className="field-label" htmlFor="cosmetic-reason">Lý do <span className="text-danger">*</span></label>
            <textarea id="cosmetic-reason" className="input min-h-20" value={reason} maxLength={500} disabled={busy} onChange={event => setReason(event.target.value)} placeholder="Ví dụ: điều chỉnh giá bán tháng 12" />
            <p className="mt-1 text-xs text-ink-dim">Bắt buộc, tối đa 500 ký tự.</p>
          </div>
        </div>
      </ConfirmDialog>
    </>
  );
}
