#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir "$1"
cp .nojekyll LICENSE NOTICE.md index.html site.css engine.mjs app.mjs geo.mjs model.mjs sheet.mjs view.mjs verify.mjs embudo.geojson "$1/"
