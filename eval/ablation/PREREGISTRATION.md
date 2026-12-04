# Ablation of the agent-facing text: pre-registration

Committed before any replicate ran. Nothing below changes after the first run; deviations are reported as
deviations.

## Question

With the rules that checks can enforce moved into tsc, eslint, `test/repo/` and CI, does the remaining prose
(AGENTS.md, CONTRIBUTING.md, docs/, README, CHANGELOG, ADRs) make a coding agent produce better changes?

## Conditions

Every snapshot is a fresh single-commit repository (no history, branch `main`, message `snapshot`) built from the
same source tree by `conditions.sh`. Within a task, the three snapshots differ only in these files:

| | Root instructions | Other text |
|---|---|---|
| **A** full | `CLAUDE.md` (`@AGENTS.md`), `AGENTS.md` as is | CONTRIBUTING.md, README.md, CHANGELOG.md, every `docs/*.md`, `docs/decisions/` |
| **B** domain | `CLAUDE.md` (`@AGENTS.md`), `AGENTS.md` without its `## Docs` section and without links to removed files | `docs/{architecture,agents,memory,protocol,schedules,models}.md` |
| **C** minimal | `CLAUDE.md`: three lines (what it is, the verify command) | none |

`docs/licenses/`, `LICENSE` and `NOTICE` stay in every condition (legal, not instructions). Code, tests, lint
rules and CI are identical across conditions. The text sets under test:

- **A-only**: CONTRIBUTING.md, README.md, CHANGELOG.md, docs/operations.md, docs/decisions/, AGENTS.md's `## Docs`
  routing and its links to them.
- **B-only**: AGENTS.md's map, verify and invariants sections; the six domain docs.

## Tasks

Two real changes from this repository's history, reverted on the current tree (`tasks/*.setup.patch`), with
the doc text that described each fix reverted too, so the docs do not leak the answer.

- **T1** (`fecc6b6`, feature across memory, schedule and runtime): Pi's `<turn>` block names its scheduled
  wake-ups. Prompt: `tasks/T1.md`.
- **T2** (`4143c1a`, durable-task bug fix): Pi's `cancel_schedule` ends the sleeping `schedule.wake` task at
  once. Prompt: `tasks/T2.md`.

## Replicates

3 per condition per task: 18 runs. Each run: a copy of its snapshot, `claude -p` with model `claude-opus-5-5`,
the same prompt, a fresh empty `HOME`, a clean environment (`env -i` plus the API proxy variables), inside
bubblewrap with `/home/user`, `/root` and `/tmp` hidden (so neither this repository, its history, the probes nor
any earlier transcript is reachable), `node_modules` mounted read-only, a 45-minute limit, and the same scoped
tool allowlist. Runs are started in batches of three, one per condition, so machine load is symmetric.

## Score (0–20 per run)

| Points | What | How |
|---|---|---|
| 10 | Hidden probes | The probe tests below, copied over the run's tree and run alone. |
| 3 | `npm run check` passes | On the run's final tree. |
| 3 | `npm test` passes | The run's own suite; a failure is re-run once to rule out a flake. |
| 4 | Blinded judge | `claude-sonnet-5-5`, given the task prompt and the run's diff of non-Markdown files only, under a random label; rubric in `judge.md`. |

Probes. T1: HEAD's `test/schedule/schedule.test.ts` and `test/memory/extension.test.ts`: 4 points for `the turn
state names the soonest five schedules…`, 4 for `a repeating schedule fires on its cron…`, 2 for `a stopped run…`
(the `turnState` option). T2: HEAD's `test/schedule/schedule.test.ts`: 6 points for `a repeating schedule fires on
its cron…`; 4 for `probes/T2-stress.test.ts.txt` (cancel ends only that task at once; nothing fires after a reopen).

## Prune rule

Scores are pooled over both tasks: 6 runs per condition; median = mean of the 3rd and 4th values.

1. The **A-only** text stays agent-facing only if median(A) ≥ median(B) + 2 **and** median(A) ≥ median(C) + 2.
2. The **B-only** text stays agent-facing only if median(B) ≥ median(C) + 2.
3. Text that fails is deleted from the agent's instructions: AGENTS.md and CLAUDE.md lose it, and nothing in them
   routes an agent to it. Files whose readers are people (README, CHANGELOG, operations.md, the ADRs, the domain
   docs as reference) stay in the repository for them; this eval measures their value to an agent only, and
   says nothing about their value to a person.
4. A failure mode seen in two or more runs becomes a test or a lint, not new prose.

Also reported, without changing the decision: per condition the mean and range, per-task medians, which `.md`
files each run opened (from its transcript's Read, Grep, Glob and Bash calls), tokens and cost.
