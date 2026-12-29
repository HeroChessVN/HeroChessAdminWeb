import type { ReactNode, ComponentProps } from 'react';
import type { LucideIcon } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Segmented } from '../ui/Segmented';
import { formatNumber } from '../../lib/format';

export function StatisticsHeading({ title, description, children }: {
  icon?: LucideIcon; title: string; description: string; children?: ReactNode;
}) {
  return <header className="flex flex-wrap items-center justify-between gap-4">
    <div className="min-w-0">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-0.5 text-sm text-ink-muted">{description}</p>
    </div>
    {children && <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>}
  </header>;
}

export function StatisticsCard({ className = '', ...props }: ComponentProps<typeof Card>) {
  return <Card {...props} className={'min-w-0 ' + className} />;
}

// Bố cục theo Stat Cards của BoardUI: icon, nhãn, số lớn, ghi chú.
export function Metric({ label, value, hint, icon: Icon }: {
  label: string; value: string; hint?: string; icon?: LucideIcon;
}) {
  return <div className="card flex h-full min-w-0 flex-col gap-3 p-4">
    {Icon && <span className="w-fit rounded-md bg-background-secondary-default p-1.5 text-gold-500"><Icon size={18} aria-hidden /></span>}
    <div className="min-w-0">
      <p className="text-body-medium text-text-secondary">{label}</p>
      <p className="break-words text-title-1-medium tabular-nums text-text-primary">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  </div>;
}

// Chuyển giữa bảng và biểu đồ; lưu trên URL để nút quay lại giữ đúng kiểu đang xem.
export function useChartView() {
  const [params, setParams] = useSearchParams();
  const chart = params.get('view') === 'chart';
  const control = <Segmented label="Kiểu hiển thị" value={chart ? 'chart' : 'table'}
    options={[['table', 'Bảng'], ['chart', 'Biểu đồ']]}
    onChange={value => {
      const next = new URLSearchParams(params);
      if (value === 'chart') next.set('view', 'chart');
      else next.delete('view');
      setParams(next);
    }} />;
  return { chart, control };
}

export function Pager({ page, pages, go }: { page: number; pages: number; go: (p: number) => void }) {
  return pages > 1 ? <nav aria-label="Phân trang" className="flex items-center justify-center gap-3">
    <Button disabled={page <= 1} onClick={() => go(page - 1)}>Trước</Button>
    <span aria-live="polite" className="text-sm tabular-nums">Trang {formatNumber(page)} / {formatNumber(pages)}</span>
    <Button disabled={page >= pages} onClick={() => go(page + 1)}>Sau</Button>
  </nav> : null;
}
