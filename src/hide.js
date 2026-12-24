// "Hide details": a view link, edit link or invite can keep whole kinds of details (dates, places, contact details,
// notes, photos and files, work) out of what it sends, without hiding the people themselves. The owner picks the
// kinds per link or invite, or once for the whole tree (trees.hide_default; a link's own pick wins over that default).
//   - hideData() takes the hidden fields out of everything that goes out (same choke point as scope: outData in worker.js);
//   - hideMerge() puts what an editor saved back into the full tree and restores the hidden fields from the stored
//     copy, so a page that never saw them can never erase, change or forge them.
// Stored as JSON text: an array of group names. null = nothing chosen (follow the tree default).

export const HIDE_GROUPS = {
  dates: ["b", "dd", "bd", "cal"],
  places: ["pl", "dp", "bp", "gv"],
  contact: ["em", "ph", "adr", "ws"],
  notes: ["nt", "bio", "cx"],
  photos: ["docs"],
  work: ["job", "co", "it", "cd"],
};
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const arr = (x) => (Array.isArray(x) ? x : []);

// stored text (or array) -> list of group names, or null for "nothing chosen"
export function parseHide(input) {
  let j = input;
  if (typeof j === "string") { try { j = JSON.parse(j); } catch { return null; } }
  if (!Array.isArray(j)) return null;
  const out = [...new Set(j.map(String).filter((g) => HIDE_GROUPS[g]))];
  return out;
}
// what the owner sent -> text to store. undefined = unusable; "[]" = a link that hides nothing (overrides the default)
export function cleanHide(input) {
  if (input == null) return null;
  if (!Array.isArray(input)) return undefined;
  return JSON.stringify(parseHide(input));
}
export const hideKeys = (groups) => arr(groups).flatMap((g) => HIDE_GROUPS[g] || []);
export const hidesPhotos = (groups) => arr(groups).includes("photos");

// the data as a link with these hidden groups sees it
export function hideData(data, groups) {
  const keys = hideKeys(groups);
  if (!keys.length || !isObj(data)) return data;
  const out = { ...data, people: arr(data.people).map((p) => { if (!isObj(p)) return p; const q = { ...p }; for (const k of keys) delete q[k]; return q; }) };
  // saved versions and the change log carry whole old copies of the details
  delete out.snaps;
  out.log = [];
  return out;
}

// editor's save -> full tree. stored = tree as held, inc = result so far (what the editor sent, possibly already merged)
export function hideMerge(stored, inc, groups) {
  const keys = hideKeys(groups);
  if (!keys.length || !isObj(stored) || !isObj(inc)) return inc;
  const S = new Map(arr(stored.people).filter((p) => isObj(p) && typeof p.id === "string").map((p) => [p.id, p]));
  const out = { ...inc, people: arr(inc.people).map((p) => {
    if (!isObj(p) || !S.has(p.id)) return p; // someone the editor made up keeps what they typed
    const was = S.get(p.id), q = { ...p };
    for (const k of keys) { if (was[k] !== undefined) q[k] = was[k]; else delete q[k]; }
    return q;
  }) };
  // snaps never reached the editor: keep the stored ones; the log keeps the old lines plus the editor's new ones
  if (stored.snaps !== undefined) out.snaps = stored.snaps; else delete out.snaps;
  const log = arr(stored.log), have = new Set(log.map((e) => e && e.t + "|" + e.m));
  const add = arr(inc.log).filter((e) => isObj(e) && !have.has(e.t + "|" + e.m)).slice(-30);
  if (add.length || stored.log !== undefined) out.log = log.concat(add).slice(-500); else delete out.log;
  return out;
}
