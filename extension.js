'use strict';

const vscode = require('vscode');
const https = require('https');
const fs = require('fs');
const path = require('path');
const {
  POPULAR_ICONS,
  normalizeIcon,
  parseCompletionContext,
  splitQuery,
  rankIcons,
  iconSnippet,
  findImportInsert,
  escapeHtml,
} = require('./lib/core');

const DEFAULT_BASE_URL = 'https://niconhub.vercel.app';
const RECENT_KEY = 'niconhub.recentIcons';
const FAVORITES_KEY = 'niconhub.favoriteIcons';
const SEARCH_CACHE_TTL = 5 * 60 * 1000;
const searchCache = new Map();

function config() {
  const cfg = vscode.workspace.getConfiguration('niconhub');
  return {
    baseUrl: String(cfg.get('baseUrl') || DEFAULT_BASE_URL).replace(/\/+$/, ''),
    preferredLibraries: cfg.get('preferredLibraries') || ['lucide', 'tabler', 'mdi', 'heroicons', 'ph'],
    defaultSize: cfg.get('defaultSize') || 24,
    defaultColor: cfg.get('defaultColor') || '',
    defaultClassName: cfg.get('defaultClassName') || '',
    maxResults: Math.max(10, Math.min(50, Number(cfg.get('maxResults')) || 30)),
    autoInstall: cfg.get('autoInstall') || 'ask',
  };
}

function storedIcons(context, key) {
  const value = context.globalState.get(key, []);
  return Array.isArray(value) ? value.map(normalizeIcon).filter(Boolean) : [];
}

async function recordRecent(context, rawIcon) {
  const icon = normalizeIcon(rawIcon);
  if (!icon) return;
  const recent = storedIcons(context, RECENT_KEY).filter((item) => item.id !== icon.id);
  recent.unshift(icon);
  await context.globalState.update(RECENT_KEY, recent.slice(0, 40));
}

async function toggleFavorite(context, rawIcon) {
  const icon = normalizeIcon(rawIcon);
  if (!icon) return false;
  const favorites = storedIcons(context, FAVORITES_KEY);
  const exists = favorites.some((item) => item.id === icon.id);
  const next = exists
    ? favorites.filter((item) => item.id !== icon.id)
    : [icon, ...favorites].slice(0, 100);
  await context.globalState.update(FAVORITES_KEY, next);
  return !exists;
}

