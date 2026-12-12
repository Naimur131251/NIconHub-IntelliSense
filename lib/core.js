'use strict';

const POPULAR_ICONS = [
  'lucide:home',
  'lucide:heart',
  'lucide:settings',
  'lucide:user',
  'lucide:search',
  'lucide:arrow-right',
  'lucide:star',
  'lucide:mail',
  'lucide:calendar',
  'lucide:shopping-cart',
  'lucide:menu',
  'lucide:x',
  'lucide:check',
  'lucide:plus',
  'lucide:download',
  'lucide:trash-2',
].map((id) => normalizeIcon({ id }));

const POPULAR_IDS = new Map(POPULAR_ICONS.map((icon, index) => [icon.id, index]));
const COMMON_NAMES = new Set([
  'home', 'heart', 'settings', 'user', 'users', 'search', 'arrow-right', 'arrow-left',
  'star', 'mail', 'calendar', 'shopping-cart', 'menu', 'x', 'check', 'plus', 'minus',
  'download', 'upload', 'trash', 'trash-2', 'edit', 'eye', 'lock', 'globe', 'phone',
  'map-pin', 'clock', 'bell', 'camera', 'image', 'file', 'folder', 'send', 'share',
  'bookmark', 'filter', 'chevron-down', 'chevron-right', 'external-link', 'info',
]);

function normalizeIcon(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim().toLowerCase();
  const match = id.match(/^([a-z0-9-]+):([a-z0-9-]+)$/);
  if (!match) return null;
  const collection = raw.collection && typeof raw.collection === 'object' ? raw.collection : {};
  const license = collection.license && typeof collection.license === 'object' ? collection.license : {};
  const author = collection.author && typeof collection.author === 'object' ? collection.author : {};
  return {
    id,
    prefix: String(raw.prefix || match[1]).toLowerCase(),
    name: String(raw.name || match[2]).toLowerCase(),
    collectionName: String(raw.collectionName || collection.name || match[1]),
    license: String(raw.license || license.title || license.spdx || ''),
    author: String(raw.author || author.name || ''),
  };
}

function parseCompletionContext(linePrefix) {
  const line = String(linePrefix || '');

  const nameMatch = line.match(
    /<NIcon\b[^<>]*?\bname\s*=\s*(?:\{\s*)?(["'])([a-zA-Z0-9:_-]*)$/
  );
  if (nameMatch) {
    return {
      type: 'name',
      query: nameMatch[2].toLowerCase(),
      replaceStart: line.length - nameMatch[2].length,
    };
  }

  const shortcutMatch = line.match(/(?:^|[\s({\[>])nicon:([a-zA-Z0-9-]*)$/i);
  if (shortcutMatch) {
    const token = `nicon:${shortcutMatch[1]}`;
    return {
      type: 'shortcut',
      query: shortcutMatch[1].toLowerCase(),
      replaceStart: line.length - token.length,
    };
  }

  return null;
}

function splitQuery(query) {
  const value = String(query || '').trim().toLowerCase();
  const colon = value.indexOf(':');
  if (colon <= 0) return { prefix: '', term: value };
  return {
    prefix: value.slice(0, colon),
    term: value.slice(colon + 1),
  };
}

function rankIcons(icons, query, options = {}) {
  const { term, prefix } = splitQuery(query);
  const preferred = Array.isArray(options.preferredLibraries)
    ? options.preferredLibraries.map((item) => String(item).toLowerCase())
    : [];
  const recent = new Set((options.recentIds || []).map((item) => String(item).toLowerCase()));
  const favorites = new Set((options.favoriteIds || []).map((item) => String(item).toLowerCase()));

  const seen = new Set();
  return (icons || [])
    .map(normalizeIcon)
    .filter((icon) => {
      if (!icon || seen.has(icon.id)) return false;
      seen.add(icon.id);
      return !prefix || icon.prefix === prefix;
    })
    .map((icon, index) => {
      let score = index / 1000;
      if (favorites.has(icon.id)) score -= 300;
      if (recent.has(icon.id)) score -= 200;
      const preferredIndex = preferred.indexOf(icon.prefix);
      if (preferredIndex >= 0) score -= 50 - preferredIndex;
      if (POPULAR_IDS.has(icon.id)) score -= 15 - POPULAR_IDS.get(icon.id) * 0.1;
      if (COMMON_NAMES.has(icon.name)) score -= 8;
      if (term) {
        if (icon.name === term) score -= 40;
        else if (icon.name.startsWith(term)) score -= 25;
        else if (icon.name.includes(term)) score -= 10;
        if (icon.id === `${prefix}:${term}`) score -= 20;
      }
      return { icon, score };
    })
    .sort((a, b) => a.score - b.score)
    .map((entry) => entry.icon);
}

function iconSnippet(iconId, settings = {}) {
  const size = Number(settings.defaultSize) > 0 ? Number(settings.defaultSize) : 24;
  const parts = [`name="${iconId}"`, `size={${size}}`];
  const color = String(settings.defaultColor || '').trim();
  const className = String(settings.defaultClassName || '').trim();
  if (color) parts.push(`color="${color.replace(/"/g, '')}"`);
  if (className) parts.push(`className="${className.replace(/"/g, '')}"`);
  return `<NIcon ${parts.join(' ')} />`;
}

function findImportInsert(text) {
  const source = String(text || '');
  if (/import\s+(?:\{[^}]*\bNIcon\b[^}]*\}|NIcon\b)[\s\S]*?from\s+["']niconhub["']/.test(source)) {
    return null;
  }

  const lines = source.split(/\r?\n/);
  let insertLine = 0;

  for (let i = 0; i < Math.min(lines.length, 120); i += 1) {
    const line = lines[i].trim();
    if (/^["']use (client|server)["'];?$/.test(line)) {
      insertLine = i + 1;
      continue;
    }
    if (/^import\b/.test(line)) {
      // Find the end of this import statement, including multi-line imports.
      let end = i;
      while (end < lines.length && !/;\s*$/.test(lines[end]) && !/from\s+["'][^"']+["']\s*$/.test(lines[end])) {
        end += 1;
      }
      insertLine = Math.min(end + 1, lines.length);
      i = end;
      continue;
    }
    if (line && insertLine === 0) break;
    if (line && !/^["']use (client|server)["'];?$/.test(line)) break;
  }

  return {
    line: insertLine,
    text: 'import { NIcon } from "niconhub";\n',
  };
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

module.exports = {
  POPULAR_ICONS,
  normalizeIcon,
  parseCompletionContext,
  splitQuery,
  rankIcons,
  iconSnippet,
  findImportInsert,
  escapeHtml,
};
