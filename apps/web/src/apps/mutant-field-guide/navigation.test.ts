import { expect, it } from 'vitest';

import { pageLink, paginate, verdict } from './navigation';

it('keeps the shelf within bounds, including the last partial page and an empty search', () => {
  const specimens = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  expect(paginate(specimens, '0')).toEqual({ page: 1, pages: 2, items: specimens.slice(0, 6) });
  expect(paginate(specimens, '99')).toEqual({ page: 2, pages: 2, items: ['g'] });
  expect(paginate([], null)).toEqual({ page: 1, pages: 1, items: [] });
});

it('keeps the project and search when paging and omits defaults on the first page', () => {
  const shelf = '/mutant-field-guide/apps/web';
  const query = 'paint & scatter';
  expect(pageLink(shelf, 1)).toBe(shelf);
  const first = new URL(pageLink(shelf, 1, query), 'https://example.org');
  const next = new URL(pageLink(shelf, 2, query), first);
  expect(first.searchParams.get('q')).toBe(query);
  expect(first.searchParams.has('page')).toBe(false);
  expect(next.pathname).toBe(shelf);
  expect(next.searchParams.get('q')).toBe(query);
  expect(next.searchParams.get('page')).toBe('2');
});

it('labels missed mutants as survived and capitalizes other recorded outcomes', () => {
  expect(verdict('missed')).toBe('Survived');
  expect(verdict('caught')).toBe('Caught');
  expect(verdict('untested')).toBe('Untested');
});
