import test from 'node:test';
import assert from 'node:assert/strict';
import { canWrite, hasPermission, parsePermissions, PERMISSION_ADMIN, PERMISSION_RULESET } from './permissions.ts';

test('[BR-ADM-01] Missing access never opens a protected screen or enables writes', () => {
  assert.equal(canWrite(null, PERMISSION_RULESET), false);
  assert.equal(hasPermission(null, PERMISSION_ADMIN), false);
  const rules = parsePermissions(['ruleset']);
  assert.equal(canWrite(rules, PERMISSION_RULESET), true);
  assert.equal(canWrite(rules, PERMISSION_ADMIN), false);
  assert.equal(canWrite(parsePermissions(['*']), PERMISSION_RULESET), true);
});
