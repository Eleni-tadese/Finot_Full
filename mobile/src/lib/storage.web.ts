import type { MyBadge, TokenPair } from '@/lib/types';

// The BROWSER version of storage.ts. Expo picks this file instead of storage.ts when the app runs as a web page
// (the ".web" in the name does that), so no other file has to know the difference.
//
// A phone has a secure store (Android Keystore); a browser does not. Here the browser's own localStorage is used,
// the same place where the Finot website keeps its sign-in. It is less protected than a phone's secure store:
// anybody who can use this browser profile is signed in. That is the normal rule for a website.
//
// Every function has the same name and the same answer as in storage.ts.

const ACCESS_KEY = 'finot_access_token';
const REFRESH_KEY = 'finot_refresh_token';
const LANGUAGE_KEY = 'finot_language';
const BADGE_KEY = 'finot_badge';

// localStorage can be switched off (private mode, or while the page is prepared on the server): never crash on it.
function read(key: string): string | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
  } catch {
    // nothing to do: the person stays signed in until the page is closed
  }
}

function remove(key: string): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(key);
  } catch {
    // nothing to do
  }
}

export async function saveTokens(tokens: TokenPair): Promise<void> {
  write(ACCESS_KEY, tokens.access);
  write(REFRESH_KEY, tokens.refresh);
}

export async function loadTokens(): Promise<TokenPair | null> {
  const access = read(ACCESS_KEY);
  const refresh = read(REFRESH_KEY);
  return access && refresh ? { access, refresh } : null;
}

export async function clearTokens(): Promise<void> {
  remove(ACCESS_KEY);
  remove(REFRESH_KEY);
}

export async function saveLanguage(code: string): Promise<void> {
  write(LANGUAGE_KEY, code);
}

export async function loadLanguage(): Promise<string | null> {
  return read(LANGUAGE_KEY);
}

export async function saveBadge(badge: MyBadge): Promise<void> {
  write(BADGE_KEY, JSON.stringify(badge));
}

export async function loadBadge(): Promise<MyBadge | null> {
  const raw = read(BADGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MyBadge;
  } catch {
    return null;
  }
}

export async function clearBadge(): Promise<void> {
  remove(BADGE_KEY);
}
