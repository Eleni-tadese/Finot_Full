// Some server lists come as a plain list, others in pages ({ results: [...] }). This gives the list either way,
// so a screen does not have to know which one it got.
export function asList<T>(data: T[] | { results?: T[] } | null | undefined): T[] {
  if (!data) return [];
  return Array.isArray(data) ? data : (data.results ?? []);
}
