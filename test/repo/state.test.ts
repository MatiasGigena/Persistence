// The repo holds source, tests and docs: never a chat's state or credentials, and no floating dependency ranges.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { isRecord } from '../../src/protocol/util.ts';

const STATE = /(^|\/)(auth\.json|\.env|[^/]*\.(sqlite|sqlite-wal|sqlite-shm|lock))$|\.unii\//;

test('no state or credentials are tracked', (t) => {
  let tracked: string[];
  try {
    tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  } catch {
    return t.skip('not a git checkout');
  }
  // package-lock.json is a lock file of another kind, and tracked on purpose.
  assert.deepEqual(tracked.filter((file) => STATE.test(file) && file !== 'package-lock.json'), []);
});

test('every dependency is pinned to an exact version', async () => {
  const parsed: unknown = JSON.parse(await readFile('package.json', 'utf8'));
  assert.ok(isRecord(parsed));
  const ranges = [parsed.dependencies, parsed.devDependencies].flatMap((deps) => isRecord(deps) ? Object.entries(deps) : [])
    .filter(([, version]) => typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version));
  assert.deepEqual(ranges, []);
});
