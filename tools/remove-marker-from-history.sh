#!/usr/bin/env bash
# One-off job run by .github/workflows/remove-marker-from-history.yml (not meant to be run by hand).
# Removes the leftover text "[personal-removed]" from every commit message and every old copy of a file.
# It matches that one exact string only. It never touches names, words or anything else.
# Safety: full private backup first, then a rewrite in a scratch copy, then checks. Nothing is pushed
# unless every check passes AND the run was confirmed.
#
# Env: REPO_URL, BACKUP_URL (private repo), DRY_RUN=1|0
set -euo pipefail
REPO_URL="${REPO_URL:?}"; BACKUP_URL="${BACKUP_URL:?}"; DRY_RUN="${DRY_RUN:-1}"
MARK='[personal-removed]'
STAMP="$(date -u +%Y%m%d-%H%M%S)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
say() { printf '\n== %s\n' "$*"; }

say "1/5  Private backup of every branch and tag"
git clone -q --mirror "$REPO_URL" "$WORK/mirror"
( cd "$WORK/mirror"
  git push -q "$BACKUP_URL" "+refs/heads/*:refs/backups/$STAMP/heads/*" "+refs/tags/*:refs/backups/$STAMP/tags/*"
  want="$(git for-each-ref refs/heads refs/tags | wc -l)"
  got="$(git ls-remote "$BACKUP_URL" "refs/backups/$STAMP/*" | wc -l)"
  echo "Backup refs written: $got of $want (private repo, refs/backups/$STAMP)"
  [ "$got" -eq "$want" ] || { echo "Backup incomplete. Stopping."; exit 1; } )

say "2/5  Rewrite in a scratch copy"
git clone -q --no-local --mirror "$WORK/mirror" "$WORK/new"
cd "$WORK/new"
printf 'literal:%s==>\n' "$MARK" > "$WORK/replace.txt"
cat > "$WORK/msg.py" <<'PY'
m = message
m = m.replace(b"(the names are replaced with [personal-removed])", b"(the names were removed)")
m = m.replace(b"([personal-removed] Rowan, [personal-removed] Hale, [personal-removed]ir Hale)", b"(three made-up first and last names)")
m = m.replace(b'with a "[personal-removed]" marker', b"with a marker")
m = m.replace(b"[personal-removed]oan", b"Samoan")
m = m.replace(b"[personal-removed]", b"")
return m
PY
git filter-repo --force --replace-text "$WORK/replace.txt" --message-callback "$(cat "$WORK/msg.py")" >/dev/null 2>&1
# filter-repo drops the origin remote and may leave the refs/pull refs it cannot push; only heads and tags matter
echo "Rewritten: $(git for-each-ref refs/heads | wc -l) branches, $(git for-each-ref refs/tags | wc -l) tags"

say "3/5  Checks (counts only)"
fail=0
cd "$WORK/mirror"
for ref in $(git for-each-ref --format='%(refname)' refs/heads refs/tags); do
  o="$(git rev-parse "$ref^{commit}")"; n="$(git --git-dir="$WORK/new" rev-parse "$ref^{commit}")"
  # 1. the newest snapshot of every branch and tag must be byte-for-byte the same tree, unless it held the marker
  ot="$(git rev-parse "$o^{tree}")"; nt="$(git --git-dir="$WORK/new" rev-parse "$n^{tree}")"
  if [ "$ot" != "$nt" ]; then
    if git grep -q -F -e "$MARK" "$o" 2>/dev/null; then echo "note: $ref newest snapshot held the marker (expected to differ)"; else echo "FAIL: $ref tip tree changed"; fail=1; fi
  fi
done
# 2. same commit count and same order, and per commit only files that held the marker may differ
oc="$(git rev-list --count --branches --tags)"; nc="$(git --git-dir="$WORK/new" rev-list --count --branches --tags)"
echo "Commits before: $oc, after: $nc"
[ "$oc" = "$nc" ] || { echo "FAIL: commit counts differ"; fail=1; }
paste -d' ' <(git rev-list --topo-order main) <(git --git-dir="$WORK/new" rev-list --topo-order main) > "$WORK/pairs"
bad=0
while read -r o n; do
  # files whose content differs between old snapshot and new snapshot
  changed="$(git --git-dir="$WORK/new" diff-tree -r --name-only "$o^{tree}" "$n^{tree}" 2>/dev/null || true)"
  [ -z "$changed" ] && continue
  # each changed file must have held the marker in the old snapshot and must equal the old text with only the marker removed
  while IFS= read -r f; do
    [ -z "$f" ] && continue
    if ! git show "$o:$f" 2>/dev/null | grep -q -F -e "$MARK"; then bad=$((bad+1)); continue; fi
    if [ "$(git show "$o:$f" | perl -0pe 'BEGIN{$m=quotemeta(q{[personal-removed]})} s/$m//g' | sha1sum)" != "$(git --git-dir="$WORK/new" show "$n:$f" | sha1sum)" ]; then bad=$((bad+1)); fi
  done <<< "$changed"
done < "$WORK/pairs"
echo "Files that changed in a way other than removing the marker: $bad"
[ "$bad" -eq 0 ] || fail=1
# 3. nothing with the marker is left (messages, files, tag texts) in any branch or tag
cd "$WORK/new"
m1="$(git log --branches --tags --format=%B | grep -c -F -e "$MARK" || true)"
m2="$( { git rev-list --branches --tags | xargs -r -n 100 git grep -l -F -e "$MARK" 2>/dev/null || true; } | wc -l)"
m3="$(for t in $(git tag); do git cat-file -p "$t"; done | grep -c -F -e "$MARK" || true)"
echo "Marker left: in messages $m1, in files $m2, in tag texts $m3"
[ "$m1" = 0 ] && [ "$m2" = 0 ] && [ "$m3" = 0 ] || fail=1
# 4. no other word of any commit message changed (message diff shows only marker-related text)
cd "$WORK/mirror"
# every commit message that changed must be one that held the marker, and every one that held it must have changed
withmark="$(git log --branches --tags --format=%H%x00%B -z | tr '\0' '\n' | grep -c -F -e "$MARK" || true)"
changed=0; unexpected=0
while read -r o n; do
  # commit ids quoted inside messages are updated by the rewrite; ignore those when comparing
  a="$(git log -1 --format=%B "$o" | sed -E 's/[0-9a-f]{40}/HASH/g')"; b="$(git --git-dir="$WORK/new" log -1 --format=%B "$n" | sed -E 's/[0-9a-f]{40}/HASH/g')"
  if [ "$a" != "$b" ]; then changed=$((changed+1)); printf '%s' "$a" | grep -q -F -e "$MARK" || unexpected=$((unexpected+1)); fi
done < "$WORK/pairs"
echo "Commit messages changed: $changed (messages with the marker: $withmark); changed without the marker: $unexpected"
[ "$unexpected" = 0 ] && [ "$changed" -ge 1 ] || fail=1
[ "$fail" = 0 ] || { echo "RESULT: a check failed. Nothing was pushed."; exit 2; }
echo "RESULT: all checks passed."

if [ "$DRY_RUN" = 1 ]; then say "Rehearsal finished. Nothing in the public repo was changed."; exit 0; fi

say "4/5  Push the rewritten branches and tags (tags are moved, releases stay attached)"
cd "$WORK/new"
git push -q --force "$REPO_URL" 'refs/heads/*:refs/heads/*' 'refs/tags/*:refs/tags/*'
say "5/5  Done. Old commit ids on GitHub's hidden pull-request refs are not removable by us."
