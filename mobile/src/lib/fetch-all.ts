import { API_URL, apiRequest } from '@/lib/api';

// Read EVERY page of a server list (the server sends 20 at a time) and give one list back.
// Use it for short lists that a screen needs whole (courses, departments...), never for the thousand users.
// `maxPages` stops a runaway loop.
export async function fetchAll<T>(path: string, token: string | null, maxPages = 25): Promise<T[]> {
  const rows: T[] = [];
  let next: string | null = path;
  for (let page = 0; next && page < maxPages; page++) {
    const data: T[] | { results?: T[]; next?: string | null } = await apiRequest(next, { token });
    if (Array.isArray(data)) return data;
    rows.push(...(data.results ?? []));
    // the server gives the next page as a full address; apiRequest wants only the part after the host
    next = data.next ? (data.next.startsWith(API_URL) ? data.next.slice(API_URL.length) : data.next) : null;
  }
  return rows;
}
