'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  SUPPORTED_LANGUAGES,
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
} = require('../lib/core');

test('detects icon query inside NIcon name prop', () => {
  assert.deepEqual(parseCompletionContext('  <NIcon name="ho'), {
    type: 'name',
    query: 'ho',
    replaceStart: 15,
  });
  assert.equal(parseCompletionContext('<NIcon size={24} name={"lucide:ho').query, 'lucide:ho');
});

test('detects nicon shortcut and ignores ordinary text', () => {
  assert.deepEqual(parseCompletionContext('<div>nicon:heart'), {
    type: 'shortcut',
    query: 'heart',
    replaceStart: 5,
  });
  assert.equal(parseCompletionContext('const home = "house"'), null);
  assert.equal(parseCompletionContext('<div>home'), null);
});

test('detects icon query inside an existing NIconHub SVG URL', () => {
  const line = '<img src="https://niconhub.vercel.app/api/svg?icon=lucide:ho';
  assert.deepEqual(parseCompletionContext(line), {
    type: 'url',
    query: 'lucide:ho',
    replaceStart: line.length - 'lucide:ho'.length,
  });
});

test('chooses React or universal format from the file language', () => {
  for (const language of ['javascriptreact', 'typescriptreact', 'javascript', 'typescript']) {
    assert.equal(snippetFormatForLanguage(language), 'react', language);
  }
  for (const language of [
    'html', 'vue', 'svelte', 'astro', 'angular-html', 'php', 'blade',
    'erb', 'django-html', 'jinja-html', 'handlebars', 'twig', 'liquid', 'ejs',
  ]) {
    assert.equal(snippetFormatForLanguage(language), 'universal', language);
    assert.ok(SUPPORTED_LANGUAGES.includes(language), language);
  }
  assert.equal(
    snippetFormatForLanguage('typescript', '@Component({ template: `<p></p>` })'),
    'universal'
  );
  assert.equal(snippetFormatForLanguage('unknown-language'), 'universal');
});

test('merges paginated icons without duplicates', () => {
  const merged = mergeUniqueIcons(
    [{ id: 'lucide:home' }, { id: 'mdi:home' }],
    [{ id: 'mdi:home' }, { id: 'tabler:home' }, { id: 'bad id' }]
  );
  assert.deepEqual(merged.map((icon) => icon.id), [
    'lucide:home',
    'mdi:home',
    'tabler:home',
  ]);
});

test('matches collection icon names for beyond-cap search', () => {
  assert.equal(iconNameMatchesQuery('arrow-right-circle', 'arrow right'), true);
  assert.equal(iconNameMatchesQuery('arrow-left', 'arrow right'), false);
  assert.equal(iconNameMatchesQuery('home', ''), false);
});

test('chunks library prefixes for batch search', () => {
  assert.deepEqual(chunkValues(['a', 'b', 'c', 'd', 'e'], 2), [
    ['a', 'b'],
    ['c', 'd'],
    ['e'],
  ]);
});

test('splits library-prefixed queries', () => {
  assert.deepEqual(splitQuery('lucide:home'), { prefix: 'lucide', term: 'home' });
  assert.deepEqual(splitQuery('home'), { prefix: '', term: 'home' });
});

test('ranks favorites, recent, preferred libraries, and exact matches first', () => {
  const icons = [
    { id: 'mdi:home', collection: { name: 'Material Design Icons' } },
    { id: 'lucide:home', collection: { name: 'Lucide' } },
    { id: 'tabler:home', collection: { name: 'Tabler' } },
    { id: 'lucide:house', collection: { name: 'Lucide' } },
  ];
  const ranked = rankIcons(icons, 'home', {
    preferredLibraries: ['lucide', 'tabler'],
    recentIds: ['tabler:home'],
    favoriteIds: ['mdi:home'],
  });
  assert.deepEqual(
    ranked.map((icon) => icon.id),
    ['mdi:home', 'tabler:home', 'lucide:home', 'lucide:house']
  );
});

test('builds configured NIcon snippet', () => {
  assert.equal(
    iconSnippet('lucide:home', { defaultSize: 20, defaultColor: '#fff', defaultClassName: 'text-red-500' }),
    '<NIcon name="lucide:home" size={20} color="#fff" className="text-red-500" />'
  );
});

test('builds configured universal img snippet', () => {
  assert.equal(
    universalIconSnippet('lucide:home', {
      baseUrl: 'https://niconhub.vercel.app/',
      defaultSize: 32,
      defaultColor: '#ff0000',
      defaultClassName: 'icon "large"',
    }),
    '<img src="https://niconhub.vercel.app/api/svg?icon=lucide%3Ahome&color=%23ff0000" width="32" height="32" alt="" class="icon &quot;large&quot;" />'
  );
  assert.equal(
    snippetForFormat('mdi:heart', { defaultSize: 24 }, 'universal'),
    '<img src="https://niconhub.vercel.app/api/svg?icon=mdi%3Aheart" width="24" height="24" alt="" />'
  );
  assert.equal(
    snippetForFormat('mdi:heart', { defaultSize: 24 }, 'react'),
    '<NIcon name="mdi:heart" size={24} />'
  );
});

test('finds import insertion after use client and existing imports', () => {
  const source = '"use client";\n\nimport React from "react";\nimport {\n  useState\n} from "react";\n\nexport default function Page() {}';
  assert.deepEqual(findImportInsert(source), {
    line: 6,
    text: 'import { NIcon } from "niconhub";\n',
  });
  assert.equal(findImportInsert('import { NIcon } from "niconhub";'), null);
});
