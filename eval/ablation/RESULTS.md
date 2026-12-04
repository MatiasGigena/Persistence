# Ablation results

Pre-registration: [PREREGISTRATION.md](PREREGISTRATION.md) (commit `1009347`, before any run). Raw scores:
[scorecard.json](scorecard.json); judge labels: [labels.json](labels.json). Snapshots were built at `1009347`.

## Scorecard (0–20)

| | T1 runs | T2 runs | Pooled median | Mean | Range | Mean cost | Mean turns |
|---|---|---|---|---|---|---|---|
| **A** full (442 KB of Markdown) | 20, 20, 20 | 20, 20, 19 | **20** | 19.8 | 19–20 | $1.00 | 39.8 |
| **B** domain (192 KB) | 20, 20, 20 | 19, 19, 18 | **19.5** | 19.3 | 18–20 | $0.94 | 35.2 |
| **C** minimal (243 B) | 20, 20, 20 | 20, 19, 20 | **20** | 19.8 | 19–20 | $0.89 | 32.8 |

Every one of the 18 runs passed every hidden probe (10/10), `npm run check` and its own `npm test`. All variance
is the blinded judge's 0–4. T2's judge comments are about the change's size and how intricate its signal keys
are; they show no failure tied to a condition.

**Decision, by the pre-registered rule.** A-only text: median(A) 20 < median(B) 19.5 + 2, so it does not stay
agent-facing. B-only text: median(B) 19.5 < median(C) 20 + 2, so it does not stay either. AGENTS.md is cut to
C's root (9,476 → 259 bytes). The docs, ADRs, README and CHANGELOG stay in the repository for people.

## Leak audit

All runs were sandboxed: no transcript touches `/home/user`, `/root` or the session's files. One `git show
HEAD:` (T2-A-3) read the snapshot's only commit, which holds no answer. `CLAUDE.md`/`AGENTS.md` reached every run
through the system prompt; no run opened them with a tool.

## What the agents opened

| Doc | Read in runs | Why |
|---|---|---|
| docs/schedules.md | A 6/6, B 1/3 (T2) | to update it |
| docs/architecture.md, docs/memory.md | A 3/3 (T1), architecture also T2-A-2 | to update them |
| docs/decisions/0038 | A 3/3 (T2) | to update it |
| README.md, CHANGELOG.md | T2-A-2; README also T2-C-2 (absent) | lookup |
| CONTRIBUTING.md, docs/agents.md, protocol.md, models.md, operations.md, 43 other ADRs | **never** | |

No run read a doc to work out how to solve its task. Agents read docs to keep them current, and only when
AGENTS.md's "Changing X: update docs/Y" routing told them to.

## Where the text helped or hurt

- **Helped, but not on the score:** with the routing, the affected docs were updated in 6/6 runs. With the same
  domain docs but no routing (B), 1/6. With no docs (C), none. The score did not measure this (the judge saw
  non-Markdown diffs only). By rule 4, a failure seen in two or more runs becomes a check:
  `test/repo/docs-follow-code.test.ts`.
- **Hurt, slightly:** the full text cost about 12% more per run than the minimal root ($1.00 vs $0.89) and took
  about 21% more turns, mostly spent reading and editing docs.
- **Neutral:** the invariants and the map. Each invariant the tasks touched (persisted names, exactly-once
  delivery, replay safety) was already held by a test. 8 of the 9 T2 runs added a persisted name and registered it
  in `test/repo/persisted-names.test.ts`, in every condition, because the failing test told them to. The prose
  list in CONTRIBUTING.md was never opened.

## Limits

Two tasks, 3 replicates each, and a ceiling on the objective score: the tasks were specific enough that every
condition solved them. Text may matter more for vaguer tasks, or ones that cross an invariant no test holds.
The rule decides on measured value to an agent only.
