# Family Remnants apps (Windows, Mac, Android)

The same tree page as the website, packaged to work with no internet and no account.

- `tools/build-www.mjs` builds `app/www` (the page, its add-ons, fonts) from `public/`. Set `APP_BUILD` to the build number.
- `desktop/` is the Tauri program, `android/` the Capacitor app (`android/build.sh`). GitHub Actions builds both (`.github/workflows/offline-apps.yml`) and publishes a release.
- `shared/app-offline.js` runs before the page: saving files, printing, web links, and (when signed in) pointing the page's normal saving and live updates at familyremnants.com with a token.
- `shared/app-sync.js` is "Log in to sync" (Account menu) and "Update available".
- Signed out, the tree lives in the device's localStorage; Tools > Import or export makes a backup file.
- Server side: `/api/app/login`, `/api/app/logout`, `/api/app/trees`, bearer-token sign-in and CORS for the app origins in `src/worker.js`.
- "Update available" reads `public/app-version.json`, which the release job rewrites on main (the repository is private, so the apps ask the website, not GitHub).
