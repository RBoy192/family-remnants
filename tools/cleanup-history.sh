#!/usr/bin/env bash
# One-off cleanup run by .github/workflows/cleanup-history.yml (never run by hand on the person's computer).
# Deletes branches that share no history with main, scrubs a list of words out of main's history,
# deletes the old tags (and re-creates them on the new main), then checks the result.
# The list of words is a private file; it is never printed. Output shows counts only.
#
# Usage: tools/cleanup-history.sh /path/to/names.txt
# Env:   REPO_URL      repo to clean (default https://github.com/RBoy192/family-remnants.git)
#        BACKUP_URL    PRIVATE repo that receives a full backup first (required)
#        REPO_SLUG     owner/name, only used for the release step
#        DRY_RUN=1     plan + backup only, change nothing in REPO_URL (default 1)
#        SKIP_RELEASES=1  skip the gh release step
set -euo pipefail
export FILTER_BRANCH_SQUELCH_WARNING=1

NAMES="${1:-}"
REPO_URL="${REPO_URL:-https://github.com/RBoy192/family-remnants.git}"
REPO_SLUG="${REPO_SLUG:-RBoy192/family-remnants}"
BACKUP_URL="${BACKUP_URL:?BACKUP_URL (a private repo) is required}"
DRY_RUN="${DRY_RUN:-1}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

say() { printf '\n== %s\n' "$*"; }

[ -f "$NAMES" ] || { echo "Usage: $0 /path/to/names.txt"; exit 1; }
PATS="$WORK/pats"; grep -v '^[[:space:]]*\(#\|$\)' "$NAMES" > "$PATS" || true
[ -s "$PATS" ] || { echo "The list of names is empty."; exit 1; }
# a perl-safe "any of the names" regex, never printed
ALT="$(perl -ne 'chomp; next unless length; push @a, quotemeta($_); END{print join("|",@a)}' "$PATS")"
echo "Names loaded: $(wc -l < "$PATS")"

say "1/7  Working copy and plan"
git clone -q "$REPO_URL" "$WORK/r"
cd "$WORK/r"
MAIN="$(git ls-remote --symref "$REPO_URL" HEAD | awk '/^ref:/{sub("refs/heads/","",$2);print $2;exit}')"
MAIN="${MAIN:-main}"
git config user.name  "$(git log -1 --format=%an "origin/$MAIN")"
git config user.email "$(git log -1 --format=%ae "origin/$MAIN")"
git fetch -q origin '+refs/heads/*:refs/remotes/origin/*'

: > "$WORK/unrelated"; : > "$WORK/related"
for b in $(git for-each-ref --format='%(refname:short)' refs/remotes/origin | grep -v -e '^origin$' -e "^origin/HEAD$" -e "^origin/$MAIN\$"); do
  if git merge-base "origin/$MAIN" "$b" >/dev/null 2>&1; then echo "${b#origin/}" >> "$WORK/related"
  else echo "${b#origin/}" >> "$WORK/unrelated"; fi
done
echo "Branches sharing no history with $MAIN (to delete): $(wc -l < "$WORK/unrelated")"
echo "Branches sharing history with $MAIN (kept): $(wc -l < "$WORK/related")"

# first commit containing any name (hash only, nothing printed)
BAD=""
while IFS= read -r p; do
  h="$(git log --reverse -i -F --format=%H -G"$(printf '%s' "$p" | perl -pe 's/(\W)/\\$1/g')" "origin/$MAIN" | head -1 || true)"
  m="$(git log --reverse -i -F --format=%H --grep="$p" "origin/$MAIN" | head -1 || true)"
  for c in $h $m; do
    if [ -z "$BAD" ] || git merge-base --is-ancestor "$c" "$BAD"; then BAD="$c"; fi
  done
done < "$PATS"
RANGE=""
if [ -n "$BAD" ]; then
  if git rev-parse -q --verify "$BAD^" >/dev/null; then RANGE="$BAD^..$MAIN"; else RANGE="$MAIN"; fi
  echo "First affected commit: $(git rev-parse --short "$BAD"); commits to rewrite: $(git rev-list --count "${RANGE/$MAIN/origin/$MAIN}")"
else
  echo "No name found in $MAIN history; no history rewrite needed."
fi
REWRITE=()
if [ -n "$BAD" ]; then
  while IFS= read -r b; do
    [ -z "$b" ] && continue
    git merge-base --is-ancestor "$BAD" "origin/$b" && REWRITE+=("$b")
  done < "$WORK/related"
  echo "Other kept branches to rewrite: ${#REWRITE[@]}"
fi
git tag > "$WORK/tags"
echo "Tags to delete and re-create: $(wc -l < "$WORK/tags")"

