import { useAuth } from '../auth/AuthContext';
import { ArrowRight, Gift, ShoppingBag, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatisticsCard, StatisticsHeading } from '../components/analytics/StatisticsUI';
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
    <div className="space-y-5">
      <StatisticsHeading icon={Store} title="Cửa hàng và mã quà tặng"
        description="Xem năm mục mới nhất trong mỗi danh sách." />
      <div className={canShop && canGift ? 'grid gap-5 lg:grid-cols-2' : 'grid'}>
        {canShop && <StatisticsCard
          title={<span className="flex items-center gap-2"><ShoppingBag size={19} className="text-gold-500" /> Giao dịch gần đây</span>}
          description={purchases.data && `${formatNumber(purchases.data.total)} giao dịch mua tướng`}
          actions={<Link to="/shop?tab=purchases" className="inline-flex items-center gap-2 text-sm font-semibold text-gold-500 hover:underline">Lịch sử mua <ArrowRight size={16} /></Link>}>
            {purchases.error ? <ErrorState error={purchases.error} onRetry={purchases.reload} />
              : purchases.loading ? <Skeleton className="h-20 w-full" />
                : purchases.data?.items.length ? <ul className="divide-y divide-border">
                  {purchases.data.items.map(row => <li key={row.id} className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0 break-words font-semibold">{row.playerDisplayName ?? 'Người chơi'}
                      <p className="mt-1 text-xs font-normal text-ink-muted">{formatDateTime(row.createdAt)}</p>
                    </div>
                    <span className="rounded-lg bg-surface-2 px-2 py-1 font-semibold tabular-nums text-gold-500">{formatCoin(row.amount)} xu</span>
                  </li>)}
                </ul> : <p className="text-sm text-ink-muted">Chưa có giao dịch.</p>}
        </StatisticsCard>}
        {canGift && <StatisticsCard
          title={<span className="flex items-center gap-2"><Gift size={19} className="text-gold-500" /> Mã quà tặng gần đây</span>}
          description={gifts.data && `${formatNumber(gifts.data.total)} mã quà tặng`}
          actions={<Link to="/gift-codes" className="inline-flex items-center gap-2 text-sm font-semibold text-gold-500 hover:underline">Xem tất cả <ArrowRight size={16} /></Link>}>
            {gifts.error ? <ErrorState error={gifts.error} onRetry={gifts.reload} /> : gifts.loading ? <Skeleton className="h-20 w-full" />
              : !gifts.error && (gifts.data?.items.length ? <ul className="divide-y divide-border">
                {gifts.data.items.map(row => <li key={row.id} className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <span className="break-all font-mono">{row.code}</span>
                  <span className="rounded-lg bg-surface-2 px-2 py-1 font-semibold tabular-nums text-gold-500">{formatNumber(row.redemptionCount)} lượt nhận quà</span>
                </li>)}
              </ul> : <p className="text-sm text-ink-muted">Chưa có mã quà tặng.</p>)}
        </StatisticsCard>}
      </div>
    </div>
  );
}
