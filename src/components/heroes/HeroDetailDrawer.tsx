import { matchLabel } from '../../lib/matchLabels';
// Hero detail: metadata, ownership, revenue and faction assignment. Logs have their own pages.
import { useCallback, useEffect, useState } from 'react';
import { Coins, Crown, Layers, ScrollText, Tag, Users } from 'lucide-react';
import { api } from '../../lib/api';
import { loadChessClasses } from '../../lib/chessClasses';
import { formatCoin, formatNumber } from '../../lib/format';
import { classLabel } from '../../lib/classLabel';
import type { AdminFactionDto, AdminHeroDetailDto, ChessClassDto } from '../../lib/types';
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
        api.get<AdminHeroDetailDto>(`/admin/heroes/${heroId}`),
        api.get<AdminFactionDto[]>('/admin/factions'),
        loadChessClasses()
      ]);
      setDetail(heroDetail);
      setFactions(factionList);
      setClasses(classList);
      setFactionId(heroDetail.hero.factionCodes.length > 0 ? (factionList.find(x => x.code === heroDetail.hero.factionCodes[0])?.id ?? '') : '');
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
    if (reason.trim().length === 0) {
      notify('Bắt buộc có lý do khi gán phe.', 'danger');
      return;
    }
    setSaving(true);
    try {
      await api.put(`/admin/heroes/${heroId}/faction`, { factionId: factionId || null, reason: reason.trim() });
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
    <Drawer open title={detail?.hero.name ?? 'Chi tiết tướng'} subtitle={detail?.hero.code} onClose={onClose} width="max-w-3xl">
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
          <section className="grid gap-3 sm:grid-cols-2">
            <InfoTile icon={Tag} label="Loại quân" value={classLabel(detail.hero.classCode, classes)} />
            <InfoTile icon={Crown} label="Phe" value={detail.hero.factionCodes.length > 0 ? detail.hero.factionCodes.map(code => matchLabel('faction', code)).join(', ') : 'Chưa gán'} />
            <InfoTile icon={Coins} label="Giá bán (xu)" value={formatCoin(detail.hero.coinPrice)} />
            <InfoTile icon={Users} label="Số người sở hữu" value={formatNumber(detail.ownerCount)} />
            <InfoTile icon={Layers} label="Tổng xu thu được" value={formatNumber(detail.totalRevenue)} hint="Tổng số xu người chơi đã trả để mua tướng này" />
            <InfoTile icon={ScrollText} label="Điểm đội hình" value={formatNumber(detail.hero.setupPoints)} hint="Số điểm tướng này chiếm trong giới hạn điểm của đội hình" />
          </section>

          <section>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Trạng thái</p>
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={detail.hero.isEnabled ? 'ok' : 'danger'}>{detail.hero.isEnabled ? 'Đã bật' : 'Đã tắt'}</Badge>
              <Badge tone={detail.hero.isInShop ? 'gold' : 'neutral'}>{detail.hero.isInShop ? 'Hiện trong cửa hàng' : 'Ẩn khỏi cửa hàng'}</Badge>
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
                  {props => (
                    <select {...props} className="input" value={factionId} onChange={event => setFactionId(event.target.value)}>
                      <option value="">— Bỏ phe —</option>
                      {factions.map(faction => (
                        <option key={faction.id} value={faction.id}>
                          {faction.name} ({faction.code}) · {formatNumber(faction.heroCount)} tướng
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Lý do" required>
                  {props => <textarea {...props} className="input min-h-20" value={reason} onChange={event => setReason(event.target.value)} />}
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
      )}
    </Drawer>
  );
}

// InfoTile: Ô thông tin nhỏ trong phần đầu drawer.
function InfoTile({
  icon: Icon,
  label,
  value,
  hint
}: {
  icon: typeof Tag;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface-2 px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[0.68rem] font-semibold uppercase tracking-wider text-ink-dim">
        <Icon size={12} />
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-ink">{value}</p>
      {hint && <p className="text-[0.68rem] text-ink-dim">{hint}</p>}
    </div>
  );
}
