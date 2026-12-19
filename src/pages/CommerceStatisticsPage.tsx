import { useAuth } from '../auth/AuthContext';
import { Card } from '../components/ui/Card';
import { ErrorState } from '../components/ui/ErrorState';
import { Skeleton } from '../components/ui/Skeleton';
import { api } from '../lib/api';
import { formatCoin, formatDateTime, formatNumber } from '../lib/format';
import { hasPermission, PERMISSION_GIFTCODE, PERMISSION_SHOP } from '../lib/permissions';
import type { AdminGiftCodePageDto, AdminPurchasePageDto } from '../lib/types';
import { useResource } from '../lib/useResource';

export function CommerceStatisticsPage() {
  const { permissions } = useAuth();
  const canGift = hasPermission(permissions, PERMISSION_GIFTCODE);
  const canShop = hasPermission(permissions, PERMISSION_SHOP);
  const gifts = useResource<AdminGiftCodePageDto | null>(signal =>
    canGift ? api.get('/admin/gift-codes?limit=5', signal) : Promise.resolve(null), [canGift]);
  const purchases = useResource<AdminPurchasePageDto | null>(signal =>
    canShop ? api.get('/admin/shop/purchases?limit=5', signal) : Promise.resolve(null), [canShop]);

  return (
    <Card title="Cửa hàng và mã quà tặng">
        <div className="grid gap-5 lg:grid-cols-2">
          {canShop && <div>
            <h3 className="mb-2 font-semibold">Giao dịch gần đây</h3>
            {purchases.error ? <ErrorState error={purchases.error} onRetry={purchases.reload} />
              : purchases.loading ? <Skeleton className="h-20 w-full" />
                : purchases.data?.items.length ? <ul className="divide-y divide-border">
                  {purchases.data.items.map(row => <li key={row.id} className="flex justify-between gap-3 py-2 text-sm">
                    <span>{row.playerDisplayName ?? 'Người chơi'} · {formatDateTime(row.createdAt)}</span>
                    <span className="shrink-0 tabular-nums">{formatCoin(row.amount)} xu</span>
                  </li>)}
                </ul> : <p className="text-sm text-ink-muted">Chưa có giao dịch.</p>}
          </div>}
          {canGift && <div>
            <h3 className="mb-2 font-semibold">Mã quà tặng gần đây</h3>
            {gifts.error ? <ErrorState error={gifts.error} onRetry={gifts.reload} /> : gifts.loading ? <Skeleton className="h-20 w-full" />
              : !gifts.error && (gifts.data?.items.length ? <ul className="divide-y divide-border">
                {gifts.data.items.map(row => <li key={row.id} className="flex justify-between gap-3 py-2 text-sm">
                  <span className="break-all font-mono">{row.code}</span>
                  <span className="shrink-0 tabular-nums">{formatNumber(row.redemptionCount)} lượt quy đổi</span>
                </li>)}
              </ul> : <p className="text-sm text-ink-muted">Chưa có mã quà tặng.</p>)}
          </div>}
        </div>
      </Card>
  );
}
