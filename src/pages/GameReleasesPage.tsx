import { classLabel } from '../lib/classLabel';
import { formatNumber } from '../lib/format';
import { useState } from 'react';
import { api, ApiError } from '../lib/api';
import { ruleLabels as labels, gameReleaseIssues, validHeroSp, validateConfiguration } from '../lib/gameReleases';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_RULESET } from '../lib/permissions';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';

type Policy = { minimum: number; maximum: number; step: number };
import { describeLamSon, type LamSonTiming, type SkillTiming } from '../lib/skillTimings';
type Release = {
  lamSon?: LamSonTiming | null;
  upgradeLamSon?: boolean;
  release: { id: string; version: string; configuration: Record<string, number>;
    changelogTitle: string; changelogBody: string; minClientVersion: string; publishedAt: string | null };
  status: string; revision: number; parameterPolicy: Record<string, Policy>;
  heroes: { id: string; name: string; classCode: string; setupPoints: number; isEnabled: boolean; estimate?: { suggested: number } }[];
};


function versionLower(candidate: string, current: string) {
  const left = candidate.split('.').map(Number);
  const right = current.split('.').map(Number);
  for (let i = 0; i < 4; i++) {
    const delta = (left[i] ?? -1) - (right[i] ?? -1);
    if (delta) return delta < 0;
  }
  return false;
}

