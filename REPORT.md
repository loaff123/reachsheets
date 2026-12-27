# Planning a strip atlas with fewer rotations

## Use and scope

The [ArcGIS Pro strip map workflow](https://pro.arcgis.com/en/pro-app/2.8/tool-reference/cartography/strip-map-index-features.htm) documents the use of overlapping, rotated rectangles for map series. Consider a river survey group that wants to keep a study reach intact across a print run. How many sheets does this require, and how much page rotation can be avoided at that count? ReachSheets makes this question reproducible offline with a finite optimisation model, a counterexample and an export that can be checked independently. The use case is inferred. There was no user study or speed comparison with commercial GIS software.

The [USGS Network Linked Data Index](https://waterdata.usgs.gov/blog/nldi-intro/) supplies the field geometry. The [source query and rights](NOTICE.md) cover whole reaches. The included line has 334 vertices and its SHA-256 is `59f30c1f8cbd3d8a9182e7c94fff6953a284cb0e5cf27c0b1caa090d57badffc`. To check the upstream data separately, run the command below in Bash. Changes to the service or dataset can break the comparison. All tests use the included snapshot.

```sh
curl -fsSL 'https://api.water.usgs.gov/nldi/linked-data/nwissite/USGS-08279500/navigation/UM/flowlines?distance=40' | node tests/source.mjs | cmp - embudo.geojson
```

## Model and implementation

1. **Positions.** `model.mjs` takes the centre of the longitude/latitude bounds as the origin. For angular offsets in radians use x = R cos(latitude of origin) Δlongitude and y = R Δlatitude with R = 6,371,008.8 m. Split each straight segment of length D into ceil(D / spacing) equal parts. Every input vertex remains. Distances are cumulative projected lengths.
2. **Handoffs.** The ends are compulsory. Interior breaks must lie outside all closed exclusion intervals and have at least half the target overlap available on each side. For a page assigned stations i through j, extend each internal end by half the requested overlap along the line, rounding out to the next station. Allow 10⁻⁸ m at the threshold for floating point roundoff. A single page needs no overlap. Short core sections are allowed.
3. **Coverage.** For a candidate axis, compute the spans on that axis and its perpendicular. Each span plus twice the buffer radius must fit its frame dimension within 10⁻⁷ m. Centring on the two midranges gives a feasible translation. Necessity follows by projection of each disk. Sufficiency follows because the rectangle is convex and the swept disk along a straight segment is the convex hull of its two endpoint disks. This covers all intervening positions. The guarantee uses the projected polyline, without smoothing or simplification.
4. **Reach.** In `engine.mjs`, for each heading and allowed start i, feasible ends form a prefix of later breaks. Removing an earlier start never reduces the farthest feasible end. Four monotone queues track extrema as both ends advance. Each projected point enters each queue at most once.
5. **Choice.** Let F(i,a) be the remaining cost when arriving with axis a. Set F(last,a) to zero. For every outgoing axis b compute one sheet plus the minimum F(j,b) over feasible ends j. Then minimise this quantity plus the shorter angular distance from a to b modulo 180°. Omit the first turn. The recurrence is exhaustive because after a handoff only its location and the previous axis affect the suffix. A weight of 90L+1 for a page dominates every total angle difference for L legal positions. Scores fit in exact JavaScript integers.
6. **Speed.** Process starts backwards. For each b, both bounds of the candidate interval decrease. Drop expired indices and append the newly admitted end, discarding larger costs that expire sooner. Two sweeps each way around the axis ring propagate minimum costs with one step of angle per edge. Record the winning axis and end for reconstruction. With N stations, H axes, Z zones and V visits to extended page stations, time is O(NH + NZ + V) and solver workspace is O(NH) plus the input. The scan baseline explicitly enumerates ends using the same reach table and turn transform.
7. **Checks and output.** `verify.mjs` walks the chain and recomputes projections relative to each reported centre, distances, turn cost and handoffs. This validates feasibility. Optimality is tested separately. `geo.mjs` chooses a first rightward direction along travel where possible, then the closest lift of each axis. Fixed north-up stays at zero. `sheet.mjs` uses this orientation for the diagram and north arrow. `view.mjs` and `app.mjs` share the CLI model.

## Evidence

[Acceptance protocol](ACCEPTANCE.md) · [Raw timings and ablations](results.json) · [Independent checks](reference.json)

**Real line.** With 100 m maximum spacing, 250 m radius, at least 600 m shared length, a 5° grid and no exclusions, entries give pages / cumulative degrees. Fixed north-up has one available axis. Its zero rotation is useful when orientation matters more than sheet count.

| Scale | Optimised | Farthest first | North up |
|---|---:|---:|---:|
| 1:10,000 | 27 / 120 | 27 / 585 | 63 / 0 |
| 1:15,000 | 14 / 25 | 14 / 275 | 23 / 0 |
| 1:20,000 | 9 / 50 | 9 / 225 | 15 / 0 |
| 1:25,000 | 7 / 15 | 7 / 115 | 11 / 0 |
| 1:30,000 | 6 / 0 | 6 / 115 | 9 / 0 |
| 1:40,000 | 4 / 5 | 4 / 50 | 6 / 0 |

At 1:20,000 the frame covers 4,800 × 3,000 projected metres. Adjacent pages share 620.79–701.80 m. At the same spacing a 1° grid reduces the turn to 40°. Keeping 5° and increasing spacing to 250 m gives 105°. Both still need nine pages. Changing spacing can replace interpolated stations, so grids need not be nested.

**Why greedy ties on pages.** By monotonic reach, taking the farthest possible break reaches at least as far after each page as any alternative. Breaking ties by the smallest immediate turn can still be costly. Take (0,0), (3,4), (8,0), (3,10), a 14 × 8 frame, radius 1, zero overlap and a 90° step. Greedy goes horizontally to the third point, then vertically to the last. Breaking at the second point allows two vertical sheets and no turn. Both need two pages.

**Independent reference.** Python evaluates all permitted transitions on small inputs by bounding every projected chord, explicitly comparing previous and new axes. Seed 610392 gave 540 generated instances, supplemented by 18 analytic cases. Across 770,621 counted transitions there were 305 feasible and 253 impossible cases. Both objectives and feasibility matched in all 558. The checker inspected 719 pages. Seven deliberately corrupt answers were rejected in Python and six mutations in JavaScript. Tests include loops, reversals, closed interval endpoints, angular wrap and a decimal case where subtracting 0.2 from 0.3 can move a break by one station without tolerance.

**CPU.** On Linux x64, Node 24.22.3, a single JS solver thread ran 24 generated routes of 600 stations each (seed 10781), with identical inputs and settings per method. After one warmup case per method, five batches rotated the order. Median batch times were 70.00 ms for the optimiser, 124.48 ms for end scanning and 42.55 ms for greedy. Timings exclude verification here. All scan plans matched exactly. All 24 greedy counts tied, with 20 strict turn improvements and four ties. Greedy was faster. Timing varies with host load.

The separate 20,000-station, 36-axis stress case took 162.25 ms including verification, with a process high-water mark of 90,420 KiB including earlier trials. It gave 398 pages and 8,305°. This tests the optimiser, without browser rendering. The scan baseline is capped at 60 million potential start/end/heading combinations and was excluded from this stress case.

**Browser and print.** Tests used Chromium 156 on Linux at 1280 × 940 and an emulated 390 × 844 touch viewport under /reachsheets/. They exercise both languages, keyboard navigation, local file handling, infeasibility, downloads, polygon half-planes, reload, resource errors and selected axe rules (WCAG 2 A/AA and 2.1 AA tags). Poppler 26.05.0 rasterised nine Chromium A4 pages at 4 px/mm. Each border measured 240.25 × 150 mm within a 0.5 mm tolerance. Physical printers, other engines and assistive technology were not tested.

## Boundaries

- A discrete optimum may miss better continuous placements. The first angle is free. The objective measures angular travel, without penalties for labels, direction reversals or varying section lengths. Nearby or coincident points can crowd labels. Check the schedule and coordinates.
- Projection distortion and the quality of the original line limit ground accuracy. The clearance is a geometric radius in the model. No hydrological width, safety margin or field suitability has been inferred.
- The solver stops after 3 million point visits when constructing a solution. Heavy overlap can reach this cap even for a valid input. The web app limits plans to 1,500 sheets and batch printing to 150 sheets and 160,000 visits. A work-limit error leaves the last valid plan in place. A proven infeasible grid disables exports.
- Dev dependencies are locked in package-lock.json. Playwright uses Apache-2.0, axe-core uses MPL-2.0 and the optional macOS fsevents package uses MIT. The static build contains no third-party runtime libraries. Node, Python, Chromium and Poppler are external tools.
