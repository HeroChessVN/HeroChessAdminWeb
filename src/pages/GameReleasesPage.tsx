import { useUnsaved, useLeaveGuard } from '../lib/useUnsaved';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import { ruleLabels as labels, gameReleaseIssues, validateConfiguration } from '../lib/gameReleases';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_RULESET } from '../lib/permissions';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';
import { useSearchParams } from 'react-router-dom';
import { hasPermission, PERMISSION_HERO } from '../lib/permissions';
import { useReleaseBalance } from '../lib/useReleaseBalance';
import { ReleaseCatalog, PreviewBalance } from '../components/releases/ReleaseCatalog';
import { formatDateTime } from '../lib/format';
import {
  editCount,
  ruleGroups,
  pendingPoints,
  missingOverview,
  type Release,
  type PolicyVersion,
  type Metadata
} from '../lib/releaseEditor';
import { ReleaseHeader } from '../components/releases/ReleaseHeader';
import { Overview, RuleFields } from '../components/releases/RuleFields';
import { ReleaseComparison } from '../components/releases/ReleaseComparison';
import { HeroPoints } from '../components/releases/HeroPoints';
import { PolicyEditor } from '../components/releases/PolicyEditor';
export function GameReleasesPage() {
  const list = useResource((signal) => api.get<Release[]>('/admin/game-releases', signal), []);
  const metadata = useResource((signal) => api.get<Metadata>('/admin/game-releases/parameter-limits', signal), []);
  const current = useResource((signal) => api.get<Release['release'] | null>('/game-release', signal), []);
  const policy = useResource(
    (signal) => api.get<PolicyVersion>('/admin/game-releases/parameter-policy', signal),
    []
  );
  const [limitsOpen, setLimitsOpen] = useState(false);
  const { permissions, isSuperAdmin } = useAuth();
  const { notify } = useToast();
  const writable = canWrite(permissions, PERMISSION_RULESET);
  const [params, setParams] = useSearchParams();
  const inspect = params.get('version');
  const target = inspect ?? params.get('catalog');
  const canReadCatalog = hasPermission(permissions, PERMISSION_HERO);
  const published = list.data?.find((row) => row.release.id === current.data?.id);
  const [selected, setSelected] = useState<Release | null>(null);
  const [draft, setDraft] = useState<Release | null>(null);
  const [tab, setTab] = useState('Tổng quan');
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [heroSp, setHeroSp] = useState<Record<string, string>>({});
  const [spReasons, setSpReasons] = useState<Record<string, string>>({});
  const saved = selected ?? published;
  const editing = draft ?? saved;
  const isDraft = editing?.status === 'draft';
  const comparison = useReleaseBalance(
    current.data?.id,
    editing?.release.id,
    editing?.revision,
    canReadCatalog && !preview,
    !!editing && (preview || tab === 'Kỹ năng') && !current.loading
  );
  const previewReady = !!comparison.data?.selected && preview;
  useEffect(() => {
    if (!target || target === 'new' || !list.data || list.loading || list.error) return;
    const row = list.data.find((r) => r.release.id === target && (inspect || r.status === 'draft'));
    if (row && !unsaved && !busy) {
      select(row);
      setTab(inspect ? 'Tổng quan' : 'Kỹ năng');
    } else notify('Không thể mở phiên bản. Kiểm tra phiên bản đã chọn hoặc lưu thay đổi trước.', 'danger');
    setParams({}, { replace: true });
  }, [target, inspect, list.data, list.loading, list.error]);

  const changes = editing && saved ? editCount(editing, saved) : 0;
  const dirty = changes > 0;
  const pending = pendingPoints(editing?.heroes ?? [], heroSp);
  const pendingHeroSp = pending.length > 0;
  const unsaved = changes + pending.length;
  const latest = list.data?.find((r) => r.release.id === saved?.release.id);
  const stale = !list.loading && !!(latest && saved && latest.revision !== saved.revision);
  const unavailable = list.loading || current.loading || !!list.error || !!current.error;
  const ranges = editing?.status === 'draft' ? policy.data?.policy : editing?.parameterPolicy;
  const locked =
    stale ||
    unavailable ||
    !policy.data ||
    policy.error != null ||
    policy.loading ||
    !writable ||
    busy ||
    editing?.status !== 'draft';
  const groups = ruleGroups(editing?.release.configuration ?? {});
  const tabs = ['Tổng quan', ...Object.keys(groups), 'Tướng & SP', 'Kỹ năng', 'Lịch sử'];
  const fieldErrors =
    editing && ranges && metadata.data
      ? validateConfiguration(editing.release.configuration, ranges, metadata.data)
      : {};
  const issues = gameReleaseIssues(fieldErrors, labels);
  const overviewErrors = editing ? missingOverview(editing.release) : [];
  const invalid =
    !metadata.data || metadata.loading || !!metadata.error || issues.length > 0 || overviewErrors.length > 0;
  const lamError = editing?.lamSon?.enabled && editing.lamSon.error;
  const canPreview = !locked && !invalid && !unsaved && !lamError;

  const requestDiscard = useUnsaved(!!unsaved, busy);
  const { leave } = useLeaveGuard();
  function select(row: Release) {
    setSelected(row);
    setDraft(null);
    setHeroSp({});
    setSpReasons({});

    setFailure(null);
    setTab('Tổng quan');
    setPreview(false);
  }
  function change(update: (value: Release) => Release) {
    if (editing && !locked && !pendingHeroSp) {
      setDraft(update(editing));
      setFailure(null);
    }
  }
  async function mutate(action: () => Promise<Release>, savedHero?: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setFailure(null);
    try {
      const row = await action();
      if (row.status === 'published') window.dispatchEvent(new Event('admin:release-published'));
      setSelected(row);
      setDraft(null);

      setPreview(false);
      setSpReasons((values) => {
        if (!savedHero) return {};
        const next = { ...values };
        delete next[savedHero];
        return next;
      });
      setHeroSp((values) => {
        if (!savedHero) return {};
        const next = { ...values };
        delete next[savedHero];
        return next;
      });
      list.reload();
      current.reload();
      notify(
        row.status === 'draft'
          ? 'Đã lưu vào bản nháp. Luật đang áp dụng chưa thay đổi.'
          : 'Đã phát hành ' + row.release.version + '.'
      );
      return true;
    } catch (error) {
      setFailure(error instanceof ApiError ? error : null);
      if (error instanceof ApiError && error.status === 409) {
        list.reload();
        current.reload();
        policy.reload();
      }
      notify(
        error instanceof ApiError && gameReleaseIssues(error.details, labels, editing?.heroes).length > 0
          ? 'Thông số chưa hợp lệ. Xem lỗi chi tiết ở đầu trang.'
          : error instanceof Error
            ? error.message
            : 'Không lưu được. Hãy tải lại và thử lại.',
        'danger'
      );
      setPreview(false);
      window.scrollTo(0, 0);
      return false;
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  function save() {
    if (!editing || invalid || locked || pendingHeroSp || !dirty) return;
    void mutate(() =>
      api.put(`/admin/game-releases/${editing.release.id}`, {
        upgradeLamSon: editing.upgradeLamSon,
        expectedRevision: editing.revision,
        configuration: editing.release.configuration,
        expectedPolicyRevision: policy.data?.revision,
        changelogTitle: editing.release.changelogTitle,
        changelogBody: editing.release.changelogBody,
        minClientVersion: editing.release.minClientVersion
      })
    );
  }
  return (
    <div className="space-y-6">
      {isSuperAdmin && (
        <div className="page-tabs" role="tablist" aria-label="Nội dung phiên bản luật">
          <button
            type="button"
            role="tab"
            className="page-tab"
            aria-selected={!limitsOpen}
            disabled={busy}
            onClick={() => { if (limitsOpen) leave(() => setLimitsOpen(false)); }}
          >
            Phiên bản
          </button>
          <button
            type="button"
            role="tab"
            className="page-tab"
            aria-selected={limitsOpen}
            disabled={busy || !!unsaved || preview}
            onClick={() => setLimitsOpen(true)}
          >
            Giới hạn thông số
          </button>
        </div>
      )}
      {policy.error != null && <ErrorState error={policy.error} onRetry={policy.reload} />}
      {limitsOpen && isSuperAdmin ? (
        <>
          {metadata.error != null && <ErrorState error={metadata.error} onRetry={metadata.reload} />}
          {policy.data && metadata.data && (
            <PolicyEditor
              key={policy.data.revision}
              initial={policy.data}
              limits={metadata.data}
              rows={list.data ?? []}
              currentId={current.data?.id}
              disabled={
                busy ||
                policy.loading ||
                policy.error != null ||
                list.loading ||
                list.error != null ||
                current.loading ||
                current.error != null
              }
              onBusy={setBusy}
              reload={policy.reload}
              onSaved={() => {
                policy.reload();
                list.reload();
                setLimitsOpen(false);
              }}
            />
          )}
          {list.error != null && <ErrorState error={list.error} onRetry={list.reload} />}
          {current.error != null && <ErrorState error={current.error} onRetry={current.reload} />}
        </>
      ) : (
        <>
          {failure != null && (
            <div role="alert" className="rounded border border-danger/40 bg-danger-bg p-4 text-sm text-ink">
              <p className="font-semibold">{gameReleaseIssues(failure.details, labels, editing?.heroes).length ? 'Kiểm tra các mục sau rồi lưu lại' : 'Không lưu được thay đổi'}</p>
              <p>{failure.message}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {gameReleaseIssues(failure.details, labels, editing?.heroes).map((issue, i) => (
                  <li key={i}>{issue}</li>
                ))}
              </ul>
            </div>
          )}
          {metadata.error != null && <ErrorState error={metadata.error} onRetry={metadata.reload} />}
          {list.error != null && <ErrorState error={list.error} onRetry={list.reload} />}
          {current.error != null && <ErrorState error={current.error} onRetry={current.reload} />}
          {(list.loading || current.loading) && <p role="status">Đang tải phiên bản…</p>}
          {current.data && !published && !list.loading && !list.error && (
            <p role="alert">
              Bản hiện hành nằm ngoài danh sách tải được. Chưa thể đối chiếu SP và kỹ năng.{' '}
              <Button
                onClick={() => {
                  current.reload();
                  list.reload();
                }}
              >
                Thử lại
              </Button>
            </p>
          )}
          {!preview && list.data && (!unavailable || saved) && (
            <ReleaseHeader
              createOnOpen={target === 'new'}
              clearCreate={() => setParams({}, { replace: true })}
              rows={list.data}
              selected={editing}
              current={current.data ?? undefined}
              disabled={busy || !!unsaved || unavailable}
              busy={busy}
              writable={writable}
              onSelect={select}
              onCreate={async (version) => {
                const ok = await mutate(() => api.post('/admin/game-releases', { version }));
                if (ok) setTab(target === 'new' ? 'Kỹ năng' : 'Tổng quan');
                return ok;
              }}
            />
          )}
          {editing && (
            <>
              {stale && (
                <p role="alert" className="text-danger">
                  Phiên bản đã thay đổi. Ghi lại nội dung cần giữ trước khi tải lại.{' '}
                  <Button disabled={busy} onClick={() => requestDiscard(() => select(latest!))}>
                    Bỏ chỉnh sửa và tải bản mới
                  </Button>
                </p>
              )}
              {preview ? (
                <div className="space-y-4">
                  <Card title={'Xem trước phát hành · ' + editing.release.version}>
                    <h3 className="font-semibold break-words">{editing.release.changelogTitle}</h3>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm">{editing.release.changelogBody}</p>
                  </Card>
                  <ReleaseComparison row={editing} snapshot={published} current={current.data ?? undefined} />
                  <PreviewBalance resource={comparison} row={editing} active={current.data} />
                  <p className="rounded-lg bg-warn-bg p-4 text-sm">
                    Bản phát hành sẽ bị khóa. Yêu cầu ghép trận theo luật cũ sẽ bị hủy. Trận đã tạo vẫn dùng luật
                    cũ.
                  </p>
                  <div className="flex flex-wrap justify-end gap-3">
                    <Button disabled={busy} onClick={() => setPreview(false)}>
                      Quay lại chỉnh sửa
                    </Button>
                    <Button
                      variant="primary"
                      disabled={!canPreview || !previewReady}
                      onClick={() => setConfirm(true)}
                    >
                      Phát hành phiên bản
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <nav className="page-tabs flex-wrap" aria-label="Nội dung bộ luật">
                    {tabs.map((t) => (
                      <button
                        type="button"
                        key={t}
                        className="page-tab"
                        aria-pressed={tab === t}
                        onClick={() => setTab(t)}
                      >
                        {t}
                      </button>
                    ))}
                  </nav>
                  {!isDraft && (
                    <p className="text-sm text-ink-muted">
                      Phiên bản đã phát hành chỉ có thể xem. Tạo bản nháp để chỉnh sửa luật.
                    </p>
                  )}
                  <fieldset className="min-w-0 empty:hidden" disabled={locked || pendingHeroSp}>
                    {tab === 'Tổng quan' && <Overview editing={editing} change={change} />}
                    {groups[tab] && (
                      <RuleFields
                        editing={editing}
                        change={change}
                        current={current.data ?? undefined}
                        title={tab}
                        keys={groups[tab]!}
                        ranges={ranges}
                        errors={fieldErrors}
                        kFactors={metadata.data?.eloKFactors ?? []}
                      />
                    )}
                  </fieldset>
                  {tab === 'Tướng & SP' && (
                    <HeroPoints
                      key={editing.release.id}
                      {...{ editing, heroSp, setHeroSp, spReasons, setSpReasons, locked, dirty, mutate, pending }}
                    />
                  )}
                  {tab === 'Kỹ năng' && (
                    <>
                      {editing?.status === 'draft' && editing.lamSon?.enabled && editing.lamSon.error && (
                        <div role="alert">
                          <p>
                            Cần sửa {editing.lamSon.error} trước khi phát hành. Chỉ bổ sung trường thiếu. Nếu giá
                            trị đã nhập sai, sửa ở Kỹ năng rồi kiểm tra SP trước khi nhập danh mục.
                          </p>
                          <label>
                            <input
                              type="checkbox"
                              disabled={locked || pendingHeroSp}
                              checked={!!editing.upgradeLamSon}
                              onChange={(e) => change((row) => ({ ...row, upgradeLamSon: e.target.checked }))}
                            />{' '}
                            Khi lưu nháp, bổ sung riêng Lam Sơn (hỗ trợ {editing.lamSon.supportTurns ?? 5} lượt,
                            hồi {editing.lamSon.cooldownTurns ?? 15}, dùng {editing.lamSon.maxUses ?? 3} lần).
                          </label>
                        </div>
                      )}
                      <ReleaseCatalog
                        key={editing.release.id}
                        resource={comparison}
                        active={current.data}
                        row={editing}
                        busy={busy}
                        unsaved={!!unsaved}
                        canReadCatalog={canReadCatalog}
                        locked={locked || !!unsaved}
                        onImport={() =>
                          void mutate(() =>
                            api.post('/admin/game-releases/' + editing.release.id + '/import-catalog', {
                              expectedRevision: editing.revision
                            })
                          )
                        }
                      />
                    </>
                  )}
                  {tab === 'Lịch sử' && (
                    <>
                      <Card title="Lịch sử phát hành">
                        {list.data
                          ?.filter((r) => r.status !== 'draft')
                          .map((r) => (
                            <div
                              key={r.release.id}
                              className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-3"
                            >
                              <div className="min-w-0 break-all">
                                <strong>{r.release.version}</strong>{' '}
                                {published?.release.id === r.release.id && (
                                  <span className="text-ok">Đang áp dụng</span>
                                )}
                                <p className="text-sm text-ink-muted">
                                  {formatDateTime(r.release.publishedAt)} · {r.release.changelogTitle}
                                </p>
                              </div>
                              <Button disabled={busy || !!unsaved || unavailable} onClick={() => select(r)}>
                                Xem phiên bản
                              </Button>
                            </div>
                          ))}
                        {!published && <p>Chưa có bản phát hành.</p>}
                      </Card>
                      <ReleaseComparison row={editing} snapshot={published} current={current.data ?? undefined} />
                    </>
                  )}

                  {isDraft && writable && (
                    <>
                      {overviewErrors.length > 0 && (
                        <div className="text-sm text-gold-400">
                          <button className="font-semibold underline" onClick={() => setTab('Tổng quan')}>
                            Tổng quan
                          </button>{' '}
                          · {overviewErrors.join(' ')}
                        </div>
                      )}
                      {issues.length > 0 && (
                        <div className="text-sm text-danger">
                          {Object.entries(fieldErrors).map(([key, code]) => (
                            <button
                              className="block text-left underline"
                              key={key}
                              onClick={() =>
                                setTab(Object.keys(groups).find((t) => groups[t]?.includes(key)) ?? 'Tổng quan')
                              }
                            >
                              {gameReleaseIssues({ [key]: code }, labels)[0]}
                            </button>
                          ))}
                        </div>
                      )}
                      {lamError && (
                        <button className="text-sm text-danger underline" onClick={() => setTab('Kỹ năng')}>
                          Kiểm tra Lam Sơn trước khi phát hành
                        </button>
                      )}
                      <div className="card sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-3 p-3 shadow-md">
                        <div role="status" className="text-sm">
                          <strong>{unsaved ? unsaved + ' thay đổi chưa lưu' : 'Đã lưu bản nháp'}</strong>
                          {pendingHeroSp ? (
                            <button className="block underline" onClick={() => setTab('Tướng & SP')}>
                              Lưu từng tướng ở Tướng & SP
                            </button>
                          ) : (
                            <p className="text-xs text-ink-muted">
                              {dirty
                                ? 'Lưu thông số trước khi chỉnh SP.'
                                : 'Áp dụng cho trận mới sau khi phát hành.'}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {unsaved > 0 && (
                            <Button
                              variant="ghost"
                              disabled={busy}
                              onClick={() => {
                                setDraft(null);
                                setHeroSp({});
                                setSpReasons({});
                                setFailure(null);
                              }}
                            >
                              Hủy thay đổi
                            </Button>
                          )}
                          <Button
                            disabled={invalid || locked || !dirty || pendingHeroSp}
                            variant={dirty ? 'primary' : 'secondary'}
                            onClick={save}
                          >
                            Lưu nháp
                          </Button>
                          <Button
                            variant={dirty ? 'secondary' : 'primary'}
                            disabled={!canPreview}
                            onClick={() => {
                              setPreview(true);
                              window.scrollTo(0, 0);
                            }}
                          >
                            Xem trước phát hành
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}
          <ConfirmDialog
            open={confirm && preview}
            confirmDisabled={!canPreview || !previewReady}
            title={`Phát hành ${editing?.release.version}?`}
            confirmLabel="Phát hành"
            loading={busy}
            description="Sau khi phát hành, bạn không thể sửa phiên bản này. Hệ thống sẽ cập nhật điểm đội hình trong danh mục tướng và hủy các yêu cầu đang chờ ghép trận theo luật cũ. Trận đã tạo vẫn dùng luật cũ."
            onCancel={() => setConfirm(false)}
            onConfirm={() => {
              if (editing && canPreview && previewReady)
                void mutate(() =>
                  api.post(`/admin/game-releases/${editing.release.id}/publish`, {
                    expectedRevision: editing.revision,
                    expectedPolicyRevision: policy.data?.revision
                  })
                );
            }}
          />
        </>
      )}
    </div>
  );
}
