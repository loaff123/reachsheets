"""Exhaustive transition oracle and independent geometry checks, using only Python's standard library."""
from cmath import rect
from collections import Counter
from copy import deepcopy
import json
from math import cos, hypot, isfinite, radians, sin
from pathlib import Path
from random import Random
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SEED = 610392
COUNT = 540
EPS = 1e-7
BRIDGE = """
import fs from 'node:fs'
import {solve} from './engine.mjs'
for (const [index,[points,options]] of JSON.parse(fs.readFileSync(0,'utf8')).entries()) {
  try {console.log(JSON.stringify(solve(points,options)))}
  catch (e) {throw new Error('Case '+index+' '+e.message)}
}
"""


def case(points, w, h, step=90, buffer=1, overlap=0, zones=()):
    return points, dict(width=w, height=h, step=step, buffer=buffer, overlap=overlap, zones=zones)


def fixed():
    """Known optima in pages and degrees, or no valid chain."""
    yield case([(0, 0), (10, 0)], 12, 4), (1, 0)
    yield case([(0, 0), (10 + EPS / 2, 0)], 12, 4), (1, 0)
    yield case([(0, 0), (10 + 2 * EPS, 0)], 12, 4), None
    yield case([(0, 0), (15, 15)], 24, 4), None
    yield case([(0, 0), (15, 15)], 24, 4, 45), (1, 0)
    yield case([(0, 0), (8, 0), (8, 8)], 10, 4), (2, 90)
    yield case([(0, 0), (8, 0), (8, 8)], 10, 4, 180), None
    yield case([(0, 0), (8, 0), (8, 8), (0, 8), (0, 0)], 10, 4), (4, 270)
    # Adjacent axes at 0 and 150 degrees are only 30 degrees apart.
    yield case([(0, 0), (100, 0), (186.60254, -50)], 102, 4, 30), (2, 30)
    yield case([(0, 0), (10, 0), (20, 0)], 12, 4, zones=[[9, 10]]), None
    yield case([(0, 0), (10, 0), (20, 0)], 12, 4, zones=[[10, 11]]), None
    yield case([(0, 0), (10, 0)], 12, 4, overlap=30, zones=[[0, 20]]), (1, 0)
    straight = [(i, 0) for i in range(0, 21, 5)]
    # A 6 m overlap snaps out to 10 m on the 5 m station grid.
    yield case(straight, 17, 4, overlap=6), (2, 0)
    yield case(straight, 16, 4, overlap=6), None
    yield case(straight, 17, 4, overlap=10), (2, 0)
    yield case([(0, 0), (5, 5), (5, 13)], 11, 7), (2, 0)
    yield case([(-1, -1), (0, 0), (1, -1)], 10, 10, 1), (1, 0)


    yield case([(x, 0) for x in (0, .1, .3, .5, .6)], 2.5, 4, 180, overlap=.4), (2, 0)


