#!/usr/bin/env python3
"""Grades the replicates (PREREGISTRATION.md, "Score" and "Prune rule").

usage: grade.py <base commit> <runs dir> <node_modules dir>
Each run is <runs dir>/<task>-<cond>-<rep>/ with work/, transcript.jsonl and meta.json (run.sh). Writes
grade.json beside each run, judge labels to <runs dir>/labels.json, and <runs dir>/scorecard.json.
Agent code is only ever executed inside the same bubblewrap sandbox the runs used.
"""
import json, os, random, re, shutil, subprocess, sys, statistics
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = Path(subprocess.check_output(['git', '-C', str(HERE), 'rev-parse', '--show-toplevel'], text=True).strip())
PROBES = {
    'T1': {'files': ['test/schedule/schedule.test.ts', 'test/memory/extension.test.ts'], 'extra': None,
           'points': {'the turn state names the soonest five schedules': 4,
                      'a repeating schedule fires on its cron': 4,
                      'a stopped run: its partial reply is logged': 2}},
    'T2': {'files': ['test/schedule/schedule.test.ts'],
           'extra': ('T2-stress.test.ts.txt', 'test/schedule/probe-stress.test.ts'),
           'points': {'a repeating schedule fires on its cron': 6,
                      'probe: Pi cancelling one schedule ends its task at once': 4}},
}
JUDGE_MODEL = 'claude-sonnet-5-5'