function httpsJson(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: {
          accept: 'application/json',
          'user-agent': 'NIconHub-VSCode/0.1.0',
        },
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          body += chunk;
          if (body.length > 2_000_000) request.destroy(new Error('Response too large'));
        });
        response.on('end', () => {
          if (response.statusCode < 200 || response.statusCode >= 300) {
            reject(new Error(`NIconHub responded ${response.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(body));
          } catch (error) {
            reject(error);
          }
        });
      }
    );
    request.setTimeout(12000, () => request.destroy(new Error('NIconHub request timed out')));
    request.on('error', reject);
  });
}

async function searchIcons(query, options = {}) {
  const settings = config();
  const { prefix, term } = splitQuery(query);
  const selectedPrefix = String(options.prefix || prefix || '').toLowerCase();
  const limit = Math.max(10, Math.min(80, Number(options.limit) || settings.maxResults));
  const preferred = (settings.preferredLibraries || [])
    .map((item) => String(item).toLowerCase())
    .filter((item) => /^[a-z0-9-]+$/.test(item));
  const cacheKey = `${settings.baseUrl}|${selectedPrefix}|${term}|${limit}|${preferred.join(',')}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.time < SEARCH_CACHE_TTL) return cached.icons;

  let icons = [];
  if (!term && selectedPrefix) {
    const url = `${settings.baseUrl}/api/collection?prefix=${encodeURIComponent(selectedPrefix)}&limit=${limit}`;
    const data = await httpsJson(url);
    icons = data.icons || [];
  } else if (term) {
    if (selectedPrefix) {
      const params = new URLSearchParams({
        q: term,
        limit: String(Math.max(limit, 50)),
        prefix: selectedPrefix,
      });
      const data = await httpsJson(`${settings.baseUrl}/api/search?${params.toString()}`);
      icons = data.icons || [];
    } else {
      // Iconify's general result window can omit popular libraries entirely.
      // Search preferred libraries in parallel and merge them with general results.
      const generalParams = new URLSearchParams({ q: term, limit: '50' });
      const requests = [
        httpsJson(`${settings.baseUrl}/api/search?${generalParams.toString()}`),
      ];
      if (preferred.length) {
        const preferredParams = new URLSearchParams({
          q: term,
          limit: '128',
          prefixes: preferred.join(','),
        });
        requests.push(
          httpsJson(`${settings.baseUrl}/api/search?${preferredParams.toString()}`)
        );
      }
      const settled = await Promise.allSettled(requests);
      const fulfilled = settled.filter((result) => result.status === 'fulfilled');
      if (!fulfilled.length) throw settled[0].reason;
      icons = fulfilled.flatMap((result) => result.value.icons || []);
    }
  }

  const normalized = icons.map(normalizeIcon).filter(Boolean);
  searchCache.set(cacheKey, { time: Date.now(), icons: normalized });
  return normalized;
}

function previewUrl(icon, color = '#8b5cf6') {
  const params = new URLSearchParams({ icon: icon.id, color });
  return `${config().baseUrl}/api/svg?${params.toString()}`;
}

function documentationFor(icon) {
  const markdown = new vscode.MarkdownString();
  markdown.supportHtml = true;
  markdown.isTrusted = false;
  const meta = [icon.collectionName, icon.license, icon.author].filter(Boolean).join(' • ');
  markdown.appendMarkdown(
    `<img src="${previewUrl(icon)}" width="72" height="72" alt="${escapeHtml(icon.id)}" />\n\n` +
      `**${escapeHtml(icon.id)}**\n\n` +
      `${escapeHtml(meta)}\n\n` +
      `\`<NIcon name="${icon.id}" size={24} />\``
  );
  return markdown;
}

function importEdit(document) {
  const insert = findImportInsert(document.getText());
  if (!insert) return null;
  return vscode.TextEdit.insert(new vscode.Position(insert.line, 0), insert.text);
}

class IconCompletionProvider {
  constructor(context) {
    this.context = context;
  }

  async provideCompletionItems(document, position, token) {
    const linePrefix = document.lineAt(position.line).text.slice(0, position.character);
    const completionContext = parseCompletionContext(linePrefix);
    if (!completionContext) return undefined;

    // Small debounce: VS Code cancels the old token when typing continues.
    await new Promise((resolve) => setTimeout(resolve, 160));
    if (token.isCancellationRequested) return undefined;

    const settings = config();
    const recent = storedIcons(this.context, RECENT_KEY);
    const favorites = storedIcons(this.context, FAVORITES_KEY);
    const { prefix, term } = splitQuery(completionContext.query);

    let candidates = [];
    if (!term) {
      candidates = [...favorites, ...recent, ...POPULAR_ICONS];
      if (prefix) {
        try {
          candidates.push(...(await searchIcons(completionContext.query, { limit: settings.maxResults })));
        } catch {
          // Popular/recent icons still make the empty state useful offline.
        }
      }
    } else {
      try {
        candidates = [
          ...(await searchIcons(completionContext.query, { limit: settings.maxResults })),
          ...[...favorites, ...recent, ...POPULAR_ICONS].filter(
            (icon) => icon.name.includes(term) || icon.id.includes(term)
          ),
        ];
      } catch {
        candidates = [...favorites, ...recent, ...POPULAR_ICONS].filter(
          (icon) => icon.name.includes(term) || icon.id.includes(term)
        );
      }
    }

    if (token.isCancellationRequested) return undefined;

    const ranked = rankIcons(candidates, completionContext.query, {
      preferredLibraries: settings.preferredLibraries,
      recentIds: recent.map((icon) => icon.id),
      favoriteIds: favorites.map((icon) => icon.id),
    }).slice(0, settings.maxResults);

    const range = new vscode.Range(
      position.line,
      completionContext.replaceStart,
      position.line,
      position.character
    );
    const additionalEdit = importEdit(document);

    const items = ranked.map((icon, index) => {
      const item = new vscode.CompletionItem(icon.id, vscode.CompletionItemKind.Value);
      item.detail = [icon.collectionName, icon.license].filter(Boolean).join(' • ');
      item.documentation = documentationFor(icon);
      item.filterText = `${icon.id} ${icon.name} ${icon.collectionName}`;
      item.sortText = String(index).padStart(4, '0');
      item.range = range;
      item.preselect = index === 0;
      item.insertText =
        completionContext.type === 'shortcut'
          ? new vscode.SnippetString(`${iconSnippet(icon.id, settings)}$0`)
          : icon.id;
      if (additionalEdit) item.additionalTextEdits = [additionalEdit];
      item.command = {
        command: 'niconhub.recordUse',
        title: 'Record NIconHub icon use',
        arguments: [icon],
      };
      return item;
    });

    return new vscode.CompletionList(items, true);
  }
}


// --- Auto-install the niconhub package on first icon insert -------------
const installInFlight = new Set();

function findProjectRoot(document) {
  if (!document || document.uri.scheme !== 'file') return null;
  const folder = vscode.workspace.getWorkspaceFolder(document.uri);
  const stopAt = folder ? folder.uri.fsPath : null;
  let dir = path.dirname(document.uri.fsPath);
  while (true) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    if (dir === stopAt) return null;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    if (stopAt && !dir.startsWith(stopAt)) return null;
    dir = parent;
  }
}

function hasNiconhub(root) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    return Boolean(
      (pkg.dependencies && pkg.dependencies.niconhub) ||
        (pkg.devDependencies && pkg.devDependencies.niconhub)
    );
  } catch {
    return false;
  }
}

