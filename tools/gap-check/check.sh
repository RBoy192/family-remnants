#!/bin/sh
# Gap check: compares the tree layout of two copies of the page over 450 views.
# usage: tools/gap-check/check.sh OLD NEW
#   OLD and NEW are each either a one-file page (.html, an older page with its script inline) or a git ref / "work"
#   (the page built from page/ at that ref, or from the working tree). Example, before merging a layout change:
#     tools/gap-check/check.sh origin/main work
#   The checks use people ids from the real family tree. Keep that tree out of the repo and point GAP_DATA at its JSON
#   (the {"v":1,"people":[...]} block from the family-data script) to swap it into both pages.
set -e
H=$(cd "$(dirname "$0")" && pwd); T=$(mktemp -d)
mkdir -p "$T/a" "$T/b"
prep() { # $1 spec, $2 output dir
  case "$1" in
    *.html) python3 "$H/hook.py" "$1" "$2/index.html" ;;
    work) node "$H/page.mjs" "$2/index.html" ;;
    *) node "$H/page.mjs" "$2/index.html" "$1" ;;
  esac
  if [ -n "$GAP_DATA" ]; then python3 - "$2/index.html" "$GAP_DATA" <<'PY'
import re, sys
p, d = sys.argv[1], open(sys.argv[2]).read().strip()
h = open(p).read()
open(p, 'w').write(re.sub(r'(<script type="application/json" id="family-data">)[\s\S]*?(</script>)', lambda m: m.group(1) + d + m.group(2), h, 1))
PY
  fi
}
prep "$1" "$T/a"; prep "$2" "$T/b"
python3 "$H/cases.py" "$T/cases.json"
node "$H/run.js" "$T/a/index.html" "$T/cases.json" "$T/a.json" & node "$H/run.js" "$T/b/index.html" "$T/cases.json" "$T/b.json"; wait
python3 "$H/compare.py" "$T/a.json" "$T/b.json"
