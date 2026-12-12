# NIconHub IntelliSense

Search and insert icons without leaving VS Code.

NIconHub IntelliSense connects VS Code to [NIconHub](https://niconhub.vercel.app), giving React and Next.js developers live icon suggestions from 289+ libraries and ~592,000 icons.

## Features

- **Live IntelliSense** inside `<NIcon name="..." />`
- **Shortcut suggestions** by typing `nicon:heart` in JSX
- **Icon preview, library, author, and license** for the selected suggestion
- **Auto-import** for `import { NIcon } from "niconhub";`
- **Visual sidebar browser** with search and library filters
- **Recent and favorite icons**
- Configurable preferred libraries, default size, color, and class name

## Usage

Install the runtime package in your React or Next.js project:

```bash
npm install niconhub
```

Then start typing an icon name:

```tsx
import { NIcon } from "niconhub";

export default function Page() {
  return <NIcon name="ho" size={24} />;
}
```

Suggestions such as `lucide:home`, `mdi:home`, and `tabler:home` will appear. Select one and press Enter.

You can also type a shortcut anywhere in JSX:

```tsx
nicon:heart
```

Choosing a suggestion replaces it with:

```tsx
<NIcon name="mdi:heart" size={24} />
```

The import is added automatically when it is missing.

> In a Next.js App Router file, use `NIcon` from a client component by adding `"use client";` at the top of that file.

## Sidebar

Click the **NIconHub** icon in the Activity Bar to search visually, filter by library, favorite icons, copy code, or insert an icon at the cursor.

## Settings

- `niconhub.preferredLibraries` — libraries ranked first
- `niconhub.defaultSize` — inserted icon size
- `niconhub.defaultColor` — optional inserted color
- `niconhub.defaultClassName` — optional inserted class name
- `niconhub.maxResults` — maximum suggestions
- `niconhub.baseUrl` — self-hosted NIconHub URL

## Licenses

This extension is MIT licensed. Icons belong to their original authors and libraries and keep their own licenses. The selected suggestion shows the license; check it before commercial use and provide attribution when required.

Built by **MD Naimur Rahman**.