function installCommand(root) {
  if (fs.existsSync(path.join(root, 'pnpm-lock.yaml'))) return 'pnpm add niconhub';
  if (fs.existsSync(path.join(root, 'yarn.lock'))) return 'yarn add niconhub';
  if (fs.existsSync(path.join(root, 'bun.lockb')) || fs.existsSync(path.join(root, 'bun.lock')))
    return 'bun add niconhub';
  return 'npm install niconhub';
}

function runInstall(root) {
  if (installInFlight.has(root)) return;
  installInFlight.add(root);
  const terminal = vscode.window.createTerminal({ name: 'NIconHub', cwd: root });
  terminal.show(true);
  terminal.sendText(installCommand(root));
  // Allow a retry later if the install failed or was cancelled.
  setTimeout(() => installInFlight.delete(root), 60_000);
}

async function ensurePackageInstalled(context, document) {
  try {
    const mode = config().autoInstall;
    if (mode === 'never') return;
    const root = findProjectRoot(document);
    if (!root || hasNiconhub(root) || installInFlight.has(root)) return;
    if (mode === 'always') {
      runInstall(root);
      return;
    }
    const dismissedKey = `niconhub.installDismissed:${root}`;
    if (context.workspaceState.get(dismissedKey)) return;
    const choice = await vscode.window.showInformationMessage(
      'The niconhub package is not installed in this project. Install it now?',
      'Install',
      "Don't ask again"
    );
    if (choice === 'Install') runInstall(root);
    else if (choice === "Don't ask again")
      await context.workspaceState.update(dismissedKey, true);
  } catch {
    // Never let the install check break icon insertion.
  }
}

async function insertIconIntoEditor(context, rawIcon) {
  const icon = normalizeIcon(rawIcon);
  const editor = vscode.window.activeTextEditor;
  if (!icon) return;
  if (!editor) {
    await vscode.env.clipboard.writeText(iconSnippet(icon.id, config()));
    vscode.window.showInformationMessage(`Copied ${icon.id}. Open a React file to insert it directly.`);
    return;
  }

  const document = editor.document;
  const position = editor.selection.active;
  const linePrefix = document.lineAt(position.line).text.slice(0, position.character);
  const completionContext = parseCompletionContext(linePrefix);
  const edit = new vscode.WorkspaceEdit();

  if (completionContext && completionContext.type === 'name') {
    edit.replace(
      document.uri,
      new vscode.Range(position.line, completionContext.replaceStart, position.line, position.character),
      icon.id
    );
  } else if (completionContext && completionContext.type === 'shortcut') {
    edit.replace(
      document.uri,
      new vscode.Range(position.line, completionContext.replaceStart, position.line, position.character),
      iconSnippet(icon.id, config())
    );
  } else {
    edit.replace(document.uri, editor.selection, iconSnippet(icon.id, config()));
  }

  const extraImport = importEdit(document);
  if (extraImport) edit.insert(document.uri, extraImport.range.start, extraImport.newText);

  const applied = await vscode.workspace.applyEdit(edit);
  if (applied) {
    void ensurePackageInstalled(context, document);
    await recordRecent(context, icon);
    await vscode.window.showTextDocument(document, { preview: false, preserveFocus: false });
  }
}

