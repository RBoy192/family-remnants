#!/bin/sh
# Gap check: compares the tree layout of two copies of the page over 450 views.
# usage: tools/gap-check/check.sh OLD.html NEW.html     (e.g. git show origin/main:family/index.html > /tmp/old.html)
set -e
H=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d)
mkdir -p "$T/a" "$T/b"
python3 "$H/hook.py" "$1" "$T/a/index.html"; python3 "$H/hook.py" "$2" "$T/b/index.html"
python3 "$H/cases.py" "$T/cases.json"
node "$H/run.js" "$T/a/index.html" "$T/cases.json" "$T/a.json" & node "$H/run.js" "$T/b/index.html" "$T/cases.json" "$T/b.json"; wait
python3 "$H/compare.py" "$T/a.json" "$T/b.json"
