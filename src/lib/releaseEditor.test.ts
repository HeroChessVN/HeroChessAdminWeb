import test from 'node:test';
import assert from 'node:assert/strict';
import {
  editCount,
  missingOverview,
  pendingPoints,
  pointChanges,
  ruleGroups,
  versionLower,
  type Release
} from './releaseEditor.ts';
import { ruleLabels } from './gameReleases.ts';
const base: Release = {
  status: 'draft',
  revision: 1,
  parameterPolicy: {},
  release: {
    id: '1',
    version: 'a',
    publishedAt: null,
    configuration: { maxRooks: 3 },
    changelogTitle: 'Test',
    changelogBody: 'Body',
    minClientVersion: '2.0.0'
  },
  heroes: [{ id: 'a', name: 'A', classCode: 'ROOK', setupPoints: 8, isEnabled: true }]
};
test('Bản mới phải có thông báo và phiên bản hợp lệ trước khi phát hành', () => {
  assert.deepEqual(missingOverview(base.release), []);
  assert.equal(
    missingOverview({ ...base.release, changelogTitle: ' ', changelogBody: '', minClientVersion: '2' }).length,
    3
  );
  for (const v of ['2.1.2.3.4', '2.0.x', '2.2147483648'])
    assert.equal(missingOverview({ ...base.release, minClientVersion: v }).length, 1);
  assert(versionLower('1.9', '2.0.0'));
  assert(!versionLower('2.10', '2.9'));
});
test('Đếm theo dữ liệu đã lưu, kể cả sau khi hoàn tác và sửa Lam Sơn', () => {
  const row = structuredClone(base);
  row.release.configuration.maxRooks = 4;
  row.release.changelogBody += '!';
  row.upgradeLamSon = true;
  assert.equal(editCount(row, base), 3);
  row.release.configuration.maxRooks = 3;
  row.release.changelogBody = base.release.changelogBody;
  row.upgradeLamSon = false;
  assert.equal(editCount(row, base), 0);
});
test('Không khóa bản nháp khi nhập lại SP gốc, vẫn giữ lỗi ô trống', () => {
  for (const a of ['8', '08']) assert.equal(pendingPoints(base.heroes, { a }).length, 0);
  for (const a of ['9', '', '-2', '8.5']) assert.equal(pendingPoints(base.heroes, { a }).length, 1);
});
test('So sánh tướng mới, tướng bị gỡ, tắt và thay đổi SP', () => {
  const row = structuredClone(base);
  assert.deepEqual(pointChanges(row, base), []);
  row.heroes[0]!.isEnabled = false;
  assert.equal(pointChanges(row, base).length, 1);
  row.heroes[0]!.isEnabled = true;
  row.heroes[0]!.setupPoints++;
  assert.equal(pointChanges(row, base)[0]?.before?.setupPoints, 8);
  row.heroes[0]!.id = 'b';
  assert.deepEqual(
    pointChanges(row, base).map((x) => x.id),
    ['a', 'b']
  );
});
test('Các nhóm chứa mỗi thông số đúng một lần và giữ trường mới của API', () => {
  const keys = [...Object.keys(ruleLabels), 'unknown'];
  assert.deepEqual(
    Object.values(ruleGroups({ unknown: 1 }))
      .flat()
      .sort(),
    keys.sort()
  );
});
