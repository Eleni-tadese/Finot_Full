// A small shelf to pass one object from a list screen to the screen that opens on top of it.
// Why: an address (/manage/user?id=5) can carry only short text, and the list already HAS the whole person,
// so asking the server again would be a wasted request. The list puts the object on the shelf, the next screen
// takes it by its id. The shelf lives in memory only: it is empty again when the app restarts.
const shelf = new Map<string, unknown>();

export function put(kind: string, id: number | string, value: unknown): void {
  shelf.set(`${kind}:${id}`, value);
}

export function take<T>(kind: string, id: number | string | undefined): T | null {
  return id === undefined ? null : ((shelf.get(`${kind}:${id}`) as T | undefined) ?? null);
}
