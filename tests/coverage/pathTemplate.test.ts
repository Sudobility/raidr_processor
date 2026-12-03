import { expect, test } from 'bun:test';
import {
  toPathTemplate,
  endpointKey,
  specializeTemplate,
} from '../../src/coverage/pathTemplate';

test('specializeTemplate restores a leading numeric API version', () => {
  // resy's constant API version: every call used /3/, so {id} is not a variable.
  expect(
    specializeTemplate('/{id}/venuesearch/search', [
      '/3/venuesearch/search',
      '/3/venuesearch/search',
    ])
  ).toBe('/3/venuesearch/search');
  // A dotted version (Twitter-style /1.1/) is restored too.
  expect(specializeTemplate('/{id}/x', ['/1.1/x'])).toBe('/1.1/x');
});

test('specializeTemplate restores a version even from a single observed call', () => {
  // The crawl may hit a version prefix once; a leading bare integer is a
  // version, so one sample is enough.
  expect(specializeTemplate('/{id}/announcements', ['/2/announcements'])).toBe(
    '/2/announcements'
  );
});

test('specializeTemplate keeps a DEEP numeric id a parameter, even seen once', () => {
  // The key generality guard: a resource id deeper in the path must not freeze
  // into whatever single value the crawl happened to see.
  expect(specializeTemplate('/users/{id}', ['/users/42'])).toBe('/users/{id}');
  expect(specializeTemplate('/api/orders/{id}', ['/api/orders/42'])).toBe(
    '/api/orders/{id}'
  );
});

test('specializeTemplate restores the version but keeps the deeper id', () => {
  expect(
    specializeTemplate('/{id}/users/{id}', ['/3/users/42', '/3/users/43'])
  ).toBe('/3/users/{id}');
});

test('specializeTemplate keeps a leading segment that varied', () => {
  // Two versions observed under one key → ambiguous, stay a parameter.
  expect(specializeTemplate('/{id}/x', ['/3/x', '/4/x'])).toBe('/{id}/x');
});

test('specializeTemplate ignores a non-numeric leading placeholder', () => {
  expect(specializeTemplate('/{uuid}/x', ['/abc123-de/x'])).toBe('/{uuid}/x');
});

test('specializeTemplate leaves a template with no samples untouched', () => {
  expect(specializeTemplate('/{id}/x', [])).toBe('/{id}/x');
});

test('replaces numeric ids', () => {
  expect(toPathTemplate('/api/users/1138')).toBe('/api/users/{id}');
});

test('replaces uuids with a distinct marker', () => {
  expect(toPathTemplate('/api/users/550e8400-e29b-41d4-a716-446655440000')).toBe(
    '/api/users/{uuid}'
  );
});

test('replaces long hex and base64-ish segments', () => {
  expect(toPathTemplate('/files/a3f5c9e1b2d4a6f8c0e2b4d6a8f0c2e4')).toBe(
    '/files/{hash}'
  );
});

test('keeps ordinary words', () => {
  expect(toPathTemplate('/api/users/me')).toBe('/api/users/me');
  expect(toPathTemplate('/api/users/current-user')).toBe('/api/users/current-user');
});

test('keeps version segments that merely contain digits', () => {
  expect(toPathTemplate('/api/v2/orders/9/items')).toBe('/api/v2/orders/{id}/items');
});

test('handles root and trailing slashes', () => {
  expect(toPathTemplate('/')).toBe('/');
  expect(toPathTemplate('/api/users/')).toBe('/api/users/');
});

test('endpointKey combines method and templated path from a full URL', () => {
  expect(endpointKey('GET', 'https://example.com/api/users/1138?page=2')).toBe(
    'GET /api/users/{id}'
  );
});

test('endpointKey ignores query strings so pagination does not fragment counts', () => {
  expect(endpointKey('GET', 'https://example.com/api/users?page=1')).toBe(
    endpointKey('GET', 'https://example.com/api/users?page=99')
  );
});

test('endpointKey tolerates a malformed URL by returning it verbatim', () => {
  expect(endpointKey('GET', 'not a url')).toBe('GET not a url');
});
