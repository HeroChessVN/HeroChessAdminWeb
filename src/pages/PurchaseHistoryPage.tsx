import { useCallback } from 'react';
import { Receipt } from 'lucide-react';
import { api, buildQuery } from '../lib/api';
import { usePagedResource } from '../lib/useResource';
import type { AdminPurchasePageDto } from '../lib/types';
import { formatCoin, formatDateTime, formatNumber } from '../lib/format';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

export function PurchaseHistoryPage() {
  const purchases = usePagedResource(
    useCallback(
      (cursor: string | null, signal: AbortSignal) =>
        api.get<AdminPurchasePageDto>(`/admin/shop/purchases${buildQuery({ cursor: cursor ?? undefined, limit: 25 })}`, signal),
      []
    ),
    []
  );

  return (
      <Card
        title={
          <span className="flex items-center gap-2">
            <Receipt size={18} className="text-gold-500" />
            Lịch sử mua
          </span>
        }
        description={`${formatNumber(purchases.total)} giao dịch mua hero · nguồn từ ledger coin, không phải bảng đếm phụ.`}
      >
        {purchases.error ? (
          <ErrorState error={purchases.error} onRetry={purchases.reload} />
        ) : purchases.loading ? (
          <TableSkeleton rows={4} columns={4} />
        ) : purchases.items.length === 0 ? (
          <EmptyState title="Chưa có giao dịch mua nào" />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Thời điểm</th>
                    <th>Người chơi</th>
                    <th>Hero</th>
                    <th className="text-right">Số tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.items.map(row => (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap text-ink-muted">{formatDateTime(row.createdAt)}</td>
                      <td className="text-ink">{row.playerDisplayName ?? '—'}</td>
                      <td className="font-mono text-xs text-ink-muted">{row.heroCode ?? '—'}</td>
                      <td className="text-right tabular-nums text-ink">{formatCoin(row.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {purchases.nextCursor && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" onClick={purchases.loadMore} loading={purchases.loadingMore}>
                  Tải thêm
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

  );
}
