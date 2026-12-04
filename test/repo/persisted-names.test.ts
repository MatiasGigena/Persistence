// Persisted names, frozen: existing databases, memory directories and clients depend on every one of them.
// Renaming one breaks existing chats; changing one needs a migration and an ADR (CONTRIBUTING.md#rules).
// A new name is added here on purpose, in the same commit that persists it.
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Extension } from '@earendil-works/pi-durable';
import { AgentsDoc, createAgentsExtension } from '../../src/agents/index.ts';
import { DELIVER_KIND } from '../../src/agents/delivery.ts';
import { MESSAGE_KIND, REPORT_KIND } from '../../src/agents/entries.ts';
import { KITS } from '../../src/agents/roster.ts';
import { createUniiExtension } from '../../src/memory/extension.ts';
import { KINDS } from '../../src/memory/memory.ts';
import { OPS } from '../../src/protocol/messages.ts';
import { AgentRouteDoc, RoutingDoc, RunRouteDoc, SubmissionRouteDoc } from '../../src/runtime/routing.ts';
import { builtinKits } from '../../src/runtime/runtime.ts';
import { createScheduleExtension, ScheduleDoc, WAKE_KIND } from '../../src/schedule/index.ts';
import { FIRE_KIND } from '../../src/schedule/entries.ts';
import { createAutoreviewExtension } from '../../src/tools/autoreview.ts';
import { createBrowserExtension } from '../../src/tools/browser.ts';
import { createCodemode } from '../../src/tools/codemode.ts';
import { createShowImageExtension } from '../../src/tools/show-image.ts';
import { createWebFetchExtension } from '../../src/tools/web-fetch.ts';
import { HostUsageDoc } from '../../src/usage/index.ts';

const FROZEN = {
  extensions: {
    uniichat: ['date', 'zoom'],
    agents: ['delegate', 'delete_agent', 'last_message', 'list_agents', 'send_message', 'spawn_agent', 'stop_agent'],
    schedule: ['cancel_schedule', 'list_schedules', 'schedule'],
    browser: ['browser_click', 'browser_close', 'browser_console', 'browser_eval', 'browser_fill', 'browser_goto',
      'browser_network', 'browser_screenshot'],
    'web-fetch': ['web_fetch'],
    autoreview: ['autoreview'],
    'show-image': ['show_image'],
    codemode: ['codemode'],
  },
  entries: ['agents.message', 'agents.report', 'host.resume-boundary', 'schedule.fire'],
  tasks: { 'agents.anchor': 1, 'agents.deliver': 1, 'schedule.wake': 1 },
  docs: {
    'agents.registry': 1, 'schedule.registry': 1, 'host.usage': 1, 'machines.routing': 1,
    'machines.submission-route': 1, 'machines.run-route': 1, 'machines.agent-route': 1,
  },
  ops: [
    'send', 'abort', 'stopAgents', 'agents.archive', 'agents.restore', 'feed.open', 'feed.close', 'feed.resync',
    'memory.view', 'memory.zoom', 'models', 'model.set', 'tools.set', 'thinking.levels', 'thinking.set',
    'push.subscribe', 'push.unsubscribe', 'admin.backup', 'admin.pair', 'admin.devices', 'admin.revoke',
    'machine.register', 'machine.set', 'machine.list', 'schedule.cancel', 'usage', 'memory.search',
  ],
  memoryKinds: ['echo', 'note', 'pi', 'tool', 'user', 'work'],
  kits: ['autoreview', 'browser', 'coding', 'read', 'web_fetch'],
} as const;

/** Source-only names (keys, file names, ID forms): each must still appear as written in `src/`. */
const LITERALS = [
  "'chat.sqlite'", '.lock', "'settings.json'", "'thinkingLevel'", "'subModel'", "'subThinkingLevel'", "'instructions'",
  "'agents'", "'model'", '.unii', "'main'", "'tree'", "'view.json'", "'browser'", 'schedule:${', 'agents:${',
  "'standing'", "'past'", "'archivedAt'",
  // The memory's `src` keys (docs/memory.md, "Idempotency via src"): appends are deduplicated by them.
  '`e:${', '`u:${', '`a:${', '`c:${', '`r:${', '`report:${',
];

const toolNames = (extension: Extension) => (extension.tools ?? []).map((tool) => tool.name).sort();

test('extension and tool names are frozen', () => {
  const bash = builtinKits().coding?.tools.find((tool) => tool.name === 'bash');
  assert.ok(bash);
  const extensions: Extension[] = [
    createUniiExtension({ memory: undefined }), createAgentsExtension(), createScheduleExtension(),
    createBrowserExtension({ profileRoot: '/nonexistent' }), createWebFetchExtension(), createAutoreviewExtension(bash),
    createShowImageExtension(), createCodemode().extension,
  ];
  assert.deepEqual(Object.fromEntries(extensions.map((extension) => [extension.name, toolNames(extension)])),
    FROZEN.extensions);
});

test('entry, task and doc kinds and their versions are frozen', () => {
  assert.deepEqual([MESSAGE_KIND, REPORT_KIND, 'host.resume-boundary', FIRE_KIND], FROZEN.entries);
  const tasks = [...(createAgentsExtension().tasks ?? []), ...(createScheduleExtension().tasks ?? [])].map((task) => task.definition);
  assert.deepEqual(Object.fromEntries(tasks.map(({ name, version }) => [name, version])), FROZEN.tasks);
  assert.deepEqual([DELIVER_KIND, WAKE_KIND], ['agents.deliver', 'schedule.wake']);
  const docs = [AgentsDoc, ScheduleDoc, HostUsageDoc, RoutingDoc, SubmissionRouteDoc, RunRouteDoc, AgentRouteDoc];
  assert.deepEqual(Object.fromEntries(docs.map(({ definition }) => [definition.kind, definition.version])), FROZEN.docs);
});

test('protocol ops, memory kinds and kit names are frozen (a non-additive op change also bumps PROTOCOL)', () => {
  assert.deepEqual(OPS, FROZEN.ops);
  assert.deepEqual([...KINDS].sort(), FROZEN.memoryKinds);
  assert.deepEqual([...KITS].sort(), FROZEN.kits);
});

test('persisted keys, file names and ID forms still appear in the source', async () => {
  const files = (await readdir('src', { recursive: true })).filter((file) => file.endsWith('.ts'));
  const source = (await Promise.all(files.map((file) => readFile(join('src', file), 'utf8')))).join('\n');
  assert.deepEqual(LITERALS.filter((literal) => !source.includes(literal)), []);
});
