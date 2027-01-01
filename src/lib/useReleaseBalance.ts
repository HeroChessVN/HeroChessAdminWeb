import { api } from './api';
import { useResource } from './useResource';
import { loadHeroCatalog } from './adminHeroCatalog';
import type { AdminSkillDto } from './types';
import type { SkillTiming } from './skillTimings';
import { catalogInventory, snapshot, compare, type Workshop, type Balance } from './releaseBalance';

async function loadCatalog(signal: AbortSignal) {
  const [workshop, skills, timers, heroes] = await Promise.all([
    api.get<Workshop>('/admin/hero-workshop', signal),
    api.get<AdminSkillDto[]>('/admin/skills', signal),
    api.get<SkillTiming[]>('/admin/skill-timings', signal),
    loadHeroCatalog(signal)
  ]);
  return catalogInventory(workshop, skills, timers, heroes);
}
export function useReleaseBalance(
  activeId: string | undefined,
  selectedId: string | undefined,
  revision: number | undefined,
  withCatalog: boolean,
  enabled = true
) {
  const key = [activeId, selectedId, revision, withCatalog, enabled].join(':');
  const resource = useResource(
    async (signal) => {
      if (!enabled) return null;
      const read = (id: string) =>
        api.get<Balance>('/admin/game-releases/' + encodeURIComponent(id) + '/balance', signal);
      const active = activeId ? read(activeId) : Promise.resolve(null);
      const [live, selected, catalog] = await Promise.all([
        active,
        selectedId === activeId ? active : selectedId ? read(selectedId) : null,
        withCatalog ? loadCatalog(signal) : null
      ]);
      const rows = compare(
        live ? snapshot(live) : null,
        selected && selectedId !== activeId ? snapshot(selected) : null,
        catalog
      );
      return { key, rows, selected, catalog };
    },
    [key]
  );
  // useResource giữ kết quả trước trong lúc tải. Không ghép nhầm dữ liệu của hai bản nháp.
  return {
    ...resource,
    data: !resource.loading && !resource.error && resource.data?.key === key ? resource.data : null
  };
}
