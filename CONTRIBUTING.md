# Contributing

Persistence is an experimental project under active development. These notes keep changes consistent.

## Setup

You need Linux, Bash, `flock`, and Node.js 22.19 or newer.

```sh
git clone https://github.com/MatiasGigena/Persistence.git ~/pi-durable-instance
cd ~/pi-durable-instance
npm ci --ignore-scripts
```

The Pi packages are pinned at 1.6.0. Change a pin only on purpose, and say why in
the commit and in [CHANGELOG.md](CHANGELOG.md); move `SDK` in `src/runtime/sdk.ts` with them (a test holds
the two together).

## Checks

```sh
npm run check      # tsc, eslint --max-warnings 0, and bash -n on the launcher
npm run typecheck  # tsc alone (strict, no emit)
npm run lint       # eslint alone
npm test           # every test/**/*.test.ts
npm audit --omit=dev
```

Run `npm run check` and `npm test` before every commit. The tests are offline: they
use pi-ai's faux provider, a fake `claude` CLI, and temporary data directories, so
they need no credentials and make no network calls. They include real SIGKILL and reopen
recovery, request deduplication, queued-input recovery after a model failure, tool
opt-in and reset, synchronous FULL commits, pagination, the one global chat, lock
exclusion, shutdown with open stdin, and exactly-once agent delivery.
The suite runs at most four test files at once: process-heavy recovery and sandbox
fixtures otherwise compete with the launcher's short readiness deadlines. Launcher
fixtures isolate client preferences, so a saved remote default never reaches a real
server during tests. Node 22 may print its expected experimental SQLite warning.

The tests never reach a real model. After changes to credentials or model handling, run a
smoke test by hand with a real login, such as `pi-durable -p 'Reply with exactly: durable-ready'`.
For `src/providers/`, also run `--model claude-cli/haiku -p 'Reply with exactly:
claude-ready'`, and one prompt that makes Pi read a file.

## Tests

Put a test next to the area it covers, as `test/<area>/<name>.test.ts` ([docs/architecture.md](docs/architecture.md#module-map) lists the areas); tests are typed and
linted like the sources. Use `test/fixtures/faux-model.ts` for models, and
`test/fixtures/fake-claude.ts` (through `PI_DURABLE_CLAUDE_BIN`) instead of a real `claude`.
Give each test its own temporary data directory.

## Code style

- Strict TypeScript run by Node's type stripping: no build step, no bundler. tsc
  (`erasableSyntaxOnly`, `verbatimModuleSyntax`, `noUnusedLocals`) and eslint enforce the syntax.
- No `any`, no unsafe use of it, no `@ts-*` or `eslint-disable` comments: tsc and eslint refuse them.
  Change a rule in `eslint.config.ts` rather than silence it. Narrow external data from `unknown`.
- Object shapes are `interface`s, except a pi-durable doc or task state, which tsc requires to be a `type`.
- Use Node built-ins and the pinned `@earendil-works/*` packages. Add a dependency
  only when there is no small alternative.
- Write terse code: short functions, early returns, no dead code.
- Comment only the non-obvious why: an invariant, an SDK quirk, a recipe section.
  A function's doc comment states its contract.

## Invariants

Break one of these and existing chats break, or the chat's safety does. Most are held by a test or lint
(named in brackets), but read them before you change the area.

- **Persisted names are frozen.** Extension, tool, entry, task and doc names, protocol ops, memory kinds and
  their `src` keys, settings keys and the state's file names: existing databases depend on them. Add a new one
  in the commit that persists it; changing an existing one needs a migration and an ADR.
  [`test/repo/persisted-names.test.ts`]
- **One writer.** Every write to the database and its `.unii` directory happens in the one host process
  under the CLI's flock. Launch through `bin/pi-durable`. [`test/config/config.test.ts`]
- **Memory is Pi's alone.** The `uniichat` extension acts only on the root conversation; spawned agents get
  it removed, and the schedules with it.
- **Exactly-once delivery.** Agent messages and reports travel in `agents.deliver` tasks keyed by task ID,
  wake-ups in `schedule.wake` tasks keyed by task ID and occurrence, memory appends are keyed by `src`.
  Keep every replay path idempotent. [`test/agents/`, `test/schedule/`]
- **Tools on, held to protected folders** (ADR 0025). Every tool runs through `GuardedEnv`
  (`src/runtime/guard.ts`): the chat's state and credentials hidden, system folders read-only, bash in
  bubblewrap [eslint: no bare `NodeExecutionEnv`]. `/tools on|off` lasts for the launch only; never persist
  it. An SSH connector has its own local grant: its tools start off unless `--allow-tools` or `/tools on`
  confirms them, and no reconnect or other device can grant them.
- **Network tools stay in their lanes.** The `browser` connects through its own egress proxy, which checks
  every connection and redirect: loopback and private addresses allowed, link-local and CGNAT never, public
  ones only for an agent without `read`, `coding` or `autoreview`. `web_fetch` refuses every non-public
  address. Agents without `coding` may message only Pi and their own subs, so web content cannot steer an
  agent that has bash. [`test/tools/`, `test/agents/`]
- **Reviewer reviews through autoreview, P0–P2** (ADR 0029). A missing, failed or incomplete review is a
  blocker, never a manual clean verdict.
- **No unauthenticated listener.** Loopback TCP behind `tailscale serve` with login, device and origin
  checks, or a 0600 Unix socket; never a public address. [`test/repo/listeners.test.ts`, eslint]

## Docs

Update the doc of the area you change, in the same commit. `test/repo/docs-follow-code.test.ts` checks the
first six rows against your branch; a commit trailer `Docs-unchanged: <why>` opts out.

| Change | Doc |
|---|---|
| `src/memory/` | [docs/memory.md](docs/memory.md), with its list of deviations from the UniiChat recipe |
| `src/agents/` | [docs/agents.md](docs/agents.md) |
| `src/schedule/` | [docs/schedules.md](docs/schedules.md) |
| `src/providers/`, model routes | [docs/models.md](docs/models.md) |
| `src/protocol/`, what the server or a client sends | [docs/protocol.md](docs/protocol.md); bump `PROTOCOL` for anything not additive |
| install, paths, recovery, backups | [docs/operations.md](docs/operations.md) |
| the turn flow, persistence, a file's place | [docs/architecture.md](docs/architecture.md) |
| a design decision | an ADR in [docs/decisions/](docs/decisions/) |

## Commits

- Subject: imperative, at most 72 characters (CI checks the length), optionally prefixed by the area
  (`memory:`, `agents:`, `host:`, `runtime:`, `docs:`).
  Example: `memory: retry failed leaves on the next append`.
- Body: what changed and why, wrapped at 72 columns. Mention breaking changes.
- One logical change per commit, with its tests and docs.
- Add user-visible changes to `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md).
