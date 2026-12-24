// Vai trò file: Thẻ nội dung chuẩn: tiêu đề, mô tả và vùng thân.

import type { ReactNode } from 'react';

interface CardProps {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  // filters, tabs: bật bố cục trang danh sách — tiêu đề, bộ lọc và nút cùng một hàng, tab gạch chân bên dưới.
  filters?: ReactNode;
  tabs?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({ title, description, actions, filters, tabs, children, className = '' }: CardProps) {
  const heading = title && <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2>;
  if (filters || tabs) {
    return (
      <section className={`card p-5 ${className}`}>
        <div className="list-head">
          <header>
            {heading}
            {filters && <div role="search" className="list-filters">{filters}</div>}
            {actions && <div className="list-actions">{actions}</div>}
          </header>
          {description && <p className="mt-2 text-sm text-ink-muted">{description}</p>}
        </div>
        {tabs}
        {children}
      </section>
    );
  }

  return (
    <section className={`card p-5 ${className}`}>
      {(title || actions) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {heading}
            {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
