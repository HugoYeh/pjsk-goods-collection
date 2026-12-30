#!/usr/bin/env bash
# 產生要上線的資料夾：只複製網頁需要的檔案，並確認裡面沒有周邊圖。
# 用法：tools/build_site.sh <輸出資料夾（需為空）> [版本字串]
set -euo pipefail
cd "$(dirname "$0")/.."
out=$1; ver=${2:-dev}
mkdir -p "$out/css" "$out/js"
cp index.html manifest.webmanifest icon.png "$out/"
cp css/style.css "$out/css/"
cp js/engine.js js/library.js js/data.js js/store.js js/saleimg.js js/app.js "$out/js/"
sed "s/__BUILD__/$ver/" sw.js > "$out/sw.js"
extra=$(cd "$out" && find . -type f | sort | grep -vxE '\./(index\.html|manifest\.webmanifest|icon\.png|sw\.js|css/style\.css|js/(engine|library|data|store|saleimg|app)\.js)' || true)
if [ -n "$extra" ]; then echo "不該上線的檔案：$extra" >&2; exit 1; fi
if grep -rlE 'data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/]{40}' "$out"; then echo '檔案裡夾了圖片' >&2; exit 1; fi
echo "已產生 $out（版本 $ver）"
