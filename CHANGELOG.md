# Changelog

## 0.3.1

- Fixed `nicon:` suggestions in framework files such as `.vue`, `.svelte`,
  and `.astro` when the framework language extension is not installed and
  VS Code treats the file as plain text. The shortcut now works in any file,
  while still inserting the right React or universal snippet.

## 0.3.0

- Universal technology support: the `nicon:` shortcut and sidebar
  Insert/Copy now work in Vue/Nuxt, Svelte/SvelteKit, Angular, Astro,
  HTML, PHP/Laravel Blade, Django, Rails ERB, and other template files.
- React and Next.js files still receive the `<NIcon />` component with
  auto-import and package auto-install. Other web files receive a
  ready-to-use universal `<img>` SVG with the configured size, color,
  and class name; no package installation is required there.
- Icon suggestions also work while editing an existing NIconHub
  `/api/svg?icon=...` URL.
- Sidebar infinite scroll: search and library browsing now load
  60 icons at a time as you scroll, continuing until every matching
  icon has been shown instead of stopping at the first 60.

## 0.2.0

- Auto-install: the first time you insert an icon into a project that
  does not have the `niconhub` package yet, the extension offers to
  install it for you (npm/pnpm/yarn/bun detected from the lock file).
  Control it with the `niconhub.autoInstall` setting (`ask`, `always`,
  or `never`).

## 0.1.1

- Sidebar header now uses the official NIconHub logo.
- Redesigned README with badges and ecosystem links.

## 0.1.0

- Initial release.
- Live icon IntelliSense inside `NIcon` name props.
- `nicon:` shortcut suggestions in JSX.
- Selected-icon preview with library and license details.
- Automatic `niconhub` import insertion.
- Sidebar icon browser with search, library filters, recent icons, and favorites.
