import { classLabel } from '../lib/classLabel';
import { formatNumber } from '../lib/format';
import { useState } from 'react';
import { api, ApiError } from '../lib/api';
import { gameReleaseIssues, validHeroSp, validateConfiguration } from '../lib/gameReleases';
import { useResource } from '../lib/useResource';
import { useAuth } from '../auth/AuthContext';
import { canWrite, PERMISSION_RULESET } from '../lib/permissions';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useToast } from '../components/ui/Toast';

type Policy = { minimum: number; maximum: number; step: number };
type Release = {
  release: { id: string; version: string; configuration: Record<string, number>;
    changelogTitle: string; changelogBody: string; minClientVersion: string; publishedAt: string | null };
  status: string; revision: number; parameterPolicy: Record<string, Policy>;
  heroes: { id: string; name: string; classCode: string; setupPoints: number; isEnabled: boolean; estimate?: { suggested: number } }[];
};
const labels: Record<string, string> = {
  minArmyPieces: 'Số quân tối thiểu', maxArmyPieces: 'Số quân tối đa',
  minMajorAndSupportPieces: 'Tổng Xe, Pháo, Mã và Tượng tối thiểu',
  setupBudget: 'Tổng điểm đội hình', heroSpMaximum: 'Điểm đội hình tối đa mỗi tướng', turnSeconds: 'Thời gian lượt (giây)',
  actionLimit: 'Số hành động tối đa / trận', queueSeconds: 'Chờ ghép trận (giây)', selectionSeconds: 'Chọn đội hình (giây)',
  eloWindow: 'Chênh lệch Elo khi ghép', eloKFactor: 'Hệ số K của Elo', winnerCoinReward: 'Xu thưởng thắng', drawCoinReward: 'Xu thưởng hòa'
};