class IconSidebarProvider {
  constructor(context) {
    this.context = context;
    this.view = null;
    this.searchSequence = 0;
  }

  resolveWebviewView(view) {
    this.view = view;
    view.webview.options = { enableScripts: true };
    view.webview.html = this.html(view.webview);
    view.webview.onDidReceiveMessage(async (message) => {
      if (!message || typeof message.type !== 'string') return;
      if (message.type === 'ready') {
        this.postState();
        await this.search('', '');
      } else if (message.type === 'search') {
        await this.search(String(message.query || ''), String(message.prefix || ''));
      } else if (message.type === 'insert') {
        await insertIconIntoEditor(this.context, message.icon);
        this.postState();
      } else if (message.type === 'copy') {
        const icon = normalizeIcon(message.icon);
        if (icon) {
          await vscode.env.clipboard.writeText(iconSnippet(icon.id, config()));
          vscode.window.showInformationMessage(`Copied ${icon.id}`);
        }
      } else if (message.type === 'favorite') {
        await toggleFavorite(this.context, message.icon);
        this.postState();
      } else if (message.type === 'openWebsite') {
        await vscode.env.openExternal(vscode.Uri.parse(config().baseUrl));
      }
    });
    view.onDidDispose(() => {
      this.view = null;
    });
  }

  post(message) {
    if (this.view) this.view.webview.postMessage(message);
  }

  postState() {
    this.post({
      type: 'state',
      baseUrl: config().baseUrl,
      recent: storedIcons(this.context, RECENT_KEY),
      favorites: storedIcons(this.context, FAVORITES_KEY),
    });
  }

  async search(query, prefix) {
    const sequence = ++this.searchSequence;
    const trimmed = String(query || '').trim().toLowerCase();
    this.post({ type: 'loading', sequence });
    try {
      let icons;
      if (!trimmed && !prefix) {
        icons = rankIcons(
          [
            ...storedIcons(this.context, FAVORITES_KEY),
            ...storedIcons(this.context, RECENT_KEY),
            ...POPULAR_ICONS,
          ],
          '',
          { preferredLibraries: config().preferredLibraries }
        ).slice(0, 60);
      } else {
        const localCandidates = [
          ...storedIcons(this.context, FAVORITES_KEY),
          ...storedIcons(this.context, RECENT_KEY),
          ...POPULAR_ICONS,
        ].filter(
          (icon) =>
            (!prefix || icon.prefix === prefix) &&
            (!trimmed || icon.name.includes(trimmed) || icon.id.includes(trimmed))
        );
        icons = rankIcons(
          [...(await searchIcons(trimmed, { prefix, limit: 60 })), ...localCandidates],
          trimmed,
          {
          preferredLibraries: config().preferredLibraries,
          recentIds: storedIcons(this.context, RECENT_KEY).map((icon) => icon.id),
          favoriteIds: storedIcons(this.context, FAVORITES_KEY).map((icon) => icon.id),
        }).slice(0, 60);
      }
      if (sequence === this.searchSequence) {
        this.post({ type: 'results', sequence, icons });
      }
    } catch (error) {
      if (sequence === this.searchSequence) {
        this.post({
          type: 'error',
          sequence,
          message: 'Could not reach NIconHub. Check your internet connection and try again.',
        });
      }
    }
  }

