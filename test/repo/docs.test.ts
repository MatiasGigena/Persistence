// Docs that name files must match the files: docs/architecture.md's module map covers every source file, and
// every path the root instructions and the module map name exists.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { OPS } from '../../src/protocol/messages.ts';

const ARCHITECTURE = 'docs/architecture.md';

async function sources(): Promise<string[]> {
  const files = (await readdir('src', { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  return ['bin/pi-durable', ...files.map((entry) => join(entry.parentPath, entry.name))]
    .filter((file) => !file.endsWith('tsconfig.json'));
}

/** The module map's first column: `src/a/b.ts`, same-folder shorthands (`, c.ts`), `dir/*` and a bare `icons`. */
function mapped(markdown: string): string[] {
  const section = markdown.slice(markdown.indexOf('## Module map'));
  return section.split('\n').filter((line) => line.startsWith('| `')).flatMap((line) => {
    const cell = line.split('|')[1] ?? '';
    const [first = '', ...rest] = cell.split(',').map((part) => part.trim());
    const head = first.replaceAll('`', '');
    return [head, ...rest.map((part) => join(dirname(head), part.replaceAll('`', '')))];
  });
}

const covers = (pattern: string, file: string) =>
  pattern === file || (pattern.endsWith('/*') && file.startsWith(pattern.slice(0, -1))) || file.startsWith(`${pattern}/`);

test(`${ARCHITECTURE}'s module map covers every source file and names only files that exist`, async (t) => {
  if (!existsSync(ARCHITECTURE)) return t.skip(`no ${ARCHITECTURE}`);
  const patterns = mapped(await readFile(ARCHITECTURE, 'utf8'));
  const files = await sources();
  assert.deepEqual(files.filter((file) => !patterns.some((pattern) => covers(pattern, file))), [],
    `add a row for each new file to the module map in ${ARCHITECTURE}`);
  assert.deepEqual(patterns.filter((pattern) => !existsSync(pattern.replace(/\/\*$/, ''))), [],
    `remove or fix module map rows in ${ARCHITECTURE} that name no file`);
});

test('every repo path the root instructions name exists', async () => {
  const docs = ['AGENTS.md', 'CONTRIBUTING.md'].filter((doc) => existsSync(doc));
  const missing: string[] = [];
  for (const doc of docs) {
    for (const [, path = ''] of (await readFile(doc, 'utf8')).matchAll(/[`(]((?:src|test|docs|bin)\/[^`)\s#*<]+)/g)) {
      if (!existsSync(path)) missing.push(`${doc}: ${path}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('docs/protocol.md names every op', async (t) => {
  if (!existsSync('docs/protocol.md')) return t.skip('no docs/protocol.md');
  const doc = await readFile('docs/protocol.md', 'utf8');
  assert.deepEqual(OPS.filter((op) => !doc.includes(`\`${op}\``)), []);
});