export function GameReleasesPage() {
  const list = useResource(signal => api.get<Release[]>('/admin/game-releases', signal), []);
  const metadata = useResource(signal => api.get<{ technicalLimits: Record<string, Policy>; eloKFactors: number[] }>('/admin/game-releases/parameter-limits', signal), []);
  const current = useResource(signal => api.get<{ id: string; version: string } | null>('/game-release', signal), []);
  const policy = useResource(signal => api.get<PolicyVersion>('/admin/game-releases/parameter-policy', signal), []);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const { permissions, isSuperAdmin } = useAuth(); const { notify } = useToast();
  const writable = canWrite(permissions, PERMISSION_RULESET);
  const [version, setVersion] = useState(''); const [editing, setEditing] = useState<Release | null>(null);
  const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState(false); const [dirty, setDirty] = useState(false);
  const [importConfirm, setImportConfirm] = useState(false);
  const [balance, setBalance] = useState<{ releaseId: string; data: unknown } | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [heroSp, setHeroSp] = useState<Record<string, string>>({});
  const [spReasons, setSpReasons] = useState<Record<string, string>>({});
  const pendingHeroSp = Object.keys(heroSp).length > 0;
  const ranges = editing?.status === 'draft' ? policy.data?.policy : editing?.parameterPolicy;
  const locked = !policy.data || policy.error != null || policy.loading || !writable || busy || editing?.status !== 'draft';
  async function mutate(action: () => Promise<Release>, savedHero?: string) {
    if (busy) return;
    setBusy(true); setFailure(null);
    try { setEditing(await action()); setDirty(false); setBalance(null);
      setSpReasons(values => { if (!savedHero) return {}; const next = { ...values }; delete next[savedHero]; return next; });
      setHeroSp(values => { if (!savedHero) return {}; const next = { ...values }; delete next[savedHero]; return next; }); list.reload(); current.reload(); notify('Đã lưu thay đổi.'); }
    catch (error) { setFailure(error instanceof ApiError ? error.details : null); if (error instanceof ApiError && error.status === 409) { list.reload(); policy.reload(); } notify(error instanceof ApiError && gameReleaseIssues(error.details, labels, editing?.heroes).length > 0 ? 'Thông số chưa hợp lệ. Xem lỗi chi tiết ở đầu trang.' : error instanceof Error ? error.message : 'Không lưu được. Hãy tải lại và thử lại.', 'danger'); }
    finally { setBusy(false); setConfirm(false); }
  }
  function change(update: (value: Release) => Release) { if (editing) { setEditing(update(editing)); setDirty(true); } }
  const catalog = useResource(signal => api.get<SkillTiming[]>('/admin/skill-timings', signal), []);
  const lam = catalog.data?.find(s => s.code === 'lam_son_quan_luoc');
  const timer = (key: string) => lam?.timers.find(t => t.key === key)?.value ?? null;
  const published = list.data?.find(row => row.release.id === current.data?.id);
  const configChanges = editing ? Object.entries(editing.release.configuration).filter(([key, value]) => value !== published?.release.configuration[key]) : [];
  const spChanges = editing?.heroes.filter(hero => hero.setupPoints !== published?.heroes.find(h => h.id === hero.id)?.setupPoints) ?? [];
  const fieldErrors = editing && ranges && metadata.data
    ? validateConfiguration(editing.release.configuration, ranges, metadata.data) : {};
  const issues = gameReleaseIssues(fieldErrors, labels);
  if (editing && dirty) {
    const { changelogTitle, changelogBody, minClientVersion } = editing.release;
    if (!changelogTitle.trim() || !changelogBody.trim()) issues.push('Cần nhập tiêu đề và nội dung cập nhật.');
    if (!/^\d+(\.\d+){1,3}$/.test(minClientVersion) || minClientVersion.split('.').some(n => Number(n) > 2147483647))
      issues.push('Phiên bản trò chơi cần 2 đến 4 số cách nhau bằng dấu chấm, ví dụ 2.0.0.');
  }
  const invalid = !metadata.data || issues.length > 0;
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-semibold text-ink">Phiên bản luật</h1>
      <p className="mt-2 text-sm text-ink-muted">Đang áp dụng: {current.data?.version ?? 'Luật cũ'}.</p></div>
    {isSuperAdmin && <div className="flex gap-2">
      <Button variant={!limitsOpen ? 'primary' : 'secondary'} aria-pressed={!limitsOpen} disabled={busy} onClick={() => setLimitsOpen(false)}>Phiên bản luật</Button>
      <Button variant={limitsOpen ? 'primary' : 'secondary'} aria-pressed={limitsOpen} disabled={busy} onClick={() => setLimitsOpen(true)}>Giới hạn thông số</Button>
    </div>}
    {policy.error != null && <ErrorState error={policy.error} onRetry={policy.reload} />}
    {limitsOpen && isSuperAdmin ? <>
      {metadata.error != null && <ErrorState error={metadata.error} onRetry={metadata.reload} />}
      {policy.data && metadata.data && <PolicyEditor key={policy.data.revision} initial={policy.data}
        limits={metadata.data} rows={list.data ?? []} currentId={current.data?.id}
        disabled={busy || policy.loading || policy.error != null || list.loading || list.error != null || current.loading || current.error != null}
        onBusy={setBusy} reload={policy.reload} onSaved={() => { policy.reload(); list.reload(); setLimitsOpen(false); }} />}
      {list.error != null && <ErrorState error={list.error} onRetry={list.reload} />}
      {current.error != null && <ErrorState error={current.error} onRetry={current.reload} />}
    </> : <>
    {failure != null && gameReleaseIssues(failure, labels, editing?.heroes).length > 0 && <div role="alert" className="rounded border border-danger/40 bg-danger-bg p-4 text-sm text-ink">
      <p className="font-semibold">Kiểm tra các mục sau rồi lưu lại</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">{gameReleaseIssues(failure, labels, editing?.heroes).map((issue, i) => <li key={i}>{issue}</li>)}</ul>
    </div>}
    <Card title="Các phiên bản">
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading ? <p role="status">Đang tải…</p> : <div className="flex flex-wrap gap-2">
        {list.data?.map(row => <Button key={row.release.id} variant="secondary" disabled={busy || dirty || pendingHeroSp} onClick={() => { setEditing(structuredClone(row)); setHeroSp({}); setBalance(null); setFailure(null); }}>
          {row.release.version} · {row.status === 'draft' ? 'Nháp' : 'Đã phát hành'}
        </Button>)}{!list.data?.length && <p className="text-sm text-ink-muted">Nhập tên phiên bản rồi chọn “Tạo bản nháp” để bắt đầu.</p>}</div>}
      {writable && <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void mutate(() => api.post('/admin/game-releases', { version })); }}>
        <label className="field-label">Tên phiên bản<input className="input mt-1" value={version} onChange={e => setVersion(e.target.value)} required maxLength={52} pattern="([A-Za-z0-9._]|-)+" placeholder="2.0.0" /></label>
        <Button type="submit" disabled={busy || dirty || pendingHeroSp}>Tạo bản nháp</Button></form>}
    </Card>
    <Card title="Lam Sơn Quân Lược">
      <p>Danh mục · {lam ? describeLamSon({enabled:true, supportTurns:timer('supportTurns'), cooldownTurns:timer('cooldownTurns'), maxUses:timer('maxUses')}) : 'Chưa tải được dữ liệu'}</p>
      <p>Đang áp dụng · {published?.release.version} · {describeLamSon(published?.lamSon)}</p>
      {editing && <p>{editing.status === 'draft' ? 'Bản nháp' : 'Đang xem'} · {editing.release.version} · {describeLamSon(editing.lamSon)}</p>}
      {editing?.status === 'draft' && editing.lamSon?.enabled && editing.lamSon.error && <div role="alert">
        <p>Cần sửa {editing.lamSon.error} trước khi phát hành. Chỉ bổ sung trường thiếu. Nếu giá trị đã nhập sai, sửa ở Kỹ năng rồi kiểm tra SP trước khi nhập danh mục.</p>
        <label><input type="checkbox" disabled={locked} checked={!!editing.upgradeLamSon}
          onChange={e => change(row => ({...row, upgradeLamSon:e.target.checked}))} /> Khi lưu nháp, bổ sung riêng Lam Sơn (hỗ trợ {editing.lamSon.supportTurns ?? 5} lượt, hồi {editing.lamSon.cooldownTurns ?? 15}, dùng {editing.lamSon.maxUses ?? 3} lần).</label>
      </div>}
    </Card>
    {editing && <>
      <Card title={`Thông số phiên bản ${editing.release.version}`}>
        <form onSubmit={e => { e.preventDefault(); if (invalid || locked || pendingHeroSp || !dirty) return; void mutate(() => api.put(`/admin/game-releases/${editing.release.id}`, {
          upgradeLamSon: editing.upgradeLamSon, expectedRevision: editing.revision, configuration: editing.release.configuration, expectedPolicyRevision: policy.data?.revision,
          changelogTitle: editing.release.changelogTitle, changelogBody: editing.release.changelogBody, minClientVersion: editing.release.minClientVersion
        })); }}>
          <fieldset className="min-w-0" disabled={locked || pendingHeroSp}>
            {metadata.error != null && <ErrorState error={metadata.error} onRetry={metadata.reload} />}
            <p className="mb-3 text-sm text-ink-muted">“Mức tăng mỗi bước” là khoảng cách giữa hai giá trị được phép. Ví dụ, nếu mức tối thiểu là 10 và mỗi bước tăng 5, bạn có thể nhập 10, 15, 20… Hệ số K quyết định mức thay đổi điểm xếp hạng sau trận và chỉ nhận 16, 24, 32, 40 hoặc 48.</p>
            <div className="table-scroll"><table className="data-table"><thead><tr><th>Thông số</th><th>Đang áp dụng</th><th>Giá trị phiên bản</th><th>Phạm vi Admin được đặt</th><th>Bước tăng</th></tr></thead><tbody>
              {editing.release.configuration.maxHorses != null && <tr><td colSpan={5}>Mỗi đội có 1 Tướng và 2 Sĩ cố định. Xe ở hàng 1–2, Pháo, Mã và Tượng ở hàng 1–3, Tốt ở hàng 4. Chỉ Tốt được lặp. Trong Ranked và phòng riêng, Đen đi trước khi dùng ít hơn Đỏ trên 3 SP.</td></tr>}
              {Object.entries(editing.release.configuration).map(([key, value]) => <tr key={key}>
                <th scope="row">{labels[key] ?? key}{key === 'maxRooks' && !fieldErrors[key] && <span className="mt-1 block text-xs font-normal normal-case">Người chơi có thể xếp từ 0 đến {Number.isFinite(value) ? value : '…'} Xe.</span>}</th>
                <td>{published?.release.configuration[key] ?? '—'}</td><td><input aria-invalid={!!fieldErrors[key]} aria-label={`${labels[key]} — giá trị`} className="input w-28" type="number" min={ranges?.[key]?.minimum} max={ranges?.[key]?.maximum} step={ranges?.[key]?.step ?? 1} required value={Number.isNaN(value) ? '' : value}
                  onChange={e => change(x => ({ ...x, release: { ...x.release, configuration: { ...x.release.configuration, [key]: e.target.valueAsNumber } } }))} /></td>
                <td className={fieldErrors[key] ? 'text-danger font-semibold' : undefined}>
                  {ranges?.[key]?.minimum} – {ranges?.[key]?.maximum}
                  {fieldErrors[key] && <span className="block text-xs">Kiểm tra lại giá trị</span>}
                </td>
                <td>{ranges?.[key]?.step}</td>
              </tr>)}
            </tbody></table></div>
            {issues.map(issue => <p key={issue} role="alert" className="mt-3 text-danger">{issue}</p>)}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="field-label">Tiêu đề cập nhật<input className="input mt-1 w-full" required maxLength={160} value={editing.release.changelogTitle} onChange={e => change(x => ({ ...x, release: { ...x.release, changelogTitle: e.target.value } }))} /></label>
              <label className="field-label">Phiên bản trò chơi tối thiểu<input className="input mt-1 w-full" required maxLength={80} value={editing.release.minClientVersion} onChange={e => change(x => ({ ...x, release: { ...x.release, minClientVersion: e.target.value } }))} /></label>
              <label className="field-label sm:col-span-2">Nội dung người chơi sẽ thấy<textarea className="input mt-1 w-full" rows={5} required maxLength={10000} value={editing.release.changelogBody} onChange={e => change(x => ({ ...x, release: { ...x.release, changelogBody: e.target.value } }))} /></label>
            </div>
            <div className="mt-4 flex flex-wrap gap-3"><Button type="submit" disabled={invalid || !dirty || pendingHeroSp}>Lưu nháp</Button>
              <Button type="button" variant="secondary" disabled={!dirty || busy || pendingHeroSp} onClick={() => { const saved = list.data?.find(row => row.release.id === editing.release.id); if (saved) { setEditing(structuredClone(saved)); setDirty(false); setFailure(null); } }}>Hủy thay đổi chưa lưu</Button>
              <Button type="button" variant="secondary" disabled={dirty || invalid || pendingHeroSp || !!(editing.lamSon?.enabled && editing.lamSon.error)} onClick={() => setConfirm(true)}>Phát hành phiên bản</Button></div>
          </fieldset>
        </form>
      </Card>
      {published && versionLower(editing.release.minClientVersion, published.release.minClientVersion) &&
        <p role="alert" className="text-amber-800">Bạn đang hạ phiên bản tối thiểu từ {published.release.minClientVersion} xuống {editing.release.minClientVersion}. Hãy kiểm tra client cũ có hỗ trợ luật mới trước khi phát hành.</p>}
      <Card title="Kiểm tra thay đổi trước khi phát hành" description={published ? `So với bản đang áp dụng ${published.release.version}. Điểm đội hình và cấu hình dưới đây là dữ liệu đã lưu hoặc đang chỉnh trên biểu mẫu.` : 'Đây là bản đầu tiên. Hãy kiểm tra thông số và danh mục trước khi phát hành.'}>
        {configChanges.length > 0 ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Thông số</th><th>Hiện hành</th><th>Bản đang xem</th></tr></thead><tbody>
          {configChanges.map(([key, value]) => <tr key={key}><th scope="row">{labels[key] ?? key}</th><td>{published?.release.configuration[key] == null ? 'Luật cũ' : formatNumber(published.release.configuration[key])}</td><td>{formatNumber(value)}</td></tr>)}
        </tbody></table></div> : <p className="text-sm text-ink-muted">Các thông số giống với phiên bản đang áp dụng.</p>}
        <p className="mt-3 text-sm text-ink-muted">{formatNumber(spChanges.length)} tướng có điểm đội hình mới hoặc được thêm vào bản này. Kiểm tra điểm đội hình trước khi phát hành. Các giá trị này sẽ đồng bộ vào danh mục tướng.</p>
      </Card>
      {!!spChanges.length && <Card title="Thay đổi điểm đội hình khi phát hành">
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Tướng</th><th>Loại quân</th><th>Đang áp dụng</th><th>Bản đang xem</th></tr></thead>
        <tbody>{spChanges.map(h => <tr key={h.id}><td>{h.name}</td><td>{classLabel(h.classCode)}</td><td>{published?.heroes.find(old => old.id === h.id)?.setupPoints.toLocaleString('vi-VN') ?? 'Mới'}</td><td>{formatNumber(h.setupPoints)}</td></tr>)}</tbody></table></div>
      </Card>}
      <Card title="Danh mục trong phiên bản">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" disabled={busy} onClick={() => { void api.get<unknown>(`/admin/game-releases/${editing.release.id}/balance`).then(data => setBalance({ releaseId: editing.release.id, data })).catch(e => notify(e instanceof Error ? e.message : 'Không tải được danh mục.', 'danger')); }}>Xem danh mục của phiên bản</Button>
          <Button variant="secondary" disabled={locked || dirty || pendingHeroSp} onClick={() => setImportConfirm(true)}>Sao chép danh mục hiện tại vào bản nháp</Button>
        </div>
        {balance !== null && balance.releaseId === editing.release.id && <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(balance.data, null, 2)}</pre>}
      </Card>
      <Card title="Điểm đội hình tướng trong phiên bản" description="Mỗi quân có điểm đội hình riêng. Quân Tướng có thể có 0 điểm. Các loại quân khác cần ít nhất 1 điểm. Đổi điểm đội hình không làm thay đổi giá bán trong cửa hàng.">
        {pendingHeroSp && <div className="mb-3 flex flex-wrap items-center gap-3"><p role="status" className="text-sm text-ink-muted">Có điểm đội hình chưa lưu. Lưu từng tướng hoặc bỏ thay đổi trước khi phát hành.</p><Button variant="secondary" disabled={busy} onClick={() => { setHeroSp({}); setSpReasons({}); }}>Hủy các thay đổi điểm chưa lưu</Button></div>}
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Tướng</th><th>Loại quân</th><th>Điểm đội hình</th><th>Thao tác</th></tr></thead><tbody>
          {editing.heroes.filter(h => h.isEnabled).map(hero => {
            const minimum = hero.classCode === 'GENERAL' ? 0 : 1;
            const maximum = editing.release.configuration.heroSpMaximum!;
            const spError = heroSp[hero.id] !== undefined && !validHeroSp(heroSp[hero.id]!, hero.classCode, maximum);
            return <tr key={hero.id}><td>{hero.name}</td><td>{classLabel(hero.classCode)}</td><td>
            <input className="input w-24" type="number" step="1" min={minimum} max={maximum} aria-invalid={spError} disabled={locked || dirty}
              aria-label={`Điểm đội hình ${hero.name}`} value={heroSp[hero.id] ?? hero.setupPoints} onChange={e => setHeroSp(x => ({ ...x, [hero.id]: e.target.value }))} /></td><td>
            {hero.estimate && <Button variant="ghost" disabled={locked || dirty} onClick={() => setHeroSp(x => ({ ...x, [hero.id]: String(hero.estimate!.suggested) }))}>Dùng mức đề xuất {formatNumber(hero.estimate.suggested)} điểm đội hình</Button>}
            {heroSp[hero.id] !== undefined && <input className="input my-2" maxLength={500} placeholder="Lý do chỉnh điểm đội hình" aria-label={`Lý do chỉnh điểm đội hình ${hero.name}`}
              value={spReasons[hero.id] ?? ''} disabled={locked} onChange={e => setSpReasons(x => ({ ...x, [hero.id]: e.target.value }))} />}
            <Button variant="secondary" disabled={locked || dirty || heroSp[hero.id] === undefined || !spReasons[hero.id]?.trim() || spError} onClick={() => void mutate(() => api.put(`/admin/game-releases/${editing.release.id}/heroes/${hero.id}/sp`, { expectedRevision: editing.revision, setupPoints: Number(heroSp[hero.id]), reason: spReasons[hero.id]?.trim() }), hero.id)}>Lưu điểm đội hình</Button>
            {spError && <p role="alert" className="text-danger">Điểm đội hình phải là số nguyên từ {formatNumber(minimum)} đến {formatNumber(maximum)}.</p>}
          </td></tr>;
          })}
        </tbody></table></div>
      </Card>
    </>}
    <ConfirmDialog open={importConfirm} title="Thay thế danh mục trong bản nháp?" confirmLabel="Thay thế danh mục" tone="primary" loading={busy}
      description="Hệ thống sẽ thay toàn bộ danh mục trong bản nháp bằng danh mục hiện tại. Bạn sẽ mất các điểm đội hình đã chỉnh riêng trong bản nháp. Bản đã phát hành không bị ảnh hưởng."
      onCancel={() => setImportConfirm(false)} onConfirm={() => { if (editing) { setImportConfirm(false); setBalance(null); void mutate(() => api.post(`/admin/game-releases/${editing.release.id}/import-catalog`, { expectedRevision: editing.revision })); } }} />
    <ConfirmDialog open={confirm} title={`Phát hành ${editing?.release.version}?`} confirmLabel="Phát hành" tone="primary" loading={busy}
      description="Sau khi phát hành, bạn không thể sửa phiên bản này. Hệ thống sẽ cập nhật điểm đội hình trong danh mục tướng và hủy các yêu cầu đang chờ ghép trận theo luật cũ. Trận đã tạo vẫn dùng luật cũ."
      onCancel={() => setConfirm(false)} onConfirm={() => { if (editing) void mutate(() => api.post(`/admin/game-releases/${editing.release.id}/publish`, { expectedRevision: editing.revision, expectedPolicyRevision: policy.data?.revision })); }} />
    </>}
  </div>;
}