  html(webview) {
    const nonce = Math.random().toString(36).slice(2);
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
<title>NIconHub</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 14px; color: var(--vscode-foreground); background: var(--vscode-sideBar-background); font-family: var(--vscode-font-family); }
  .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
  .logo { width: 34px; height: 34px; flex: none; }
  .logo svg { width: 100%; height: 100%; display: block; }
  h1 { font-size: 16px; margin: 0; }
  .tagline { color: var(--vscode-descriptionForeground); font-size: 11px; margin-top: 1px; }
  .hint { color: var(--vscode-descriptionForeground); font-size: 11px; line-height: 1.45; margin: 12px 0; }
  code { color: var(--vscode-textLink-foreground); }
  input, select { width: 100%; border: 1px solid var(--vscode-input-border, transparent); border-radius: 7px; padding: 8px 9px; color: var(--vscode-input-foreground); background: var(--vscode-input-background); outline: none; }
  input:focus, select:focus { border-color: var(--vscode-focusBorder); }
  .controls { display: grid; gap: 8px; }
  .tabs { display: flex; gap: 6px; margin: 12px 0; }
  button { border: 0; border-radius: 7px; padding: 6px 9px; color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); cursor: pointer; }
  button:hover { background: var(--vscode-button-secondaryHoverBackground); }
  .tab.active { color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
  .status { min-height: 18px; color: var(--vscode-descriptionForeground); font-size: 11px; margin-bottom: 8px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .card { position: relative; min-width: 0; padding: 12px 6px 8px; border: 1px solid var(--vscode-panel-border); border-radius: 10px; background: var(--vscode-editorWidget-background); text-align: center; cursor: pointer; }
  .card:hover { border-color: var(--vscode-focusBorder); transform: translateY(-1px); }
  .card img { width: 34px; height: 34px; object-fit: contain; }
  .name { margin-top: 7px; font-size: 10px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .library { margin-top: 2px; color: var(--vscode-descriptionForeground); font-size: 9px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .actions { display: flex; justify-content: center; gap: 4px; margin-top: 7px; }
  .actions button { padding: 3px 6px; font-size: 10px; }
  .star { position: absolute; top: 4px; right: 4px; padding: 2px 5px; background: transparent; color: var(--vscode-descriptionForeground); font-size: 14px; }
  .star.active { color: #facc15; }
  .empty { grid-column: 1 / -1; padding: 24px 10px; text-align: center; color: var(--vscode-descriptionForeground); font-size: 12px; line-height: 1.5; }
  .footer { margin-top: 14px; text-align: center; }
  .link { background: transparent; color: var(--vscode-textLink-foreground); }
</style>
</head>
<body>
  <div class="brand">
    <div class="logo"><svg viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="nhg" x1="36" y1="36" x2="220" y2="220" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#A855F7"/><stop offset="50%" stop-color="#6366F1"/><stop offset="100%" stop-color="#38BDF8"/></linearGradient></defs><g fill="url(#nhg)"><rect x="34" y="34" width="80" height="80" rx="22"/><rect x="142" y="34" width="80" height="80" rx="22"/><rect x="34" y="142" width="80" height="80" rx="22"/><rect x="142" y="142" width="80" height="80" rx="22"/><rect x="64" y="102" width="20" height="52"/><rect x="172" y="102" width="20" height="52"/><path d="M98 98 L158 158" stroke="url(#nhg)" stroke-width="20" stroke-linecap="round" fill="none"/></g></svg></div>
    <div><h1>NIconHub</h1><div class="tagline">Every icon. One hub.</div></div>
  </div>
  <div class="hint">Type <code>&lt;NIcon name="ho</code> or <code>nicon:heart</code> in JSX for suggestions, or pick an icon below.</div>
  <div class="controls">
    <input id="search" type="search" placeholder="Search icons… e.g. home, heart, arrow" autocomplete="off">
    <select id="library">
      <option value="">All libraries</option>
      <option value="lucide">Lucide</option>
      <option value="tabler">Tabler</option>
      <option value="mdi">Material Design Icons</option>
      <option value="material-symbols">Material Symbols</option>
      <option value="heroicons">Heroicons</option>
      <option value="ph">Phosphor</option>
      <option value="ri">Remix Icon</option>
      <option value="carbon">Carbon</option>
    </select>
  </div>
  <div class="tabs">
    <button class="tab active" data-tab="all">Icons</button>
    <button class="tab" data-tab="recent">Recent</button>
    <button class="tab" data-tab="favorites">Favorites</button>
  </div>
  <div id="status" class="status">Loading icons…</div>
  <div id="grid" class="grid"></div>
  <div class="footer"><button id="website" class="link">Open NIconHub website</button></div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const searchInput = document.getElementById('search');
  const librarySelect = document.getElementById('library');
  const grid = document.getElementById('grid');
  const status = document.getElementById('status');
  let baseUrl = 'https://niconhub.vercel.app';
  let results = [];
  let recent = [];
  let favorites = [];
  let activeTab = 'all';
  let timer = null;
  let sequence = 0;

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[char]));
  }

  function previewUrl(icon) {
    const params = new URLSearchParams({ icon: icon.id, color: '#a78bfa' });
    return baseUrl + '/api/svg?' + params.toString();
  }

  function visibleIcons() {
    if (activeTab === 'recent') return recent;
    if (activeTab === 'favorites') return favorites;
    return results;
  }

  function render() {
    const icons = visibleIcons();
    const favoriteIds = new Set(favorites.map((icon) => icon.id));
    if (!icons.length) {
      const text = activeTab === 'recent'
        ? 'No recent icons yet. Insert an icon and it will appear here.'
        : activeTab === 'favorites'
          ? 'No favorite icons yet. Tap the star on an icon.'
          : 'No icons found. Try another search.';
      grid.innerHTML = '<div class="empty">' + text + '</div>';
      status.textContent = '';
      return;
    }
    status.textContent = icons.length + ' icon' + (icons.length === 1 ? '' : 's') + ' — click to insert';
    grid.innerHTML = icons.map((icon, index) => {
      const favorite = favoriteIds.has(icon.id);
      return '<div class="card" data-index="' + index + '" title="Insert ' + escapeHtml(icon.id) + '">' +
        '<button class="star ' + (favorite ? 'active' : '') + '" data-action="favorite" data-index="' + index + '" title="Favorite">' + (favorite ? '★' : '☆') + '</button>' +
        '<img src="' + previewUrl(icon) + '" alt="">' +
        '<div class="name">' + escapeHtml(icon.name) + '</div>' +
        '<div class="library">' + escapeHtml(icon.collectionName || icon.prefix) + '</div>' +
        '<div class="actions"><button data-action="insert" data-index="' + index + '">Insert</button>' +
        '<button data-action="copy" data-index="' + index + '">Copy</button></div></div>';
    }).join('');
  }

  function requestSearch() {
    activeTab = 'all';
    document.querySelectorAll('.tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === 'all'));
    status.textContent = 'Searching…';
    vscode.postMessage({ type: 'search', query: searchInput.value, prefix: librarySelect.value });
  }

  searchInput.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(requestSearch, 280);
  });
  librarySelect.addEventListener('change', requestSearch);

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      activeTab = tab.dataset.tab;
      document.querySelectorAll('.tab').forEach((item) => item.classList.toggle('active', item === tab));
      render();
    });
  });

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    const card = event.target.closest('.card');
    if (!card) return;
    const icons = visibleIcons();
    const index = Number((button || card).dataset.index);
    const icon = icons[index];
    if (!icon) return;
    const action = button ? button.dataset.action : 'insert';
    vscode.postMessage({ type: action, icon });
    if (action === 'insert') status.textContent = 'Inserted ' + icon.id;
  });

  document.getElementById('website').addEventListener('click', () => {
    vscode.postMessage({ type: 'openWebsite' });
  });

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (message.type === 'state') {
      baseUrl = message.baseUrl || baseUrl;
      recent = message.recent || [];
      favorites = message.favorites || [];
      render();
    } else if (message.type === 'loading') {
      sequence = message.sequence;
      if (activeTab === 'all') status.textContent = 'Searching…';
    } else if (message.type === 'results') {
      results = message.icons || [];
      if (activeTab === 'all') render();
    } else if (message.type === 'error') {
      status.textContent = message.message;
      grid.innerHTML = '<div class="empty">NIconHub could not be reached.<br>Check internet, then search again.</div>';
    }
  });

  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
  }
}

function activate(context) {
  const sidebar = new IconSidebarProvider(context);
  const selector = [
    { language: 'javascript' },
    { language: 'javascriptreact' },
    { language: 'typescript' },
    { language: 'typescriptreact' },
  ];
  const triggerCharacters = [
    '"',
    "'",
    ':',
    '-',
    ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  ];

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('niconhub.icons', sidebar),
    vscode.languages.registerCompletionItemProvider(
      selector,
      new IconCompletionProvider(context),
      ...triggerCharacters
    ),
    vscode.commands.registerCommand('niconhub.open', async () => {
      await vscode.commands.executeCommand('workbench.view.extension.niconhub');
    }),
    vscode.commands.registerCommand('niconhub.recordUse', async (icon) => {
      const editor = vscode.window.activeTextEditor;
      if (editor) void ensurePackageInstalled(context, editor.document);
      await recordRecent(context, icon);
      sidebar.postState();
    }),
    vscode.commands.registerCommand('niconhub.clearRecent', async () => {
      await context.globalState.update(RECENT_KEY, []);
      sidebar.postState();
      vscode.window.showInformationMessage('NIconHub recent icons cleared.');
    })
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
