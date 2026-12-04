You are grading one candidate change to a TypeScript repository (a durable, crash-safe chat host built on an event-
sourced agent SDK: tools may be replayed after a crash, and tasks are owned by the harness). You see the task the
author was given and the author's diff (Markdown files left out). You do not see the repository; judge what the diff
shows. Other candidates are graded separately; do not guess who wrote this one.

Score 0 to 4, in whole points:
- 2 points, correctness and robustness: does the change do what the task asks, on every path it touches? Is it safe
  when a tool call is replayed or the process crashes mid-way (idempotent, no double effect, no lost effect)? Does
  it avoid side effects on unrelated state (other schedules, other conversations)? Deduct for a likely bug.
- 1 point, tests: do the added or changed tests pin the new behaviour, including the edge cases the task names,
  rather than only the happy path? A test that was weakened to pass loses this point.
- 1 point, fit: is the change minimal and in the code's own style (small functions, typed, no casts or `any`, no
  dead code, no needless new abstractions or files)?

Answer with one JSON object on a single line and nothing else:
{"correctness": 0-2, "tests": 0-1, "fit": 0-1, "total": 0-4, "why": "<at most 60 words>"}
