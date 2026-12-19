import { api, buildQuery } from './api';
import type { AdminHeroDto, AdminHeroPageDto } from './types';

export async function loadHeroCatalog(signal: AbortSignal): Promise<AdminHeroDto[]> {
  const heroes: AdminHeroDto[] = [];
  const cursors = new Set<string>();
  let cursor: string | null = null;
  do {
    const page: AdminHeroPageDto = await api.get('/admin/heroes' + buildQuery({ cursor: cursor ?? undefined, limit: 200 }), signal);
    heroes.push(...page.items);
    cursor = page.nextCursor;
    if (cursor && cursors.has(cursor)) throw new Error('Không thể tải đầy đủ danh mục tướng.');
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return heroes;
}
