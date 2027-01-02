import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { hasPermission, PERMISSION_AUDIT } from '../../lib/permissions';
import { breakdown, useWorkshop } from './HeroWorkshop';
import { useCatalogStatus } from '../releases/CatalogStatus';
import { matchLabel } from '../../lib/matchLabels';
// Hero detail: metadata, ownership, revenue and faction assignment. Logs have their own pages.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { loadChessClasses } from '../../lib/chessClasses';
import { formatCoin, formatDateTime, formatNumber } from '../../lib/format';
import { classLabel } from '../../lib/classLabel';
import type { AdminFactionDto, AdminHeroDetailDto, ChessClassDto } from '../../lib/types';
import { missingFields, missingMessage } from '../../lib/missingFields';
import { Drawer } from '../ui/Drawer';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Skeleton } from '../ui/Skeleton';
import { ErrorState } from '../ui/ErrorState';
import { useToast } from '../ui/Toast';

interface HeroDetailDrawerProps {
  heroId: string;
  writable: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function HeroDetailDrawer({ heroId, writable, onClose, onChanged }: HeroDetailDrawerProps) {
  const [tab, setTab] = useState('Thông tin');
  const { permissions } = useAuth();
  const workshop = useWorkshop();
  const data = workshop.data;
  const hero = data?.heroes.find((h) => h.id === heroId);
  const trait = data?.traits.find((t) => t.id === hero?.traitId);
  const character = data?.characters.find((c) => c.id === hero?.characterId);
  const comparison = useCatalogStatus().rows?.find((row) => row.key === 'hero:' + heroId);
  const { notify } = useToast();
  const [detail, setDetail] = useState<AdminHeroDetailDto | null>(null);
  const [factions, setFactions] = useState<AdminFactionDto[]>([]);
  const [classes, setClasses] = useState<ChessClassDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [factionId, setFactionId] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [heroDetail, factionList, classList] = await Promise.all([
        api.get<AdminHeroDetailDto>(`/admin/heroes/${encodeURIComponent(heroId)}`),
        api.get<AdminFactionDto[]>('/admin/factions'),
        loadChessClasses()
      ]);
      setDetail(heroDetail);
      setFactions(factionList);
      setClasses(classList);
      setFactionId(
        heroDetail.hero.factionCodes.length > 0
          ? (factionList.find((x) => x.code === heroDetail.hero.factionCodes[0])?.id ?? '')
          : ''
      );
    } catch (cause) {
      setError(cause);
    } finally {
      setLoading(false);
    }
  }, [heroId]);

  useEffect(() => {
    void load();
  }, [load]);

  const assignFaction = async () => {
    if (missingFields()) {
      notify(missingMessage, 'danger');
      return;
    }
    setSaving(true);
    try {
      await api.put(`/admin/heroes/${encodeURIComponent(heroId)}/faction`, {
        factionId: factionId || null,
        reason: reason.trim()
      });
      notify('Đã cập nhật phe của tướng.');
      setReason('');
      await load();
      onChanged();
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : 'Không gán được phe.', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open
      busy={saving}
      dirty={!!reason || factionId !== (factions.find((f) => f.code === detail?.hero.factionCodes[0])?.id ?? '')}
      title={detail?.hero.name ?? 'Chi tiết tướng'}
      onClose={onClose}
      width="max-w-3xl"
    >
      {error ? (
        <ErrorState error={error} onRetry={load} />
      ) : loading || !detail ? (
        <div className="space-y-4" role="status" aria-label="Đang tải chi tiết tướng">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-5">
          <nav className="page-tabs" aria-label="Chi tiết tướng">
            {['Thông tin', 'Nội tại', 'Cân bằng', 'Lịch sử'].map((label) => (
              <button
                type="button"
                key={label}
                className="page-tab"
                aria-pressed={tab === label}
                onClick={() => setTab(label)}
              >
                {label}
              </button>
            ))}
          </nav>
          {tab === 'Lịch sử' ? (
            <section className="space-y-3">
              {hasPermission(permissions, PERMISSION_AUDIT) && (
                <Link className="text-sm underline" to={'/audit?type=hero&id=' + encodeURIComponent(heroId)}>
                  Xem nhật ký tướng
                </Link>
              )}
              <h3 className="font-semibold">Lịch sử giá</h3>
              {!detail.priceHistory.length && <p>Chưa có thay đổi giá.</p>}
              {detail.priceHistory.map((change) => (
                <InfoTile
                  key={change.id}
                  label={formatDateTime(change.changedAt)}
                  value={formatCoin(change.coinPriceBefore) + ' → ' + formatCoin(change.coinPriceAfter)}
                  hint={change.reason ?? undefined}
                />
              ))}
            </section>
          ) : tab !== 'Thông tin' ? (
            workshop.error ? (
              <ErrorState error={workshop.error} onRetry={workshop.reload} />
            ) : workshop.loading ? (
              <Skeleton className="h-24" />
            ) : !hero ? (
              <p>Chưa có dữ liệu trong danh mục.</p>
            ) : tab === 'Nội tại' ? (
              <section className="grid gap-3 sm:grid-cols-2">
                <InfoTile
                  label="Nhân vật lịch sử"
                  value={character?.name ?? 'Chưa gán'}
                  hint={character?.description ?? undefined}
                />
                <InfoTile label="Mô hình" value={hero.hasModel ? 'Đã có mô hình' : 'Thiếu mô hình'} />
                <InfoTile
                  label="Nội tại"
                  value={trait?.name ?? 'Chưa gán'}
                  hint={trait?.description ?? undefined}
                />
                {trait && (
                  <InfoTile
                    label="Mẫu nội tại"
                    value={
                      data?.templates.find((t) => t.key === trait.implementationKey)?.label ??
                      trait.implementationKey
                    }
                  />
                )}
              </section>
            ) : (
              <section className="grid gap-3 sm:grid-cols-2">
                <InfoTile label="SP danh mục" value={formatNumber(hero.setupPoints)} />
                <InfoTile
                  label="SP đang phát hành"
                  value={hero.publishedSp == null ? 'Chưa phát hành' : formatNumber(hero.publishedSp)}
                />
                <InfoTile
                  label="SP bản nháp đang chọn"
                  value={comparison?.draft?.sp == null ? '—' : formatNumber(comparison.draft.sp)}
                />
                <InfoTile
                  label="SP đề xuất"
                  value={hero.estimate ? formatNumber(hero.estimate.suggested) : 'Chưa có công thức'}
                  hint={hero.estimate && breakdown(hero.estimate)}
                />
              </section>
            )
          ) : null}
          <div hidden={tab !== 'Thông tin'} className="space-y-5">
            <section className="grid gap-3 sm:grid-cols-2">
              <InfoTile label="Loại quân" value={classLabel(detail.hero.classCode, classes)} />
              <InfoTile
                label="Phe"
                value={
                  detail.hero.factionCodes.length > 0
                    ? detail.hero.factionCodes.map((code) => matchLabel('faction', code)).join(', ')
                    : 'Chưa gán'
                }
              />
              <InfoTile label="Giá bán (xu)" value={formatCoin(detail.hero.coinPrice)} />
              <InfoTile label="Số người sở hữu" value={formatNumber(detail.ownerCount)} />
              <InfoTile
                label="Tổng xu thu được"
                value={formatNumber(detail.totalRevenue)}
                hint="Tổng số xu người chơi đã trả để mua tướng này"
              />
              <InfoTile
                label="Điểm đội hình"
                value={formatNumber(detail.hero.setupPoints)}
                hint="Số điểm tướng này chiếm trong giới hạn điểm của đội hình"
              />
            </section>

            <section>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Trạng thái</p>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={detail.hero.isEnabled ? 'ok' : 'danger'}>
                  {detail.hero.isEnabled ? 'Đã bật' : 'Đã tắt'}
                </Badge>
                <Badge tone={detail.hero.isInShop ? 'gold' : 'neutral'}>
                  {detail.hero.isInShop ? 'Hiện trong cửa hàng' : 'Ẩn khỏi cửa hàng'}
                </Badge>
                {detail.hero.isStarter && <Badge tone="info">Cấp khi đăng ký</Badge>}
                {detail.hero.isTestFixture && <Badge tone="warn">Dữ liệu thử nghiệm</Badge>}
              </div>
            </section>

            {detail.hero.description && (
              <section>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">Mô tả</p>
                <p className="text-sm leading-relaxed text-ink-muted">{detail.hero.description}</p>
              </section>
            )}

            {writable && (
              <section className="rounded-lg border border-border bg-surface-2 p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">Gán phe</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Phe (tối đa 1 phe mỗi tướng)">
                    {(props) => (
                      <select
                        {...props}
                        className="input"
                        value={factionId}
                        onChange={(event) => setFactionId(event.target.value)}
                      >
                        <option value="">— Bỏ phe —</option>
                        {factions.map((faction) => (
                          <option key={faction.id} value={faction.id}>
                            {faction.name} · {formatNumber(faction.heroCount)} tướng
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                  <Field label="Lý do" required>
                    {(props) => (
                      <textarea
                        {...props}
                        className="input min-h-20"
                        maxLength={500}
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                      />
                    )}
                  </Field>
                </div>
                <div className="mt-3 flex justify-end">
                  <Button variant="primary" onClick={assignFaction} loading={saving}>
                    Lưu phe
                  </Button>
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </Drawer>
  );
}

// InfoTile: Ô thông tin nhỏ trong phần đầu drawer.
function InfoTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2.5">
      <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-ink-dim">{label}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
      {hint && <p className="text-[0.68rem] text-ink-dim">{hint}</p>}
    </div>
  );
}
