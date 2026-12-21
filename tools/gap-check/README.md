# Gap check for the family tree layout

Run before and after any change to how the tree is laid out:

    GAP_DATA=/path/to/family-data.json tools/gap-check/check.sh origin/main work

Both sides can be a git ref (the page built from `page/` at that ref), `work` (your working tree), or an older one-file `.html` page.
The family's real tree is not in this repo; GAP_DATA swaps it into both pages (the people ids in cases.py come from it).

It opens both pages in headless Chromium (Playwright), walks 450 views (Compact chart, Zig-zag
and One row; 30 start people; view distances 1/1/1 to 3/3/2; 0-3 random clicks, a third of them
ending with "Open all the way down") and prints totals, old -> new, plus how many views got worse or better:

- sqSum / sqMax: avoidable gap. Pixels a rule-safe "cut and slide" (squeeze-measure.js) can still
  close: everything right of a cut moves left together, no family line gets longer, no parent passes
  the edge of their own children, no two families' lines come closer. Should stay near 0.
- W, gap, maxGap: tree width, row gaps over 40px, largest row gap (on a sparse row a big gap can be forced).
- cross, thru, over: crossed lines, lines through cards, overlapping cards (thru/over must stay 0).
- apart: husband and wife not side by side (must stay 0).
- off, outside, overIn: how far parents sit from the middle of their children, families whose
  parents are not over their own children at all, parent lines that come down over an in-law.

"shown" is what the page draws after the click (with the keep-boxes-still camera), "fresh" is the
same view laid out from scratch.
