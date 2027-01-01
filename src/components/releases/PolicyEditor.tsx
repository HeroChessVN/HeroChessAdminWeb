import { useUnsaved } from '../../lib/useUnsaved';
import { useState } from 'react';
import { api, ApiError } from '../../lib/api';
import { gameReleaseIssues, ruleLabels as labels, validateConfiguration } from '../../lib/gameReleases';
import type { Metadata, PolicyVersion, Policy, Release } from '../../lib/releaseEditor';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { useToast } from '../ui/Toast';
export function PolicyEditor({
  initial,
  limits,
  rows,
  currentId,
  disabled,
  onBusy,
  reload,
  onSaved
}: {
  initial: PolicyVersion;
  limits: Metadata;
  rows: Release[];
  currentId?: string;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  reload: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(initial.policy);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const { notify } = useToast();
  const changed = Object.keys(draft).filter((key) => {
    const before = initial.policy[key]!,
      after = draft[key]!;
    return before.minimum !== after.minimum || before.maximum !== after.maximum || before.step !== after.step;
  });
  const [conflict, setConflict] = useState('');
  const requestDiscard = useUnsaved(changed.length > 0 || !!reason);
  const describe = (p: Policy) =>
    [p.minimum, p.maximum, p.step].every(Number.isInteger)
      ? p.minimum + '–' + p.maximum + ' (bước ' + p.step + ')'
      : 'Chưa nhập đủ';
  const affected = rows
    .filter((r) => r.status === 'draft' || r.release.id === currentId)
    .flatMap((r) => {
      const fields = Object.keys(validateConfiguration(r.release.configuration, draft, limits));
      return fields.length
        ? [
            r.release.version +
              ' · ' +
              (r.status === 'draft' ? 'Nháp' : 'Đang chạy') +
              ' — ' +
              fields.map((key) => labels[key] ?? key).join(', ')
          ]
        : [];
    });
  async function save() {
    onBusy(true);
    setErrors([]);
    try {
      await api.put('/admin/game-releases/parameter-policy', {
        policy: draft,
        expectedRevision: initial.revision,
        reason: reason.trim()
      });
      notify('Đã lưu giới hạn. Luật đang chạy vẫn giữ nguyên.');
      onSaved();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setConflict(error.message);
        return;
      }
      const issues = error instanceof ApiError ? gameReleaseIssues(error.details, labels) : [];
      setErrors([error instanceof Error ? error.message : 'Không lưu được giới hạn. Hãy thử lại.', ...issues]);
    } finally {
      onBusy(false);
    }
  }

  return (
    <Card title="Giới hạn thông số · Super Admin">
      <p className="mb-4 text-sm text-ink-muted">
        Giới hạn chung cho mọi bản nháp. Thay đổi có hiệu lực khi lưu giới hạn. Các trận và phiên bản đã phát hành
        giữ nguyên.
      </p>
      {conflict && <div role="alert" className="mb-3 text-danger">
        <p>{conflict} Bản đang nhập vẫn được giữ. Ghi lại các thay đổi trước khi tải bản mới.</p>
        <Button disabled={disabled} onClick={() => requestDiscard(reload)}>Bỏ chỉnh sửa và tải bản mới</Button>
      </div>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled && !conflict && changed.length && reason.trim()) void save();
        }}
      >
        <fieldset disabled={disabled} className="min-w-0 space-y-4">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Thông số</th>
                  <th>Giới hạn hệ thống</th>
                  <th>Tối thiểu</th>
                  <th>Tối đa</th>
                  <th>Bước tăng</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(limits.technicalLimits).map(([key, limit]) => (
                  <tr key={key}>
                    <th scope="row">{labels[key] ?? key}</th>
                    <td>
                      {limit.minimum} – {limit.maximum}
                    </td>
                    {(['minimum', 'maximum', 'step'] as const).map((field) => (
                      <td key={field}>
                        <input
                          className="input w-24"
                          type="number"
                          step={1}
                          required
                          aria-label={
                            (labels[key] ?? key) +
                            ' — ' +
                            { minimum: 'Tối thiểu', maximum: 'Tối đa', step: 'Bước tăng' }[field]
                          }
                          min={field === 'step' ? 1 : limit.minimum}
                          max={field === 'step' ? 2147483647 : limit.maximum}
                          value={Number.isFinite(draft[key]?.[field]) ? draft[key]![field] : ''}
                          onChange={(e) => {
                            const value = e.target.valueAsNumber;
                            setErrors([]);
                            setDraft((prev) => ({ ...prev, [key]: { ...prev[key]!, [field]: value } }));
                          }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {changed.length > 0 && (
            <div className="rounded border p-4 text-sm" aria-live="polite">
              <strong>Thay đổi dự kiến</strong>
              {changed.map((key) => (
                <p key={key}>
                  {labels[key]} · {describe(initial.policy[key]!)} → {describe(draft[key]!)}
                </p>
              ))}
              {affected.length > 0 && (
                <div className="mt-3 text-danger">
                  <strong>Ngoài phạm vi mới</strong>
                  {affected.map((item) => (
                    <p key={item}>{item}</p>
                  ))}
                  <p>Cần sửa các bản nháp ngoài phạm vi trước khi phát hành.</p>
                </div>
              )}
            </div>
          )}
          <label className="field-label block">
            Lý do thay đổi
            <input
              required
              maxLength={500}
              className="input mt-1 w-full"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          {errors.map((item) => (
            <p role="alert" className="text-danger" key={item}>
              {item}
            </p>
          ))}
          <Button type="submit" variant="primary" className="mt-2" disabled={!!conflict || !changed.length || !reason.trim()}>
            Lưu giới hạn
          </Button>
        </fieldset>
      </form>
    </Card>
  );
}
