export const guidePath = '/mutant-field-guide';

export const pageSize = 6;

export function paginate<T>(items: readonly T[], requested: string | null) {
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(requested)) || 1));
  return { page, pages, items: items.slice((page - 1) * pageSize, page * pageSize) };
}

export function pageLink(path: string, page: number, query = '') {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (page > 1) params.set('page', String(page));
  return params.size ? path + '?' + params.toString() : path;
}

export function verdict(outcome: string) {
  return outcome === 'missed' ? 'Survived' : outcome.charAt(0).toUpperCase() + outcome.slice(1);
}