say "2/7  Private backup (all branches and tags, pushed to the private backup repo)"
git clone -q --mirror "$REPO_URL" "$WORK/mirror"
( cd "$WORK/mirror"
  git push -q "$BACKUP_URL" \
    "+refs/heads/*:refs/backups/$STAMP/heads/*" \
    "+refs/tags/*:refs/backups/$STAMP/tags/*"
  want="$(git for-each-ref refs/heads refs/tags | wc -l)"
  got="$(git ls-remote "$BACKUP_URL" "refs/backups/$STAMP/*" | wc -l)"
  echo "Backup refs written: $got of $want  (in the private repo, under refs/backups/$STAMP)"
  [ "$got" -eq "$want" ] || { echo "Backup is incomplete. Stopping before any change."; exit 1; }
)

if [ "$DRY_RUN" = 1 ]; then
  say "Rehearsal finished. Nothing in the public repo was changed."
  exit 0
fi

if [ -n "$BAD" ]; then
  say "3/7  Rewrite history from the first affected commit"
  git checkout -q -B "$MAIN" "origin/$MAIN"
  for b in "${REWRITE[@]:-}"; do [ -n "$b" ] && git branch -q -f "$b" "origin/$b"; done
  OLD_MAIN="$(git rev-parse "origin/$MAIN")"
  export ALT
  printf '%s\n' 's/$ENV{ALT}/[name removed]/gi;' > "$WORK/scrub.pl"
  export SCRUB="$WORK/scrub.pl"
  git filter-branch -f --prune-empty \
    --tree-filter 'git ls-files -z | xargs -0 -r grep -IlZiE -e "$ALT" 2>/dev/null | xargs -0 -r perl -CSD -i -p "$SCRUB" || true' \
    --msg-filter 'perl -CSD -p "$SCRUB"' \
    -- $RANGE ${REWRITE[@]:-} >/dev/null 2>&1
  echo "New $MAIN: $(git rev-parse --short "$MAIN")"
else
  OLD_MAIN="$(git rev-parse "origin/$MAIN")"
fi

say "4/7  Push: delete old branches and tags"
git remote set-url origin "$REPO_URL"
xargs -a "$WORK/unrelated" -r -n 20 sh -c 'git push -q origin --delete "$@"' _
if [ -s "$WORK/tags" ]; then
  xargs -a "$WORK/tags" -r -n 20 sh -c 'git push -q origin --delete $(for t in "$@"; do echo refs/tags/$t; done)' _
fi

say "5/7  Push: rewritten $MAIN"
if [ -n "$BAD" ]; then
  git push -q --force-with-lease="refs/heads/$MAIN:$OLD_MAIN" origin "$MAIN"
  for b in "${REWRITE[@]:-}"; do
    [ -n "$b" ] && git push -q --force origin "$b"
  done
fi

say "6/7  Releases (app files stay attached)"
if [ "${SKIP_RELEASES:-}" != 1 ] && [ -s "$WORK/tags" ]; then
  NEW="$(git rev-parse "$MAIN")"
  # oldest first so the newest release ends up as "latest"
  sort -t- -k3 -n "$WORK/tags" | while read -r t; do
    git push -q origin "$NEW:refs/tags/$t" || continue
    gh release edit "$t" --repo "$REPO_SLUG" --draft=false --tag "$t" >/dev/null 2>&1 \
      && echo "re-published $t" || echo "no release for $t (fine)"
  done
fi

say "7/7  Check (counts only, no names printed)"
CHK="$WORK/chk"; git clone -q --mirror "$REPO_URL" "$CHK"; cd "$CHK"
n=0; fail=0
while IFS= read -r p; do
  n=$((n+1))
  # branches and tags only; GitHub's hidden pull-request refs are reported separately below
  c1="$(git log --branches --tags -i -F --grep="$p" --format=%h | wc -l)"
  c2="$( { git rev-list --branches --tags | xargs -r -n 200 git grep -Fi -l -e "$p" 2>/dev/null || true; } | wc -l)"
  echo "name #$n: commit messages with it: $c1, files with it: $c2"
  [ "$c1" -eq 0 ] && [ "$c2" -eq 0 ] || fail=1
done < "$PATS"
echo "Branches left: $(git for-each-ref refs/heads | wc -l)   Tags left: $(git for-each-ref refs/tags | wc -l)"
echo "Pull-request refs still on GitHub: $(git for-each-ref refs/pull | wc -l)  (only GitHub Support can remove these)"
if [ $fail = 0 ]; then echo "RESULT: clean in every branch and tag."; else echo "RESULT: names remain in a branch or tag."; exit 2; fi
