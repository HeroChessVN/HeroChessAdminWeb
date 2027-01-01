import { useState, type Dispatch, type SetStateAction } from 'react';
import { classLabel } from '../../lib/classLabel';
import { formatNumber } from '../../lib/format';
import { validHeroSp } from '../../lib/gameReleases';
import { api } from '../../lib/api';
import type { Release } from '../../lib/releaseEditor';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
type Values = Record<string, string>;
type Setter = Dispatch<SetStateAction<Values>>;
export function HeroPoints({
  editing,
  heroSp,
  setHeroSp,
  spReasons,
  setSpReasons,
  locked,
  dirty,
  mutate,
  pending
}: {
  editing: Release;
  heroSp: Values;
  setHeroSp: Setter;
  spReasons: Values;
  setSpReasons: Setter;
  locked: boolean;
  dirty: boolean;
  mutate: (action: () => Promise<Release>, savedHero: string) => Promise<boolean>;
  pending: Release['heroes'];
}) {
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const heroes = (onlyPending && pending.length ? pending : editing.heroes).filter(
    (h) => h.isEnabled && h.name.toLowerCase().includes(search.trim().toLowerCase())
  );
  return (
    <Card
      title="Điểm đội hình tướng trong phiên bản"
      description="Mỗi quân có điểm đội hình riêng. Quân Tướng có thể có 0 điểm. Các loại quân khác cần ít nhất 1 điểm. Đổi điểm đội hình không làm thay đổi giá bán trong cửa hàng."
    >
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <input
          type="search"
          className="input max-w-full"
          aria-label="Tìm tướng"
          placeholder="Tìm tướng"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {pending.length > 0 && (
          <label>
            <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} /> Chỉ
            hiện chưa lưu ({pending.length})
          </label>
        )}
      </div>
      {!heroes.length && <p>Không tìm thấy tướng.</p>}
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Tướng</th>
              <th>Loại quân</th>
              <th>Điểm đội hình</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {heroes.map((hero) => {
              const minimum = hero.classCode === 'GENERAL' ? 0 : 1;
              const maximum = editing.release.configuration.heroSpMaximum!;
              const spError =
                heroSp[hero.id] !== undefined && !validHeroSp(heroSp[hero.id]!, hero.classCode, maximum);
              return (
                <tr key={hero.id}>
                  <td>{hero.name}</td>
                  <td>{classLabel(hero.classCode)}</td>
                  <td>
                    <input
                      className="input w-24"
                      type="number"
                      step="1"
                      min={minimum}
                      max={maximum}
                      aria-invalid={spError}
                      disabled={locked || dirty}
                      aria-label={`Điểm đội hình ${hero.name}`}
                      value={heroSp[hero.id] ?? hero.setupPoints}
                      onChange={(e) => setHeroSp((x) => ({ ...x, [hero.id]: e.target.value }))}
                    />
                  </td>
                  <td>
                    {hero.estimate && (
                      <Button
                        variant="ghost"
                        disabled={locked || dirty}
                        onClick={() => setHeroSp((x) => ({ ...x, [hero.id]: String(hero.estimate!.suggested) }))}
                      >
                        Dùng mức đề xuất {formatNumber(hero.estimate.suggested)} điểm đội hình
                      </Button>
                    )}
                    {pending.includes(hero) && (
                      <input
                        className="input my-2"
                        maxLength={500}
                        placeholder="Lý do chỉnh điểm đội hình"
                        aria-label={`Lý do chỉnh điểm đội hình ${hero.name}`}
                        value={spReasons[hero.id] ?? ''}
                        disabled={locked}
                        onChange={(e) => setSpReasons((x) => ({ ...x, [hero.id]: e.target.value }))}
                      />
                    )}
                    <Button
                      variant="secondary"
                      disabled={
                        locked || dirty || !pending.includes(hero) || !spReasons[hero.id]?.trim() || spError
                      }
                      onClick={() =>
                        void mutate(
                          () =>
                            api.put(`/admin/game-releases/${editing.release.id}/heroes/${hero.id}/sp`, {
                              expectedRevision: editing.revision,
                              setupPoints: Number(heroSp[hero.id]),
                              reason: spReasons[hero.id]?.trim()
                            }),
                          hero.id
                        )
                      }
                    >
                      Lưu điểm đội hình
                    </Button>
                    {spError && (
                      <p role="alert" className="text-danger">
                        Điểm đội hình phải là số nguyên từ {formatNumber(minimum)} đến {formatNumber(maximum)}.
                      </p>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
