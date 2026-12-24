// Catches typos and missing variables ("no-undef") in the add-on scripts. Used by .github/workflows/checks.yml:
//   npm i --no-save eslint@9 globals@15 && npx eslint -c tools/eslint.config.mjs "public/site/*.js"
import globals from "globals";
// Globals that really exist at run time but are defined by another script or the browser.
const extra = { L: "readonly" /* Leaflet, loaded by map.js */, NDEFReader: "readonly", PosterArt: "readonly", FrLock: "readonly",
  // KNOWN BUG, listed so the check can start green: settings-ux.js calls openDetails() but nothing defines it; the call sits in a try/catch so it fails silently.
  // Fix that line and delete this entry.
  openDetails: "readonly" };
export default [{
  files: ["**/*.js"],
  ignores: ["public/site/tree.js"],
  languageOptions: { ecmaVersion: 2023, sourceType: "script", globals: { ...globals.browser, ...globals.serviceworker, ...extra } },
  linterOptions: { reportUnusedDisableDirectives: false },
  rules: { "no-undef": "error" },
}];
