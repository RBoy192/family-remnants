# Family archive

- `src/landing.js`: the public front page at familyremnants.com (the only page search engines may list), plus robots.txt and sitemap.xml. Every other page sends `X-Robots-Tag: noindex`.
- `page/tree.html` and `page/tree.js`: the one source of the tree page (markup and styles, and the script). Edit these, never the generated files below. `node tools/build-page.mjs` builds them (the deploy and the app build run it too; `NO_MIN=1` leaves the script readable).
- `public/index.html`: generated from `page/`, not in git. The blank starter tree at `/start`. Visitors' trees stay in their own browser.
- `public/og.png`: the picture shown when the site is shared on social media or in chat apps.
- `family/index.html`: generated from `page/`, not in git. The family tree page. Not a public file. `src/worker.js` serves it at `/t/family` only to its owner's account, or through a share link.
- `public/site/i18n.js` + `public/site/i18n/<code>.json`: the language picker (globe beside light/dark, and Settings > Appearance > Language) and the 27 translations. The code stays in English; i18n.js swaps the words on screen for exact matches in the chosen dictionary and never touches family data. New interface text: add the English as a key in each JSON file (missing keys show in English) and bump `V` in i18n.js.
- `src/front-i18n.js` + `public/site/i18n/front/<code>.json`: the front page and guides in 32 more languages at their own addresses (`/es/`, `/ar/how-it-works`, `/zh-hans/guides/import-gedcom`), with hreflang links and sitemap entries. Pieces of text keep their links as numbered tags (`<1>Try it</1>`). New or changed front page text stays English until its piece is added to each JSON file; `keys(html)` lists a page's pieces.
- `public/site/prefs.js`: ten everyday settings kept on the device (start-up view, date format, name on cards, sound and vibration, deleting, new-person defaults, living-people privacy, Lite mode, notifications, backup reminder). It adds its own sections to Settings and answers `window.__frPrefs` for the tree page. Notification emails live in `src/notify.js` (`users.notify`, `POST /api/me/notify`).
- `src/vault.js` + `public/site/vault.js`: optional end-to-end encrypted "Vault" trees. The browser scrambles the tree with a random key (AES-GCM); the site stores only the scrambled tree and that key wrapped by a passphrase and a recovery key. Share links carry the key after the `#`. Anything that needs to read a tree (limits, invites, backups, comments, files, apps) is off for a Vault tree (`vaultGuard` in `src/worker.js`). Panel: Tools > Vault (`fillVault` in share.js).
- `public/site/share.js` + `.css`: the Share panel and saving, added to every tree page by the Worker.
- Accounts (email + password, PBKDF2-hashed), trees, share links and saved versions live in the D1 database `family-archive` (binding `DB`), not in this repo. The website is the main copy. The family tree starts from the copy inside `family/index.html` the first time it is opened.

Pages: `/signup`, `/login`, `/account` (My trees), `/t/<id>` (your tree), `/s/<key>` (share link). A visitor's tree on `/start` stays in their browser until they make an account and press "Save to my account". On a tree's Share panel the owner makes, copies, replaces or turns off one view-only link and one edit link. `/claim/<code>` moves the family tree into an account once (`FAMILY_CLAIM_HASH` in `wrangler.jsonc`).

Cloudflare serves `public/`, with every request checked by `src/worker.js` first (see `wrangler.jsonc`). No password reset yet: that needs an email service.

The family names and sign-in secrets are never stored here: they are Cloudflare dashboard variables (FAMILY_TITLE, SIDE_A, SIDE_B). The Android signing key comes from GitHub Actions secrets.
