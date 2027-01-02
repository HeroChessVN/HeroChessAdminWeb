// Vai trò file: Trạng thái lỗi có nút thử lại. Phân biệt lỗi quyền (403) với lỗi hệ thống.

import { AlertTriangle, Lock, RotateCw } from 'lucide-react';
import { ApiError } from '../../lib/api';
import { Button } from './Button';

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}

export function ErrorState({ error, onRetry, title }: ErrorStateProps) {
  const apiError = error instanceof ApiError ? error : null;
  const denied = apiError?.isPermission ?? false;
  const message = error instanceof Error && error.name === 'TimeoutError'
    ? 'Máy chủ chưa phản hồi sau 30 giây. Hãy thử lại hoặc chọn khoảng thời gian ngắn hơn.'
    : apiError ? apiError.explanation : error instanceof Error ? error.message : 'Không rõ nguyên nhân. Hãy thử lại. Nếu lỗi vẫn xảy ra, hãy báo cho người phụ trách hệ thống.';

  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <div className={`rounded-full border p-3 ${denied ? 'border-info/40 bg-info-bg text-info' : 'border-danger/40 bg-danger-bg text-danger'}`}>
        {denied ? <Lock size={20} /> : <AlertTriangle size={20} />}
      </div>
      <div>
        <p className="text-sm font-semibold text-ink">{title ?? (denied ? 'Bạn không có quyền xem phần này' : apiError?.title ?? 'Không tải được dữ liệu')}</p>
        <p className="mx-auto mt-1 max-w-lg text-sm text-ink-muted">{message}</p>
        {apiError?.requestId && <p className="mt-2 break-all text-xs text-ink-muted">Mã tra cứu · <code className="select-all">{apiError.requestId}</code></p>}
        {apiError?.code && <details className="mt-2 text-xs text-ink-dim"><summary className="cursor-pointer">Chi tiết kỹ thuật</summary><code>{apiError.status} · {apiError.code}</code></details>}
      </div>
      {onRetry && !denied && (
        <Button variant="secondary" icon={<RotateCw size={15} />} onClick={onRetry}>
          Thử lại
        </Button>
      )}
    </div>
  );
}
