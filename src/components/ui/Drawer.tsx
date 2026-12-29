// Vai trò file: Drawer trượt bên phải dùng cho chi tiết Hero và các hồ sơ chi tiết.

import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { closeMotion } from '../../lib/motion';
import { useDialog } from '../../lib/useDialog';
import { ConfirmDialog } from './ConfirmDialog';

interface DrawerProps {
  open: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
  // guard: Khung chứa form — hỏi lại trước khi đóng nếu người dùng đã nhập gì đó.
  guard?: boolean;
  // busy: Đang lưu — chưa cho đóng khung.
  busy?: boolean;
}

export function Drawer({ open, title, subtitle, onClose, children, footer, width = 'max-w-2xl', guard = false, busy = false }: DrawerProps) {
  const panel = useRef<HTMLElement>(null);
  const titleId = useId();
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  const requestClose = () => { if (!busy) guard && dirty ? setAsking(true) : onClose(); };
  useDialog(panel, open, requestClose, guard ? '[data-body] :is(input, select, textarea)' : '[data-none]');

  useEffect(() => {
    if (!open) return;
    // Khoá cuộn nền khi drawer mở để tránh cuộn trang phía sau.
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div ref={closeMotion} className="motion-overlay fixed inset-0 z-40 flex justify-end overflow-x-clip bg-black/45" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <button type="button" tabIndex={-1} className="flex-1 cursor-default" aria-label="Đóng" onClick={requestClose} />
      <aside ref={panel} tabIndex={-1} className={`motion-drawer flex outline-none h-full w-full ${width} flex-col border-l border-border bg-panel shadow-sm`}>
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="truncate text-base font-semibold text-ink">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
          </div>
          <button type="button" onClick={requestClose} className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-panel-2 hover:text-ink" aria-label="Đóng">
            <X size={18} />
          </button>
        </header>
        <div data-body onChange={() => setDirty(true)} className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="border-t border-border px-5 py-3">{footer}</footer>}
      </aside>
      <ConfirmDialog open={asking} title="Bỏ nội dung đang nhập?" description="Nội dung bạn vừa nhập chưa được lưu và sẽ mất."
        confirmLabel="Bỏ nội dung" cancelLabel="Tiếp tục nhập" onCancel={() => setAsking(false)}
        onConfirm={() => { setAsking(false); setDirty(false); onClose(); }} />
    </div>
  );
}
