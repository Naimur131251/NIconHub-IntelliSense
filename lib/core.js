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

const REACT_LANGUAGES = [
  'javascript',
  'javascriptreact',
  'typescript',
  'typescriptreact',
];

const UNIVERSAL_LANGUAGES = [
  'html',
  'vue',
  'vue-html',
  'svelte',
  'astro',
  'angular-html',
  'php',
  'blade',
  'erb',
  'django-html',
  'jinja',
  'jinja-html',
  'handlebars',
  'twig',
  'liquid',
  'ejs',
];

const SUPPORTED_LANGUAGES = [...REACT_LANGUAGES, ...UNIVERSAL_LANGUAGES];

function snippetFormatForLanguage(languageId, text = '') {
  const language = String(languageId || '').toLowerCase();
  if (UNIVERSAL_LANGUAGES.includes(language)) return 'universal';
  if (REACT_LANGUAGES.includes(language)) {
    // Angular components live in TypeScript files, but their templates use
    // ordinary HTML. Do not insert a React component into those files.
    if (
      (language === 'javascript' || language === 'typescript') &&
      /@Component\s*\(/.test(String(text || '')) &&
      !/\bNIcon\b/.test(String(text || ''))
    ) {
      return 'universal';
    }
    return 'react';
  }
  return 'universal';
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

  const urlMatch = line.match(
    /\/api\/svg\?[^"'<>\s]*\bicon=([a-zA-Z0-9:_-]*)$/i
  );
  if (urlMatch) {
    return {
      type: 'url',
      query: urlMatch[1].toLowerCase(),
      replaceStart: line.length - urlMatch[1].length,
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

function mergeUniqueIcons(existing, incoming) {
  const seen = new Set();
  const merged = [];
  for (const raw of [...(existing || []), ...(incoming || [])]) {
    const icon = normalizeIcon(raw);
    if (!icon || seen.has(icon.id)) continue;
    seen.add(icon.id);
    merged.push(icon);
  }
  return merged;
}

function iconNameMatchesQuery(name, query) {
  const iconName = String(name || '').toLowerCase();
  const tokens = String(query || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => iconName.includes(token));
}

function chunkValues(values, size) {
  const chunkSize = Math.max(1, Number(size) || 1);
  const chunks = [];
  for (let index = 0; index < (values || []).length; index += chunkSize) {
    chunks.push(values.slice(index, index + chunkSize));
  }
  return chunks;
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

function universalIconSnippet(iconId, settings = {}) {
  const size = Number(settings.defaultSize) > 0 ? Number(settings.defaultSize) : 24;
  const baseUrl = String(settings.baseUrl || 'https://niconhub.vercel.app').replace(/\/+$/, '');
  const params = new URLSearchParams({ icon: iconId });
  const color = String(settings.defaultColor || '').trim();
  const className = String(settings.defaultClassName || '').trim();
  if (color) params.set('color', color);

  const attributes = [
    `src="${baseUrl}/api/svg?${params.toString()}"`,
    `width="${size}"`,
    `height="${size}"`,
    'alt=""',
  ];
  if (className) attributes.push(`class="${escapeHtml(className)}"`);
  return `<img ${attributes.join(' ')} />`;
}

function snippetForFormat(iconId, settings = {}, format = 'react') {
  return format === 'universal'
    ? universalIconSnippet(iconId, settings)
    : iconSnippet(iconId, settings);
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
  REACT_LANGUAGES,
  UNIVERSAL_LANGUAGES,
  SUPPORTED_LANGUAGES,
  normalizeIcon,
  mergeUniqueIcons,
  iconNameMatchesQuery,
  chunkValues,
  snippetFormatForLanguage,
  parseCompletionContext,
  splitQuery,
  rankIcons,
  iconSnippet,
  universalIconSnippet,
  snippetForFormat,
  findImportInsert,
  escapeHtml,
};
