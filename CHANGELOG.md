# Changelog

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
