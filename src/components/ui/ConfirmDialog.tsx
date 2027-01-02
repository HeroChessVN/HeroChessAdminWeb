import { useUnsaved } from '../../lib/useUnsaved';
// Vai trò file: Hộp thoại xác nhận cho thao tác nhạy cảm. Bắt buộc theo ADMIN_API_GUIDE: ban tài khoản,
// điều chỉnh coin, thu hero, tắt gift code, đổi giá hàng loạt, cấp/thu quyền admin.

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from './Button';
import { closeMotion } from '../../lib/motion';
import { missingFields, missingMessage } from '../../lib/missingFields';
import { useDialog } from '../../lib/useDialog';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  // Popup nhập liệu: bỏ biểu tượng cảnh báo, nội dung dài thì cuộn bên trong.
  form?: boolean;
  // Tóm tắt thay đổi, nằm cạnh nút nên luôn thấy khi nội dung cuộn.
  note?: ReactNode;
  confirmDisabled?: boolean;
  dirty?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  tone = 'danger',
  loading = false,
  form = false,
  note,
  confirmDisabled = false,
  dirty,
  onConfirm,
  onCancel,
  children
}: ConfirmDialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [missing, setMissing] = useState(false);
  // Đang lưu thì không cho đóng: yêu cầu đã gửi đi, đóng popup không hủy được.
  const [touched, setTouched] = useState(false);
  useEffect(() => { if (!open) { setTouched(false); setMissing(false); } }, [open]);
  const requestClose = useUnsaved(open && (dirty ?? touched), open && loading);
  const cancel = () => requestClose(() => { setMissing(false); onCancel(); });
  const confirm = () => {
    const blank = missingFields(panel.current);
    setMissing(blank);
    if (!blank) onConfirm();
  };
  // Có ô nhập thì vào ô đầu tiên. Không có thì chọn sẵn "Hủy" nếu là thao tác nguy hiểm, để lỡ nhấn Enter không thực hiện luôn.
  useDialog(panel, open, cancel, `[data-body] :is(input, select, textarea), [data-focus]`);

  if (!open) return null;

  return (
    <div ref={closeMotion} className="motion-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div ref={panel} tabIndex={-1} className={`motion-dialog card flex outline-none w-full flex-col p-6 shadow-sm max-w-lg ${form ? 'max-h-[calc(100dvh-2rem)]' : ''}`}>
        <div className="flex items-start gap-3">
          {!form && <div className={`rounded-full border p-2 ${tone === 'danger' ? 'border-danger/40 bg-danger-bg text-danger' : 'border-gold-600/40 bg-warn-bg text-gold-400'}`}>
            <AlertTriangle size={18} />
          </div>}
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-ink">{title}</h2>
            {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
          </div>
        </div>
        {children && <div data-body onChange={() => { setMissing(false); setTouched(true); }} className={form ? '-mx-1 mt-4 min-h-0 overflow-y-auto px-1 py-0.5' : 'mt-4'}>{children}</div>}
        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          {missing && <p role="alert" className="grow basis-full text-sm text-danger sm:basis-0">{missingMessage}</p>}
          {note && !missing && <div role="status" className="min-w-0 grow basis-full text-xs sm:basis-0 text-ink-muted">{note}</div>}
          <Button data-focus={tone === 'danger' || undefined} variant="ghost" onClick={cancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button data-focus={tone !== 'danger' || undefined} variant={tone === 'danger' ? 'danger' : 'primary'} onClick={confirm} loading={loading} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