def generated():
    rng = Random(SEED)
    for k in range(COUNT):
        mode = k % 6
        length = rng.randint(4, 14)
        points = [(rng.randint(-500, 500), rng.randint(-500, 500))]
        direction = rng.random() * 360
        for j in range(1, length):
            if mode == 2 and j == length - 1 and points[-1] != points[0]:
                points.append(points[0])
            elif mode == 3 and j > 1 and rng.random() < .35:
                points.append(points[-2])
            else:
                if mode == 0:
                    direction += rng.uniform(-9, 9)
                elif mode == 1:
                    direction += rng.choice([0, 0, 90, -90])
                else:
                    direction += rng.uniform(-115, 115)
                angle = radians(direction)
                dist = rng.uniform(4, 24)
                x, y = points[-1]
                points.append((x + dist * cos(angle), y + dist * sin(angle)))
        w = rng.randint(22, 85)
        h = rng.randint(8, min(42, w))
        step = rng.choice([5, 10, 15, 20, 30, 45, 60, 90, 180])
        overlap = 0 if mode < 3 else rng.choice([1, 3, 7, 13, 27, 41])
        zones = []
        if mode in (1, 4, 5):
            start = rng.randint(1, 12 * length)
            zones.append([start, start + rng.randint(1, 30)])
        yield case(points, w, h, step, rng.randint(0, min(3, (h - 1) // 2)), overlap, zones)


def stations(points):
    s = [0.0]
    for (x, y), (u, v) in zip(points, points[1:]):
        s.append(s[-1] + hypot(u - x, v - y))
    return s


def reference(points, opt):
    """Enumerate every permitted pair of endpoints, new axis and previous axis."""
    s = stations(points)
    half = max(0, opt['overlap'] / 2 - 1e-8)
    n = len(s) - 1
    cuts = [0]
    for i in range(1, n):
        if s[i] >= half and s[-1] - s[i] >= half and all(
                not lo <= s[i] <= hi for lo, hi in opt['zones']):
            cuts.append(i)
    cuts.append(n)
    # Test every chord in the expanded interval against each rectangle's
    # side limits. Bounding every projected pair is equivalent to existence
    # of a translate of that rectangle enclosing the buffered polyline.
    w = opt['width'] - 2 * opt['buffer'] + EPS
    h = opt['height'] - 2 * opt['buffer'] + EPS
    pts = [complex(*p) for p in points]
    axes = {a: rect(1, -radians(a)) for a in range(0, 180, opt['step'])}
    best = {i: {} for i in cuts}
    best[0][None] = (0, 0)
    transitions = 0
    for k, j in enumerate(cuts[1:], start=1):
        right = n if j == n else next(r for r in range(j, n + 1) if s[r] >= s[j] + half)
        for i in cuts[:k]:
            if not best[i]:
                continue
            left = 0 if i == 0 else next(t for t in range(i, -1, -1) if s[t] <= s[i] - half)
            chords = [pts[r] - pts[q] for r in range(left + 1, right + 1) for q in range(left, r)]
            for a, rotation in axes.items():
                if any(abs(v.real) > w or abs(v.imag) > h for v in (z * rotation for z in chords)):
                    continue
                for prev, (pages, turn) in best[i].items():
                    transitions += 1
                    add = 0 if prev is None else abs((a - prev + 90) % 180 - 90)
                    candidate = pages + 1, turn + add
                    if a not in best[j] or candidate < best[j][a]:
                        best[j][a] = candidate
    return min(best[n].values(), default=None), transitions


def require(ok, reason):
    if not ok:
        raise AssertionError(reason)


def validate(points, opt, result, target):
    require((result is None) == (target is None), 'status')
    if result is None:
        return
    s = stations(points)
    pages = result['pages']
    prev = None
    turn = end = 0
    half = max(0, opt['overlap'] / 2 - 1e-8)
    for page in pages:
        i, j, a = page['i'], page['j'], page['angle']
        l, r = page['left'], page['right']
        require(all(type(x) is int for x in [i, j, l, r, a]), 'integer')
        require(i == end and i < j < len(s), 'chain')
        require(a in range(0, 180, opt['step']), 'heading')
        require(0 <= l <= i and j <= r < len(s), 'bounds')
        if prev is not None:
            require(not any(lo <= s[i] <= hi for lo, hi in opt['zones']), 'zone')
            require(s[l] <= s[i] - half < s[l+1], 'left')
            require(s[prev['right']] - s[l] >= opt['overlap'] - 1e-6, 'overlap')
            delta = abs(a - prev['angle'])
            turn += min(delta, 180 - delta)
        if j < len(s) - 1:
            require(s[r-1] < s[j] + half <= s[r], 'right')
        cx, cy = page['center']
        require(isfinite(cx) and isfinite(cy), 'center')
        # Rectangles are convex. Containing the clearance disk around each
        # vertex also contains their swept disks along every straight edge.
        u, v = cos(radians(a)), sin(radians(a))
        for x, y in points[l:r+1]:
            dx = abs((x-cx)*u + (y-cy)*v) + opt['buffer']
            dy = abs((y-cy)*u - (x-cx)*v) + opt['buffer']
            require(dx <= opt['width']/2 + EPS and dy <= opt['height']/2 + EPS, 'coverage')
        end, prev = j, page
    require(end == len(s) - 1, 'end')
    require(turn == result['turn'], 'turn')
    require((len(pages), turn) == target, 'optimality')


def negative_controls(model, result, target):
    tests = [
        ('turn', None, 'turn', 1),
        ('heading', 0, 'angle', 91),
        ('chain', 1, 'i', 1),
        ('left', 1, 'left', 2),
        ('right', 0, 'right', 2),
        ('coverage', 0, 'center', [50, 1]),
        ('center', 0, 'center', [float('nan'), 0]),
    ]
    for expected, index, key, bad in tests:
        mutated = deepcopy(result)
        obj = mutated if index is None else mutated['pages'][index]
        obj[key] = bad
        try:
            validate(*model, mutated, target)
        except AssertionError as err:
            require(str(err) == expected, f'unexpected failure of {expected}: {err}')
        else:
            raise AssertionError(f'undetected {expected} corruption')
    return len(tests)


def main():
    fixtures = list(fixed())
    models = [q for q, _ in fixtures] + list(generated())
    proc = subprocess.run(['node', '--input-type=module', '-e', BRIDGE], cwd=ROOT,
                          input=json.dumps(models), text=True, stdout=subprocess.PIPE, check=True)
    counts = Counter()
    for i, (model, line) in enumerate(zip(models, proc.stdout.splitlines(), strict=True)):
        answer = json.loads(line)
        try:
            expected, transitions = reference(*model)
            if i < len(fixtures):
                require(expected == fixtures[i][1], 'analytic')
            validate(*model, answer, expected)
            if i == 12:
                counts['corruptions_rejected'] = negative_controls(model, answer, expected)
            counts['transitions'] += transitions
            counts['feasible' if expected else 'impossible'] += 1
            if expected:
                counts['pages_checked'] += len(answer['pages'])
                counts['nonzero_turn'] += bool(expected[1])
        except Exception as err:
            raise AssertionError((i, model, answer)) from err
    print(json.dumps(dict(seed=SEED, random=COUNT, analytic=len(fixtures), **counts)))


if __name__ == '__main__':
    main()
