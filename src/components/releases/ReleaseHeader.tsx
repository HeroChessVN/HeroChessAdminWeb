import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { formatDateTime } from '../../lib/format';
import type { Release } from '../../lib/releaseEditor';

export function ReleaseHeader({
  createOnOpen,
  clearCreate,
  rows,
  current,
  selected,
  disabled,
  writable,
  onSelect,
  onCreate,
  busy
}: {
  createOnOpen: boolean;
  clearCreate: () => void;
  rows: Release[];
  current?: Release['release'];
  selected?: Release;
  disabled: boolean;
  writable: boolean;
  onSelect: (r: Release) => void;
  onCreate: (name: string) => Promise<boolean>;
  busy: boolean;
}) {
  const [creating, setCreating] = useState(false),
    [version, setVersion] = useState('');
  const valid = /^[a-zA-Z0-9._-]{1,52}$/.test(version);
  const duplicate = rows.some((r) => r.release.version === version);
  const active = current;
  const status = (r: Release) =>
    r.release.id === active?.id ? 'Đang áp dụng' : r.status === 'draft' ? 'Nháp' : 'Đã phát hành';
  function close() {
    if (createOnOpen) clearCreate();
    setCreating(false);
    setVersion('');
  }
  return (
    <>
      <section className="card grid gap-5 p-5 md:grid-cols-2">
        <div className="min-w-0">
          <span className="flex items-center gap-2 text-sm font-semibold text-ok">
            <span className="size-2 rounded-full bg-ok" />
            Đang áp dụng
          </span>
          <h2 className="my-1 break-all text-xl font-bold text-ink">{active?.version ?? 'Luật cũ'}</h2>
          <p className="text-sm text-ink-muted">
            {active
              ? 'Phát hành ' +
                formatDateTime(active.publishedAt) +
                ' · Client tối thiểu ' +
                active.minClientVersion
              : 'Chưa có bản phát hành.'}
          </p>
        </div>
        <div className="min-w-0 self-center">
          <label htmlFor="release-selector" className="field-label">
            Phiên bản đang xem
          </label>
          <div className="mt-1 flex flex-wrap gap-2">
            <select
              id="release-selector"
              className="input min-w-0 flex-1 basis-44"
              disabled={disabled || !rows.length}
              value={selected?.release.id ?? ''}
              onChange={(e) => {
                const row = rows.find((r) => r.release.id === e.target.value);
                if (row) onSelect(row);
              }}
            >
              {!selected && <option value="">Chọn phiên bản</option>}
              {rows.map((r) => (
                <option key={r.release.id} value={r.release.id}>
                  {status(r)} · {r.release.version}
                </option>
              ))}
            </select>
            {writable && (
              <Button
                variant={selected?.status === 'draft' ? 'secondary' : 'primary'}
                disabled={disabled}
                icon={<Plus size={16} />}
                onClick={() => setCreating(true)}
              >
                Tạo phiên bản
              </Button>
            )}
          </div>
        </div>
      </section>
      <ConfirmDialog
        open={creating || (createOnOpen && writable)}
        form
        dirty={!!version}
        title="Tạo phiên bản luật"
        description={
          active
            ? 'Sao chép luật và dữ liệu cân bằng từ ' +
              active.version +
              '. Thay đổi mới trong danh mục cần được nhập riêng.'
            : 'Bắt đầu với luật mặc định và danh mục hiện tại.'
        }
        tone="primary"
        confirmLabel="Tạo bản nháp"
        loading={busy}
        confirmDisabled={disabled || !valid || duplicate}
        onCancel={close}
        onConfirm={async () => {
          if (await onCreate(version)) close();
        }}
      >
        <label className="field-label">
          Tên phiên bản
          <input
            className="input mt-2 w-full"
            required
            disabled={busy}
            maxLength={52}
            value={version}
            placeholder="balance-2.1.0"
            onChange={(e) => setVersion(e.target.value)}
          />
        </label>
        <p className="mt-2 text-sm text-ink-muted">
          Tối đa 52 ký tự gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.
        </p>
        {(duplicate || (version && !valid)) && (
          <p role="alert" className="text-sm text-danger">
            {duplicate ? 'Tên phiên bản đã tồn tại.' : 'Tên phiên bản chưa hợp lệ.'}
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}
