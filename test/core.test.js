'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parseCompletionContext,
  splitQuery,
  rankIcons,
  iconSnippet,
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

test('finds import insertion after use client and existing imports', () => {
  const source = '"use client";\n\nimport React from "react";\nimport {\n  useState\n} from "react";\n\nexport default function Page() {}';
  assert.deepEqual(findImportInsert(source), {
    line: 6,
    text: 'import { NIcon } from "niconhub";\n',
  });
  assert.equal(findImportInsert('import { NIcon } from "niconhub";'), null);
});
