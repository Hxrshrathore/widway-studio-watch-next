import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPublicPageMeta,
  getPublicRouteUrl,
  isPublicPageId,
  parsePublicRouteFromSearch,
  PUBLIC_PAGES,
} from './publicPages';

test('recognizes all required npm package public page slugs', () => {
  const expected = ['registry', 'pricing', 'mcp', 'changelog', 'faq', 'security', 'privacy', 'terms', 'license'];
  assert.deepEqual(
    PUBLIC_PAGES.map((p) => p.id),
    expected
  );
  for (const id of expected) {
    assert.equal(isPublicPageId(id), true);
    assert.ok(getPublicPageMeta(id as (typeof PUBLIC_PAGES)[number]['id']).title.length > 0);
  }
  assert.equal(isPublicPageId('unknown-page'), false);
  assert.equal(isPublicPageId(null), false);
});

test('parses and builds public page query URLs consistently', () => {
  assert.equal(parsePublicRouteFromSearch('?page=security'), 'security');
  assert.equal(parsePublicRouteFromSearch('?page=license'), 'license');
  assert.equal(parsePublicRouteFromSearch('?view=docs'), 'docs');
  assert.equal(parsePublicRouteFromSearch('?view=overview'), null);
  assert.equal(parsePublicRouteFromSearch(''), null);

  assert.equal(getPublicRouteUrl('landing'), '/');
  assert.equal(getPublicRouteUrl('docs'), '/?view=docs');
  assert.equal(getPublicRouteUrl('changelog'), '/?page=changelog');
});