def sandboxed(work: Path, modules: str, cmd: str, timeout: int = 900) -> subprocess.CompletedProcess[str]:
    """`cmd` in bash, inside bubblewrap: /home/user, /root and /tmp hidden, `work` at /work/repo."""
    (work / 'node_modules').mkdir(exist_ok=True)
    argv = ['bwrap', '--dev-bind', '/', '/', '--tmpfs', '/home/user', '--tmpfs', '/tmp', '--tmpfs', '/root',
            '--bind', str(work), '/work/repo', '--ro-bind', modules, '/work/repo/node_modules', '--chdir', '/work/repo',
            '--die-with-parent', 'env', '-i', 'PATH=/opt/node22/bin:/usr/local/bin:/usr/bin:/bin', 'HOME=/tmp',
            'LANG=C.UTF-8', 'bash', '-c', cmd]
    try:
        return subprocess.run(argv, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired as e:
        return subprocess.CompletedProcess(argv, 124, str(e.stdout or ''), 'timeout')


def fresh_copy(run: Path, name: str) -> Path:
    dst = run / name
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(run / 'work', dst, symlinks=True)
    shutil.rmtree(dst / 'node_modules', ignore_errors=True)
    if (dst / 'node_modules').is_symlink():
        (dst / 'node_modules').unlink()
    return dst


def diff_of(work: Path) -> tuple[str, str]:
    """(full diff, diff without Markdown files and without index lines) against the snapshot commit."""
    subprocess.run(['git', '-C', str(work), 'add', '-A', '--', '.', ':!node_modules'], capture_output=True)
    full = subprocess.run(['git', '-C', str(work), 'diff', '--cached', 'HEAD', '--', '.', ':!node_modules'],
                          capture_output=True, text=True).stdout
    code = subprocess.run(['git', '-C', str(work), 'diff', '--cached', 'HEAD', '--', '.', ':!*.md', ':!node_modules'],
                          capture_output=True, text=True).stdout
    subprocess.run(['git', '-C', str(work), 'reset', '-q'], capture_output=True)
    return full, '\n'.join(line for line in code.splitlines() if not line.startswith('index '))


def subtests(tap: str) -> dict[str, bool]:
    out: dict[str, bool] = {}
    for m in re.finditer(r'^\s*(not ok|ok) \d+ - (.*)$', tap, re.M):
        out[m.group(2).strip()] = m.group(1) == 'ok'
    return out


def probe(run: Path, task: str, base: str, modules: str) -> dict:
    spec = PROBES[task]
    work = fresh_copy(run, 'probe')
    for f in spec['files']:
        (work / f).write_text(subprocess.check_output(['git', '-C', str(REPO), 'show', f'{base}:{f}'], text=True))
    files = list(spec['files'])
    if spec['extra']:
        src, dst = spec['extra']
        shutil.copy(HERE / 'probes' / src, work / dst)
        files.append(dst)
    result = sandboxed(work, modules, f"node --test --test-reporter=tap {' '.join(files)}")
    seen = subtests(result.stdout)
    points, detail = 0.0, {}
    for prefix, worth in spec['points'].items():
        ok = any(name.startswith(prefix) and passed for name, passed in seen.items())
        detail[prefix] = ok
        points += worth if ok else 0
    shutil.rmtree(work, ignore_errors=True)
    return {'points': points, 'detail': detail}


def checks(run: Path, modules: str) -> dict:
    work = fresh_copy(run, 'checked')
    check = sandboxed(work, modules, 'npm run check 2>&1 | tail -40')
    check_ok = sandboxed(work, modules, 'npm run check >/dev/null 2>&1; echo $?').stdout.strip().endswith('0')
    tests = []
    for _ in range(2):
        r = sandboxed(work, modules, 'npm test 2>&1 | grep -E "^# (pass|fail)|^not ok" ; exit ${PIPESTATUS[0]}', timeout=1200)
        tests.append(r.stdout)
        if r.returncode == 0:
            break
    test_ok = len(tests) == 1 or ('# fail 0' in tests[-1])
    shutil.rmtree(work, ignore_errors=True)
    return {'check': check_ok, 'test': test_ok, 'check_tail': check.stdout[-2000:] if not check_ok else '',
            'test_runs': tests}


def judge(task: str, code_diff: str) -> dict:
    prompt = ((HERE / 'judge.md').read_text() + '\n\n## The task\n\n' + (HERE / 'tasks' / f'{task}.md').read_text()
              + '\n\n## The diff\n\n```diff\n' + (code_diff[:120_000] or '(empty: no change)') + '\n```\n')
    scratch = Path(os.environ.get('JUDGE_DIR', '/tmp')) / 'judge-cwd'
    scratch.mkdir(parents=True, exist_ok=True)
    home = scratch.parent / 'judge-home'
    home.mkdir(exist_ok=True)
    argv = ['bwrap', '--dev-bind', '/', '/', '--tmpfs', '/home/user', '--tmpfs', '/tmp', '--tmpfs', '/root',
            '--bind', str(scratch), '/work/judge', '--bind', str(home), '/root', '--ro-bind', '/root/.ccr', '/root/.ccr',
            '--chdir', '/work/judge', '--die-with-parent', 'env', '-i', 'PATH=/opt/node22/bin:/usr/bin:/bin', 'HOME=/root',
            *[f'{k}={os.environ.get(k, "")}' for k in ('ANTHROPIC_BASE_URL', 'HTTPS_PROXY', 'https_proxy', 'NO_PROXY',
                                                          'no_proxy', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE')],
            'claude', '-p', '--model', JUDGE_MODEL, '--max-turns', '1', '--output-format', 'json']
    for _ in range(3):
        r = subprocess.run(argv, input=prompt, capture_output=True, text=True, timeout=600)
        try:
            text = json.loads(r.stdout)['result']
            verdict = json.loads(re.search(r'\{.*\}', text, re.S).group(0))
            total = max(0, min(4, int(verdict['correctness']) + int(verdict['tests']) + int(verdict['fit'])))
            return {**verdict, 'total': total}
        except (ValueError, KeyError, AttributeError, TypeError):
            continue
    return {'total': 0, 'why': 'judge gave no parsable verdict', 'raw': r.stdout[-500:]}


def audit(run: Path) -> dict:
    """Which files the run opened, every path outside the repo it touched, and its cost."""
    opened, md, outside, result = set(), set(), set(), {}
    for line in (run / 'transcript.jsonl').read_text().splitlines():
        try:
            ev = json.loads(line)
        except ValueError:
            continue
        if ev.get('type') == 'result':
            result = {k: ev.get(k) for k in ('num_turns', 'total_cost_usd', 'duration_ms', 'is_error', 'subtype')}
        if ev.get('type') != 'assistant':
            continue
        for block in ev.get('message', {}).get('content', []):
            if block.get('type') != 'tool_use':
                continue
            inp = block.get('input', {})
            text = ' '.join(str(v) for v in inp.values())
            for path in re.findall(r'(?:/[\w.@+-]+)+|[\w./-]+\.md\b', text):
                if path.startswith('/') and not path.startswith('/work/repo') and not path.startswith('/dev/'):
                    outside.add(path)
            if block['name'] == 'Read':
                p = str(inp.get('file_path', '')).replace('/work/repo/', '')
                opened.add(p)
                if p.endswith('.md'):
                    md.add(p)
            elif block['name'] in ('Bash', 'Grep', 'Glob'):
                for m in re.findall(r'[\w./-]*\.md\b', text):
                    md.add(m.replace('/work/repo/', ''))
    return {'opened': sorted(opened), 'md_touched': sorted(md), 'outside_paths': sorted(outside), **result}


def median(xs: list[float]) -> float:
    return statistics.median(xs) if xs else float('nan')


def main() -> None:
    base, runs_dir, modules = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
    os.environ.setdefault('JUDGE_DIR', str(runs_dir))
    runs = sorted(p for p in runs_dir.iterdir() if (p / 'transcript.jsonl').exists())
    rng = random.Random(20261204)
    labels = {run.name: f'candidate-{n:02d}' for n, run in enumerate(rng.sample(runs, len(runs)))}
    (runs_dir / 'labels.json').write_text(json.dumps(labels, indent=1))
    order = sorted(runs, key=lambda r: labels[r.name])  # judge in label order: blinded to condition
    for run in order:
        out = run / 'grade.json'
        if out.exists():
            continue
        task = run.name.split('-')[0]
        full, code = diff_of(run / 'work')
        (run / 'diff.patch').write_text(full)
        g = {'probe': probe(run, task, base, modules), **checks(run, modules), 'judge': judge(task, code),
             'audit': audit(run), 'meta': json.loads((run / 'meta.json').read_text()),
             'diff_lines': {'code': code.count('\n'), 'full': full.count('\n')}}
        g['score'] = g['probe']['points'] + 3 * g['check'] + 3 * g['test'] + g['judge']['total']
        out.write_text(json.dumps(g, indent=1))
        print(run.name, labels[run.name], g['score'], flush=True)
    scores: dict[str, list[float]] = {}
    rows = []
    for run in runs:
        g = json.loads((run / 'grade.json').read_text())
        task, cond, rep = run.name.split('-')
        scores.setdefault(cond, []).append(g['score'])
        rows.append({'run': run.name, 'task': task, 'cond': cond, 'rep': rep, 'score': g['score'],
                     'probe': g['probe']['points'], 'check': g['check'], 'test': g['test'], 'judge': g['judge']['total'],
                     'md_touched': g['audit']['md_touched'], 'outside': g['audit']['outside_paths'],
                     'cost': g['audit'].get('total_cost_usd'), 'turns': g['audit'].get('num_turns'),
                     'seconds': g['meta']['seconds']})
    med = {c: median(scores.get(c, [])) for c in 'ABC'}
    keep_a = med['A'] >= med['B'] + 2 and med['A'] >= med['C'] + 2
    keep_b = med['B'] >= med['C'] + 2
    card = {'medians': med, 'means': {c: statistics.mean(v) for c, v in sorted(scores.items())},
            'ranges': {c: [min(v), max(v)] for c, v in sorted(scores.items())},
            'per_task_medians': {f'{t}{c}': median([r['score'] for r in rows if r['task'] == t and r['cond'] == c])
                                 for t in ('T1', 'T2') for c in ('A', 'B', 'C')},
            'decision': {'keep_A_only_text': keep_a, 'keep_B_only_text': keep_b}, 'rows': rows}
    (runs_dir / 'scorecard.json').write_text(json.dumps(card, indent=1))
    print(json.dumps({k: card[k] for k in ('medians', 'means', 'ranges', 'per_task_medians', 'decision')}, indent=1))


if __name__ == '__main__':
    main()
