import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPublicPageMeta,
  getPublicRouteUrl,
  isPublicPageId,
  parsePublicRouteFromLocation,
  parsePublicRouteFromSearch,
  PUBLIC_PAGES,
} from './publicPages';

test('recognizes all required npm package public page slugs', () => {
  const expected = [
    'registry',
    'pricing',
    'mcp',
    'changelog',
    'faq',
    'security',
    'privacy',
    'terms',
    'refund',
    'shipping',
    'contact',
    'license',
  ];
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

test('parses and builds clean public page URLs consistently', () => {
  assert.equal(parsePublicRouteFromSearch('?page=security'), 'security');
  assert.equal(parsePublicRouteFromSearch('?page=license'), 'license');
  assert.equal(parsePublicRouteFromSearch('?view=docs'), 'docs');
  assert.equal(parsePublicRouteFromSearch('?view=overview'), null);
  assert.equal(parsePublicRouteFromSearch(''), null);

  assert.equal(parsePublicRouteFromLocation('/pricing', ''), 'pricing');
  assert.equal(parsePublicRouteFromLocation('/docs', '?tab=selfhost'), 'docs');
  assert.equal(parsePublicRouteFromLocation('/', '?page=registry'), 'registry');
  assert.equal(parsePublicRouteFromLocation('/', '?page=mcp'), 'mcp');

  assert.equal(getPublicRouteUrl('landing'), '/');
  assert.equal(getPublicRouteUrl('docs'), '/docs');
  assert.equal(getPublicRouteUrl('pricing'), '/pricing');
  assert.equal(getPublicRouteUrl('changelog'), '/changelog');
  assert.equal(getPublicRouteUrl('security'), '/security');
  assert.equal(getPublicRouteUrl('privacy'), '/privacy');
  assert.equal(getPublicRouteUrl('terms'), '/terms');
  assert.equal(getPublicRouteUrl('refund'), '/refund');
  assert.equal(getPublicRouteUrl('shipping'), '/shipping');
  assert.equal(getPublicRouteUrl('contact'), '/contact');
  assert.equal(getPublicRouteUrl('license'), '/license');
  assert.equal(getPublicRouteUrl('faq'), '/faq');
  // Keep /registry and /mcp query-routed so API protocol handlers aren't shadowed
  assert.equal(getPublicRouteUrl('registry'), '/?page=registry');
  assert.equal(getPublicRouteUrl('mcp'), '/?page=mcp');
});
