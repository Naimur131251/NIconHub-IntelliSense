<div align="center">

<img src="https://raw.githubusercontent.com/Naimur131251/NIconHub-IntelliSense/main/media/icon.png" width="96" height="96" alt="NIconHub Logo" />

# NIconHub IntelliSense

**Every icon. One hub. — now inside VS Code.**

Search ~592,000 icons from 289+ libraries without leaving your editor. Type an icon name, get live suggestions with previews, and insert production-ready code in one keystroke.

[![VS Code Marketplace](https://img.shields.io/visual-studio-marketplace/v/naimur-rahman.niconhub-intellisense?style=for-the-badge&color=8b5cf6&label=Marketplace)](https://marketplace.visualstudio.com/items?itemName=naimur-rahman.niconhub-intellisense)
[![Installs](https://img.shields.io/visual-studio-marketplace/i/naimur-rahman.niconhub-intellisense?style=for-the-badge&color=38bdf8)](https://marketplace.visualstudio.com/items?itemName=naimur-rahman.niconhub-intellisense)
[![npm](https://img.shields.io/npm/v/niconhub?style=for-the-badge&color=22c55e&label=npm%20niconhub)](https://www.npmjs.com/package/niconhub)
[![Live Website](https://img.shields.io/badge/Live-niconhub.vercel.app-6366f1?style=for-the-badge)](https://niconhub.vercel.app)

[Website](https://niconhub.vercel.app) • [Search Icons](https://niconhub.vercel.app) • [Icon Creator](https://niconhub.vercel.app/create) • [Community](https://niconhub.vercel.app/community) • [npm Package](https://www.npmjs.com/package/niconhub) • [GitHub](https://github.com/Naimur131251/NIconHub-IntelliSense)

</div>

---

## ✨ Features

- **🔍 Live IntelliSense** — suggestions appear as you type inside `<NIcon name="..." />`
- **⚡ Shortcut mode** — type `nicon:heart` anywhere in JSX and pick from suggestions
- **🖼️ Rich previews** — the selected suggestion shows the icon, library, author, and license
- **📦 Auto-import** — `import { NIcon } from "niconhub";` is added for you when missing
- **🧭 Visual sidebar browser** — search, filter by library, and insert or copy with one click
- **⭐ Recent & favorites** — your most-used icons stay one click away
- **🎨 Your defaults** — preferred libraries, size, color, and class name, all configurable
- **🌍 289+ libraries** — Lucide, Material Design, Tabler, Heroicons, Phosphor, Font Awesome, Remix Icon, Carbon, and more

---

## 🚀 Quick Start

**1. Install the runtime package** in your React or Next.js project:

```bash
npm install niconhub
```

**2. Start typing an icon name:**

```tsx
import { NIcon } from "niconhub";

export default function Page() {
  return <NIcon name="ho" size={24} />;
}
```

Suggestions like `lucide:home`, `mdi:home`, and `tabler:home` appear instantly. Select one and press **Enter** — done.

**3. Or use the shortcut** anywhere in JSX:

```tsx
nicon:heart
```

Choosing a suggestion replaces it with:

```tsx
<NIcon name="mdi:heart" size={24} />
```

The import is added automatically when it is missing.

> **Next.js App Router:** use `NIcon` from a client component by adding `"use client";` at the top of that file.

---

## 🧭 Sidebar Icon Browser

Click the **NIconHub** icon in the Activity Bar to:

- Search icons visually with library filters
- ⭐ Favorite the icons you use most
- **Insert** an icon at your cursor, or **Copy** its code
- Jump back to your **Recent** icons

---

## ⚙️ Settings

| Setting | Description |
| :--- | :--- |
| `niconhub.preferredLibraries` | Libraries ranked first in suggestions |
| `niconhub.defaultSize` | Size used for inserted icons |
| `niconhub.defaultColor` | Optional color for inserted icons |
| `niconhub.defaultClassName` | Optional class name for inserted icons |
| `niconhub.maxResults` | Maximum number of suggestions |
| `niconhub.baseUrl` | Self-hosted NIconHub URL |

---

## 🌐 The NIconHub Ecosystem

| | |
| :--- | :--- |
| **🌐 Website** | [niconhub.vercel.app](https://niconhub.vercel.app) — search, customize, create, and publish icons |
| **📦 npm package** | [`niconhub`](https://www.npmjs.com/package/niconhub) — one React component for every icon |
| **🧩 VS Code extension** | This extension — IntelliSense and a visual browser inside your editor |

---

## ⚖️ Licenses

This extension is MIT licensed. Icons belong to their original authors and libraries and keep their own licenses. The selected suggestion shows the license — check it before commercial use and provide attribution when required.

---

<div align="center">

**NIconHub** — *Every icon. One hub.*

Designed & built by **MD Naimur Rahman**

</div>
