// Vai trò file: Trang 403 — tài khoản đã đăng nhập nhưng thiếu quyền miền.

import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';

export function ForbiddenPage() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="max-w-md text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-full border border-info/40 bg-info-bg text-info">
          <Lock size={24} />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">Không đủ quyền</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Bạn chưa có quyền xem trang này. Hãy liên hệ người quản lý tài khoản quản trị để được cấp quyền.
        </p>
        <Link to="/" className="mt-5 inline-block rounded-lg border border-border bg-panel-2 px-4 py-2 text-sm text-ink transition-colors hover:border-border-strong hover:bg-surface-2">
          Về trang tổng quan
        </Link>
      </div>
    </div>
  );
}