export function GameReleasesPage() {
  const list = useResource(signal => api.get<Release[]>('/admin/game-releases', signal), []);
  const metadata = useResource(signal => api.get<{ technicalLimits: Record<string, Policy>; eloKFactors: number[] }>('/admin/game-releases/parameter-limits', signal), []);
  const current = useResource(signal => api.get<{ id: string; version: string } | null>('/game-release', signal), []);
  const { permissions } = useAuth(); const { notify } = useToast();
  const writable = canWrite(permissions, PERMISSION_RULESET);
  const [version, setVersion] = useState(''); const [editing, setEditing] = useState<Release | null>(null);
  const [busy, setBusy] = useState(false); const [confirm, setConfirm] = useState(false); const [dirty, setDirty] = useState(false);
  const [importConfirm, setImportConfirm] = useState(false);
  const [balance, setBalance] = useState<{ releaseId: string; data: unknown } | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [heroSp, setHeroSp] = useState<Record<string, string>>({});
  const [spReasons, setSpReasons] = useState<Record<string, string>>({});
  const pendingHeroSp = Object.keys(heroSp).length > 0;
  const locked = !writable || busy || editing?.status !== 'draft';
  async function mutate(action: () => Promise<Release>, savedHero?: string) {
    if (busy) return;
    setBusy(true); setFailure(null);
    try { setEditing(await action()); setDirty(false); setBalance(null);
      setSpReasons(values => { if (!savedHero) return {}; const next = { ...values }; delete next[savedHero]; return next; });
      setHeroSp(values => { if (!savedHero) return {}; const next = { ...values }; delete next[savedHero]; return next; }); list.reload(); current.reload(); notify('Đã lưu thay đổi.'); }
    catch (error) { setFailure(error instanceof ApiError ? error.details : null); if (error instanceof ApiError && error.status === 409) list.reload(); notify(error instanceof ApiError && gameReleaseIssues(error.details, labels, editing?.heroes).length > 0 ? 'Thông số chưa hợp lệ. Xem lỗi chi tiết ở đầu trang.' : error instanceof Error ? error.message : 'Không lưu được. Hãy tải lại và thử lại.', 'danger'); }
    finally { setBusy(false); setConfirm(false); }
  }
  function change(update: (value: Release) => Release) { if (editing) { setEditing(update(editing)); setDirty(true); } }
  const published = list.data?.find(row => row.release.id === current.data?.id);
  const configChanges = editing ? Object.entries(editing.release.configuration).filter(([key, value]) => value !== published?.release.configuration[key]) : [];
  const spChanges = editing?.heroes.filter(hero => hero.setupPoints !== published?.heroes.find(h => h.id === hero.id)?.setupPoints) ?? [];
  const issues = editing && metadata.data
    ? gameReleaseIssues(validateConfiguration(editing.release.configuration, editing.parameterPolicy, metadata.data), labels)
    : [];
  if (editing && dirty) {
    const { changelogTitle, changelogBody, minClientVersion } = editing.release;
    if (!changelogTitle.trim() || !changelogBody.trim()) issues.push('Cần nhập tiêu đề và nội dung cập nhật.');
    if (!/^\d+(\.\d+){1,3}$/.test(minClientVersion) || minClientVersion.split('.').some(n => Number(n) > 2147483647))
      issues.push('Phiên bản trò chơi cần 2 đến 4 số cách nhau bằng dấu chấm, ví dụ 2.0.0.');
  }
  const invalid = !metadata.data || issues.length > 0;
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-semibold text-ink">Phiên bản luật</h1>
      <p className="mt-2 text-sm text-ink-muted">Đang áp dụng: {current.data?.version ?? 'Luật cũ'}. Lưu nháp để chuẩn bị; phát hành để áp dụng cho trận mới.</p></div>
    {failure != null && gameReleaseIssues(failure, labels, editing?.heroes).length > 0 && <div role="alert" className="rounded border border-danger/40 bg-danger-bg p-4 text-sm text-ink">
      <p className="font-semibold">Kiểm tra các mục sau rồi lưu lại</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">{gameReleaseIssues(failure, labels, editing?.heroes).map((issue, i) => <li key={i}>{issue}</li>)}</ul>
    </div>}
    <Card title="Các phiên bản" description="Bản đã phát hành không thể sửa. Trận đang chơi giữ luật, điểm đội hình và phần thưởng đã chốt.">
      {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : list.loading ? <p role="status">Đang tải…</p> : <div className="flex flex-wrap gap-2">
        {list.data?.map(row => <Button key={row.release.id} variant="secondary" disabled={busy || dirty || pendingHeroSp} onClick={() => { setEditing(structuredClone(row)); setHeroSp({}); setBalance(null); setFailure(null); }}>
          {row.release.version} · {row.status === 'draft' ? 'Nháp' : 'Đã phát hành'}
        </Button>)}{!list.data?.length && <p className="text-sm text-ink-muted">Chưa có phiên bản. Tạo bản nháp đầu tiên để chuẩn bị chuyển luật.</p>}</div>}
      {writable && <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={e => { e.preventDefault(); void mutate(() => api.post('/admin/game-releases', { version })); }}>
        <label className="field-label">Tên phiên bản<input className="input mt-1" value={version} onChange={e => setVersion(e.target.value)} required maxLength={52} pattern="([A-Za-z0-9._]|-)+" placeholder="2.0.0" /></label>
        <Button type="submit" disabled={busy || dirty || pendingHeroSp}>Tạo bản nháp</Button></form>}
    </Card>
    {editing && <>
      <Card title={`Cấu hình ${editing.release.version}`} description="Giá trị phải nằm trong miền cho phép. Máy chủ kiểm thêm trần kỹ thuật và các ràng buộc liên quan.">
        <form onSubmit={e => { e.preventDefault(); if (invalid || locked || pendingHeroSp || !dirty) return; void mutate(() => api.put(`/admin/game-releases/${editing.release.id}`, {
          expectedRevision: editing.revision, configuration: editing.release.configuration, parameterPolicy: editing.parameterPolicy,
          changelogTitle: editing.release.changelogTitle, changelogBody: editing.release.changelogBody, minClientVersion: editing.release.minClientVersion
        })); }}>
          <fieldset className="min-w-0" disabled={locked || pendingHeroSp}>
            {metadata.error != null && <ErrorState error={metadata.error} onRetry={metadata.reload} />}
            <p className="mb-3 text-sm text-ink-muted">Giá trị nằm trong miền nghiệp vụ của phiên bản. Miền nghiệp vụ phải nằm trong biên kỹ thuật do máy chủ cung cấp. K chỉ nhận 16, 24, 32, 40 hoặc 48.</p>
            <div className="table-scroll"><table className="data-table"><thead><tr><th>Thông số</th><th>Giá trị</th><th>Tối thiểu</th><th>Tối đa</th><th>Bước</th></tr></thead><tbody>
              {Object.entries(editing.release.configuration).map(([key, value]) => <tr key={key}>
                <th scope="row">{labels[key] ?? key}<span className="mt-1 block text-xs font-normal text-ink-muted">Biên kỹ thuật: {formatNumber(metadata.data?.technicalLimits[key]?.minimum)}–{formatNumber(metadata.data?.technicalLimits[key]?.maximum)}</span></th><td><input aria-label={`${labels[key]} — giá trị`} className="input w-28" type="number" min={editing.parameterPolicy[key]?.minimum} max={editing.parameterPolicy[key]?.maximum} step={editing.parameterPolicy[key]?.step ?? 1} required value={Number.isNaN(value) ? '' : value}
                  onChange={e => change(x => ({ ...x, release: { ...x.release, configuration: { ...x.release.configuration, [key]: e.target.valueAsNumber } } }))} /></td>
                {(['minimum', 'maximum', 'step'] as const).map(field => <td key={field}><input className="input w-24" type="number" step="1" required aria-label={`${labels[key]} — ${({ minimum: 'Tối thiểu', maximum: 'Tối đa', step: 'Bước nhảy' })[field]}`} value={Number.isNaN(editing.parameterPolicy[key]?.[field] ?? 0) ? '' : editing.parameterPolicy[key]?.[field] ?? 0}
                  onChange={e => change(x => ({ ...x, parameterPolicy: { ...x.parameterPolicy, [key]: { ...(x.parameterPolicy[key] ?? { minimum: 0, maximum: 100, step: 1 }), [field]: e.target.valueAsNumber } } }))} /></td>)}
              </tr>)}
            </tbody></table></div>
            {issues.map(issue => <p key={issue} role="alert" className="mt-3 text-danger">{issue}</p>)}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="field-label">Tiêu đề cập nhật<input className="input mt-1 w-full" required maxLength={160} value={editing.release.changelogTitle} onChange={e => change(x => ({ ...x, release: { ...x.release, changelogTitle: e.target.value } }))} /></label>
              <label className="field-label">Phiên bản trò chơi tối thiểu<input className="input mt-1 w-full" required maxLength={80} value={editing.release.minClientVersion} onChange={e => change(x => ({ ...x, release: { ...x.release, minClientVersion: e.target.value } }))} /></label>
              <label className="field-label sm:col-span-2">Nội dung người chơi sẽ thấy<textarea className="input mt-1 w-full" rows={5} required maxLength={10000} value={editing.release.changelogBody} onChange={e => change(x => ({ ...x, release: { ...x.release, changelogBody: e.target.value } }))} /></label>
            </div>
            <div className="mt-4 flex flex-wrap gap-3"><Button type="submit" disabled={invalid || !dirty || pendingHeroSp}>Lưu nháp</Button>
              <Button type="button" variant="secondary" disabled={!dirty || busy || pendingHeroSp} onClick={() => { const saved = list.data?.find(row => row.release.id === editing.release.id); if (saved) { setEditing(structuredClone(saved)); setDirty(false); setFailure(null); } }}>Bỏ thay đổi cấu hình</Button>
              <Button type="button" variant="secondary" disabled={dirty || invalid || pendingHeroSp} onClick={() => setConfirm(true)}>Phát hành phiên bản</Button></div>
          </fieldset>
        </form>
      </Card>
      <Card title="Đối chiếu trước phát hành" description={published ? `So với bản đang áp dụng ${published.release.version}. Điểm đội hình và cấu hình dưới đây là dữ liệu đã lưu hoặc đang chỉnh trên biểu mẫu.` : 'Bản đầu tiên: chưa có phiên bản đã phát hành để đối chiếu. Kiểm tra danh mục trước khi chuyển luật.'}>
        {configChanges.length > 0 ? <div className="table-scroll"><table className="data-table"><thead><tr><th>Thông số</th><th>Hiện hành</th><th>Bản đang xem</th></tr></thead><tbody>
          {configChanges.map(([key, value]) => <tr key={key}><th scope="row">{labels[key] ?? key}</th><td>{published?.release.configuration[key] == null ? 'Luật cũ' : formatNumber(published.release.configuration[key])}</td><td>{formatNumber(value)}</td></tr>)}
        </tbody></table></div> : <p className="text-sm text-ink-muted">Các giá trị cấu hình không thay đổi.</p>}
        <p className="mt-3 text-sm text-ink-muted">{formatNumber(spChanges.length)} tướng có điểm đội hình mới hoặc được thêm vào bản này. Kiểm tra điểm đội hình trước khi phát hành. Các giá trị này sẽ đồng bộ vào danh mục tướng.</p>
      </Card>
      {!!spChanges.length && <Card title="Thay đổi điểm đội hình khi phát hành">
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Tướng</th><th>Hệ</th><th>Đang áp dụng</th><th>Bản đang xem</th></tr></thead>
        <tbody>{spChanges.map(h => <tr key={h.id}><td>{h.name}</td><td>{classLabel(h.classCode)}</td><td>{published?.heroes.find(old => old.id === h.id)?.setupPoints.toLocaleString('vi-VN') ?? 'Mới'}</td><td>{formatNumber(h.setupPoints)}</td></tr>)}</tbody></table></div>
      </Card>}
      <Card title="Danh mục trong phiên bản" description="Xem toàn bộ tướng, nội tại, kỹ năng và phe đã sao chép vào bản này trước khi phát hành.">
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" disabled={busy} onClick={() => { void api.get<unknown>(`/admin/game-releases/${editing.release.id}/balance`).then(data => setBalance({ releaseId: editing.release.id, data })).catch(e => notify(e instanceof Error ? e.message : 'Không tải được danh mục.', 'danger')); }}>Xem danh mục đã chốt</Button>
          <Button variant="secondary" disabled={locked || dirty || pendingHeroSp} onClick={() => setImportConfirm(true)}>Nhập danh mục đang soạn vào nháp</Button>
        </div>
        {balance !== null && balance.releaseId === editing.release.id && <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(balance.data, null, 2)}</pre>}
      </Card>
      <Card title="Điểm đội hình tướng trong phiên bản" description="Mỗi quân có điểm đội hình riêng. Quân Tướng có thể có 0 điểm. Các loại quân khác cần ít nhất 1 điểm. Giá xu trong cửa hàng giữ nguyên.">
        {pendingHeroSp && <div className="mb-3 flex flex-wrap items-center gap-3"><p role="status" className="text-sm text-ink-muted">Có điểm đội hình chưa lưu. Lưu từng tướng hoặc bỏ thay đổi trước khi phát hành.</p><Button variant="secondary" disabled={busy} onClick={() => { setHeroSp({}); setSpReasons({}); }}>Bỏ điểm đội hình chưa lưu</Button></div>}
        <div className="table-scroll"><table className="data-table"><thead><tr><th>Tướng</th><th>Loại quân</th><th>Điểm đội hình</th><th>Thao tác</th></tr></thead><tbody>
          {editing.heroes.filter(h => h.isEnabled).map(hero => {
            const minimum = hero.classCode === 'GENERAL' ? 0 : 1;
            const maximum = editing.release.configuration.heroSpMaximum!;
            const spError = heroSp[hero.id] !== undefined && !validHeroSp(heroSp[hero.id]!, hero.classCode, maximum);
            return <tr key={hero.id}><td>{hero.name}</td><td>{classLabel(hero.classCode)}</td><td>
            <input className="input w-24" type="number" step="1" min={minimum} max={maximum} aria-invalid={spError} disabled={locked || dirty}
              aria-label={`Điểm đội hình ${hero.name}`} value={heroSp[hero.id] ?? hero.setupPoints} onChange={e => setHeroSp(x => ({ ...x, [hero.id]: e.target.value }))} /></td><td>
            {hero.estimate && <Button variant="ghost" disabled={locked || dirty} onClick={() => setHeroSp(x => ({ ...x, [hero.id]: String(hero.estimate!.suggested) }))}>Đề xuất {formatNumber(hero.estimate.suggested)} điểm đội hình</Button>}
            {heroSp[hero.id] !== undefined && <input className="input my-2" maxLength={500} placeholder="Lý do chỉnh điểm đội hình" aria-label={`Lý do chỉnh điểm đội hình ${hero.name}`}
              value={spReasons[hero.id] ?? ''} disabled={locked} onChange={e => setSpReasons(x => ({ ...x, [hero.id]: e.target.value }))} />}
            <Button variant="secondary" disabled={locked || dirty || heroSp[hero.id] === undefined || !spReasons[hero.id]?.trim() || spError} onClick={() => void mutate(() => api.put(`/admin/game-releases/${editing.release.id}/heroes/${hero.id}/sp`, { expectedRevision: editing.revision, setupPoints: Number(heroSp[hero.id]), reason: spReasons[hero.id]?.trim() }), hero.id)}>Lưu điểm đội hình</Button>
            {spError && <p role="alert" className="text-danger">Điểm đội hình phải là số nguyên từ {formatNumber(minimum)} đến {formatNumber(maximum)}.</p>}
          </td></tr>;
          })}
        </tbody></table></div>
      </Card>
    </>}
    <ConfirmDialog open={importConfirm} title="Nhập lại danh mục vào nháp?" confirmLabel="Nhập danh mục" tone="primary" loading={busy}
      description="Thao tác này thay toàn bộ danh mục trong bản nháp bằng dữ liệu đang quản trị, gồm điểm đội hình tướng. Các thay đổi điểm riêng trong bản nháp sẽ bị ghi đè. Bản đã phát hành giữ nguyên."
      onCancel={() => setImportConfirm(false)} onConfirm={() => { if (editing) { setImportConfirm(false); setBalance(null); void mutate(() => api.post(`/admin/game-releases/${editing.release.id}/import-catalog`, { expectedRevision: editing.revision })); } }} />
    <ConfirmDialog open={confirm} title={`Phát hành ${editing?.release.version}?`} confirmLabel="Phát hành" tone="primary" loading={busy}
      description="Điểm đội hình đã chốt sẽ được đồng bộ vào danh mục tướng. Các vé ghép trận theo luật cũ sẽ bị hủy. Trận đã tạo giữ luật cũ. Phiên bản đã phát hành không thể sửa."
      onCancel={() => setConfirm(false)} onConfirm={() => { if (editing) void mutate(() => api.post(`/admin/game-releases/${editing.release.id}/publish`, { expectedRevision: editing.revision })); }} />
  </div>;
}
