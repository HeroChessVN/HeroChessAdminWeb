import type { ReactNode, ComponentProps } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { formatNumber } from '../../lib/format';

export function StatisticsHeading({ icon: Icon, title, description, children }: {
  icon: LucideIcon; title: string; description: string; children?: ReactNode;
}) {
  return <header className="flex flex-wrap items-center justify-between gap-4">
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gold-500 text-white">
        <Icon size={23} aria-hidden />
      </span>
      <div>
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="mt-1 text-sm text-ink-muted">{description}</p>
      </div>
    </div>
    {children && <div className="flex min-w-0 flex-wrap items-center gap-2">{children}</div>}
  </header>;
}

export function StatisticsCard({ className = '', ...props }: ComponentProps<typeof Card>) {
  return <Card {...props} className={'min-w-0 rounded-2xl border-[#d1c5b3] p-4 sm:p-5 [&_h2]:text-lg [&_h2]:font-bold ' + className} />;
}

export function Metric({ label, value, hint, icon: Icon }: {
  label: string; value: string; hint?: string; icon?: LucideIcon;
}) {
  return <div className="min-w-0 rounded-2xl border border-[#d1c5b3] bg-panel p-3 sm:p-4">
    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
      {Icon && <span className="rounded-lg bg-surface-2 p-2 text-gold-500"><Icon size={18} aria-hidden /></span>}
      {label}
    </div>
    <p className="mt-3 break-all text-xl font-bold tabular-nums sm:text-2xl">{value}</p>
    {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
  </div>;
}

export function Pager({ page, pages, go }: { page: number; pages: number; go: (p: number) => void }) {
  return pages > 1 ? <nav aria-label="Phân trang" className="flex items-center justify-center gap-3">
    <Button disabled={page <= 1} onClick={() => go(page - 1)}>Trước</Button>
    <span aria-live="polite" className="text-sm tabular-nums">Trang {formatNumber(page)} / {formatNumber(pages)}</span>
    <Button disabled={page >= pages} onClick={() => go(page + 1)}>Sau</Button>
  </nav> : null;
}
