// A change to an area updates that area's reference doc. In the ablation (eval/ablation/), agents updated the docs
// only when a prose routing table told them to; this is that table as a check. It compares the branch, committed
// or not, with its merge base on origin/main (or DOCS_BASE). A commit whose message has a `Docs-unchanged: <why>`
// trailer opts the branch out.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

/** Path prefix → the doc a change under it updates. */
export const DOC_OF: readonly (readonly [string, string])[] = [
  ['src/memory/', 'docs/memory.md'],
  ['src/agents/', 'docs/agents.md'],
  ['src/schedule/', 'docs/schedules.md'],
  ['src/providers/', 'docs/models.md'],
  ['src/runtime/models.ts', 'docs/models.md'],
  ['src/protocol/', 'docs/protocol.md'],
  ['src/runtime/recovery.ts', 'docs/operations.md'],
  ['src/server/backup', 'docs/operations.md'],
  ['src/config/paths.ts', 'docs/operations.md'],
  ['bin/', 'docs/operations.md'],
];

/** The docs `changed` should have touched and did not. Source files only: a test-only change needs no doc. */
export function missingDocs(changed: readonly string[]): string[] {
  const touched = new Set(changed);
  const owed = new Set(changed.flatMap((file) => DOC_OF.filter(([prefix]) => file.startsWith(prefix)).map(([, doc]) => doc)));
  return [...owed].filter((doc) => !touched.has(doc) && existsSync(doc)).sort();
}

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

test('the routing: a source change owes its area\'s doc, tests and docs owe nothing', () => {
  assert.deepEqual(missingDocs(['src/memory/view.ts', 'src/schedule/cron.ts', 'docs/schedules.md']), ['docs/memory.md']);
  assert.deepEqual(missingDocs(['test/memory/view.test.ts', 'docs/memory.md', 'src/ui/text.ts']), []);
});

test('this branch updated the docs of the areas it changed', (t) => {
  let base: string, changed: string[], messages: string;
  try {
    base = git('merge-base', 'HEAD', process.env.DOCS_BASE ?? 'origin/main').trim();
    changed = [...new Set([...git('diff', '--name-only', base).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')])]
      .filter(Boolean);
    messages = git('log', '--format=%B', `${base}..HEAD`);
  } catch {
    return t.skip('no git history or no origin/main to compare with');
  }
  if (/^Docs-unchanged: \S/m.test(messages)) return t.skip('a commit says why the docs stay as they are');
  assert.deepEqual(missingDocs(changed), [],
    'update these docs, or add a "Docs-unchanged: <why>" trailer to a commit message');
});
