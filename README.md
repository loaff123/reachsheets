# ReachSheets

[Explore the atlas · 在线体验](https://loaff123.github.io/reachsheets/)

A 41.96 km stretch of the Rio Grande fits on nine overlapping A4 sheets at 1:20,000. Always taking the longest reach that fits gives nine too. The difference is how often and how far you need to rotate the paper. The sum of angle changes drops from 225° to 50° on the supplied line.

ReachSheets lays out an ordered strip atlas for people preparing field diagrams or GIS page indexes. It minimises the sheet count first and total rotation second, on a finite grid of positions and angles. The built-in example uses [USGS flowlines](NOTICE.md). The software runs locally with no runtime packages, tile server or API key.

## Try the river

Run `node cli.mjs` from this directory with Node 22.12+ to reproduce the offline example.

```text
Rio Grande near Embudo · USGS | 41.96 km | 586 stations
north | 15 sheets | 0 degrees
greedy | 9 sheets | 225 degrees
optimal | 9 sheets | 50 degrees
Verified buffered coverage and handoffs
```

For the interactive version, serve this folder with `python3 -m http.server 8000 --bind 127.0.0.1` and open [the planner](http://127.0.0.1:8000/). Select a frame or focus the index and use ←, →, Home and End. The first sheet ends at about 4.93 km. To keep a study reach together, press **Add zone** with the preset 4–6 km interval. The break moves, the count stays at nine and the turn rises to 90°. North-up becomes infeasible. **Reset** restores the river and all defaults.

- **Print atlas** produces one diagram per sheet. Use A4 landscape at actual size with no headers. Verify the 240 × 150 mm inner frame with a ruler. The grid rotates with the paper. A and B mark the assigned part, dashed extensions show overlap and a pale band marks clearance.
- **GeoJSON** exports WGS84 frame polygons. Load them alongside the line in a GIS, sort by `page` and inspect `from_m` and `to_m` (assigned interval), `start_m` and `end_m` (extended interval) and `shared_prev_m`. The printed rightward direction `right_deg` runs counterclockwise from east. Check your GIS rotation convention.
- **SVG** saves the current sheet. **JSON** records settings, projection origin, zero-based station indices and metre coordinates for page centres. Keep the original line for reproduction. Files stay in the browser during processing. Refresh clears edits. Exports contain locations.

## Use another line

Open one WGS84 GeoJSON LineString or single Feature with that geometry, in longitude, latitude order. Elevations and properties are ignored. Use UTF-8 files up to 2 MiB. Remove consecutive duplicates. A valid two-point example is `{"type":"LineString","coordinates":[[144.95,-37.81],[144.96,-37.81]]}`.

```sh
printf '%s\n' '{"zones":[[4000,6000]]}' > settings.json
node cli.mjs --demo embudo.geojson settings.json
node cli.mjs --geo embudo.geojson settings.json > frames.geojson
node cli.mjs --json embudo.geojson settings.json > plan.json
node cli.mjs --svg embudo.geojson settings.json 2 > sheet-2.svg
```

The optional settings object merges with these defaults.

```json
{"scale":20000,"buffer":250,"overlap":600,"step":5,"spacing":100,"zones":[]}
```

Scale is a denominator from 1,000 to 100,000. Buffer is a radius and overlap is the minimum shared distance along the line, both in metres. Step is a positive integer divisor of 180 in degrees. Use 180 for north up. Maximum station spacing is an integer from 10 to 1,000 metres. Zones are up to 100 closed distance intervals in metres from the start (kilometres in the form). Only interior breaks are forbidden. Infeasibility gives a null JSON solution. Polygon and SVG exports require a solution. Invalid inputs and resource limits give a nonzero CLI exit.

Distances are approximate in a local projection. Input latitude is limited to ±65°, with an 80 km bounding diagonal and a safety margin at the date line. The optimiser caps work at 30,000 stations and 1.8 million station-angle pairs. This is a planning diagram without terrain or a basemap. Do not use it for navigation or surveying. See [methods, tests and limits](REPORT.md).

## Reproduce

```sh
sh tests/run.sh
# Optional browser and PDF audit on Linux with Chromium, pdfinfo and pdftoppm
npm ci --ignore-scripts
BROWSER_TESTS=1 sh tests/run.sh
# Copy the static site into a new folder
sh tests/static.sh preview-site
```

The core tests use Node and Python 3.12 standard libraries. Set `PYTHON` or `CHROMIUM` for different executable paths. Browser evidence goes to `preview/` by default. See [acceptance criteria](ACCEPTANCE.md), [measurements](results.json) and [reference checks](reference.json). Code is [MIT licensed](LICENSE). See [data terms](NOTICE.md) for the sample.

---

## 简体中文

里奥格兰德河这段 41.96 公里的河道，按 1:20,000 分幅，固定北向需要 15 页。允许旋转后，最远优先和全局优化都只需 9 页。两者的相邻页累计转角分别为 225° 和 50°。

在项目目录运行 `node cli.mjs` 即可离线复现。用 `python3 -m http.server 8000 --bind 127.0.0.1` 启动后，在浏览器打开 [本地页面](http://127.0.0.1:8000/)，点击“简中”。选图框或用左右方向键换页。首个换页点约为 4.93 公里。保留表单默认的 4 至 6 公里并点击“添加区段”，就能把这个区段留在同一页。页数仍为 9，累计转角增至 90°，固定北向无解。

可导入单条 WGS84 GeoJSON LineString 或含该线的 Feature，经度在前，文件上限 2 MiB。浏览器在本机计算，刷新会清空更改。导出图框、分幅明细和单页 SVG 均包含位置信息。命令行设置中的距离单位是米，网页的禁换页区间用公里。打印请用 A4 横向、原尺寸，关闭页眉页脚，核对内框为 240 × 150 毫米。

算法仅保证给定站点和角度网格内的最优性。采用局部投影，距离为近似值，纬度限 ±65°，外接矩形对角线不超过 80 公里，避开日期变更线。示意图无底图，不能用于导航或测量。运行 `sh tests/run.sh` 复测核心算法，浏览器和打印测试见上文。代码采用 MIT 许可，样例为 [USGS 公开数据](NOTICE.md)。