type PolicyVersion = { revision: number; policy: Record<string, Policy> };
type Metadata = { technicalLimits: Record<string, Policy>; eloKFactors: number[] };

function PolicyEditor({ initial, limits, rows, currentId, disabled, onBusy, reload, onSaved }: {
  initial: PolicyVersion; limits: Metadata; rows: Release[]; currentId?: string; disabled: boolean;
  onBusy: (busy: boolean) => void; reload: () => void; onSaved: () => void;
}) {
  const [draft, setDraft] = useState(initial.policy);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const { notify } = useToast();
  const changed = Object.keys(draft).filter(key => {
    const before = initial.policy[key]!, after = draft[key]!;
    return before.minimum !== after.minimum || before.maximum !== after.maximum || before.step !== after.step;
  });
  const describe = (p: Policy) => [p.minimum, p.maximum, p.step].every(Number.isInteger)
    ? p.minimum + '–' + p.maximum + ' (bước ' + p.step + ')' : 'Chưa nhập đủ';
  const affected = rows.filter(r => r.status === 'draft' || r.release.id === currentId).flatMap(r => {
    const fields = Object.keys(validateConfiguration(r.release.configuration, draft, limits));
    return fields.length ? [r.release.version + ' · ' + (r.status === 'draft' ? 'Nháp' : 'Đang chạy') +
      ' — ' + fields.map(key => labels[key] ?? key).join(', ')] : [];
  });
  async function save() {
    onBusy(true); setErrors([]);
    try {
      await api.put('/admin/game-releases/parameter-policy', { policy: draft, expectedRevision: initial.revision, reason: reason.trim() });
      notify('Đã lưu giới hạn. Luật đang chạy vẫn giữ nguyên.');
      onSaved();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        reload(); notify('Giới hạn vừa thay đổi. Hãy kiểm tra lại bản mới nhất.', 'danger'); return;
      }
      const issues = error instanceof ApiError ? gameReleaseIssues(error.details, labels) : [];
      setErrors(issues.length ? issues : ['Không lưu được giới hạn. Hãy kiểm tra quyền và thử lại.']);
    } finally { onBusy(false); }
  }

  return <Card title="Giới hạn thông số · Super Admin">
    <p className="mb-4 text-sm text-ink-muted">Giới hạn chung cho mọi bản nháp. Thay đổi có hiệu lực khi lưu giới hạn. Các trận và phiên bản đã phát hành giữ nguyên.</p>
    <form onSubmit={e => { e.preventDefault(); if (!disabled && changed.length && reason.trim()) void save(); }}>
      <fieldset disabled={disabled} className="min-w-0 space-y-4">
        <div className="table-scroll"><table className="data-table"><thead><tr>
          <th>Thông số</th><th>Giới hạn hệ thống</th><th>Tối thiểu</th><th>Tối đa</th><th>Bước tăng</th>
        </tr></thead><tbody>
        {Object.entries(limits.technicalLimits).map(([key, limit]) => <tr key={key}>
          <th scope="row">{labels[key] ?? key}</th><td>{limit.minimum} – {limit.maximum}</td>
          {(['minimum', 'maximum', 'step'] as const).map(field => <td key={field}>
            <input className="input w-24" type="number" step={1} required
              aria-label={(labels[key] ?? key) + ' — ' + ({minimum:'Tối thiểu',maximum:'Tối đa',step:'Bước tăng'})[field]}
              min={field === 'step' ? 1 : limit.minimum}
              max={field === 'step' ? 2147483647 : limit.maximum}
              value={Number.isFinite(draft[key]?.[field]) ? draft[key]![field] : ''}
              onChange={e => { const value = e.target.valueAsNumber; setErrors([]);
                setDraft(prev => ({ ...prev, [key]: { ...prev[key]!, [field]: value } })); }} />
          </td>)}
        </tr>)}
        </tbody></table></div>
        {changed.length > 0 && <div className="rounded border p-4 text-sm" aria-live="polite">
          <strong>Thay đổi dự kiến</strong>
          {changed.map(key => <p key={key}>{labels[key]} · {describe(initial.policy[key]!)} → {describe(draft[key]!)}</p>)}
          {affected.length > 0 && <div className="mt-3 text-danger"><strong>Ngoài phạm vi mới</strong>
            {affected.map(item => <p key={item}>{item}</p>)}
            <p>Cần sửa các bản nháp ngoài phạm vi trước khi phát hành.</p></div>}
        </div>}
        <label className="field-label block">Lý do thay đổi<input required maxLength={500} className="input mt-1 w-full" value={reason} onChange={e => setReason(e.target.value)} /></label>
        {errors.map(item => <p role="alert" className="text-danger" key={item}>{item}</p>)}
        <Button type="submit" variant="primary" className="mt-2" disabled={!changed.length || !reason.trim()}>Lưu giới hạn</Button>
      </fieldset>
    </form>
  </Card>;
}
