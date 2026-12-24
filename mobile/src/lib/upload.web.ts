import type { File as PhoneFile } from 'expo-file-system';

import { API_URL, ApiError } from '@/lib/api';

// The BROWSER version of upload.ts. The screens were written for the phone's file object (name, size, type, uri),
// so a file chosen in the browser is wrapped to look the same; the real browser file rides along in `browserFile`.
type Wrapped = { name: string; size: number; type: string; uri: string; browserFile: globalThis.File };

const MB = 1024 * 1024;
const ALLOWED = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.txt', '.jpg', '.jpeg', '.png', '.mp4'];
const MAX_DOCUMENT_MB = 10;
const MAX_VIDEO_MB = 100;

export type FileProblem = { key: 'file_type_not_allowed' } | { key: 'file_empty' } | { key: 'file_too_large_limit'; size: string; limit: number };

// The same rules as upload.ts (and as the server): type, not empty, size.
export function checkMaterialFile(file: PhoneFile): FileProblem | null {
  const dot = file.name.lastIndexOf('.');
  const extension = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!ALLOWED.includes(extension)) return { key: 'file_type_not_allowed' };
  if (file.size === 0) return { key: 'file_empty' };
  const limit = extension === '.mp4' ? MAX_VIDEO_MB : MAX_DOCUMENT_MB;
  if (file.size > limit * MB) return { key: 'file_too_large_limit', size: (file.size / MB).toFixed(1), limit };
  return null;
}

// Open the browser's file chooser: a hidden <input type="file"> is made and "clicked".
// Returns the chosen file, or null when the person closed the chooser.
export function pickFile(mimeTypes?: string | string[]): Promise<PhoneFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (mimeTypes) input.accept = Array.isArray(mimeTypes) ? mimeTypes.join(',') : mimeTypes;
    input.onchange = () => {
      const chosen = input.files?.[0];
      if (!chosen) return resolve(null);
      const wrapped: Wrapped = { name: chosen.name, size: chosen.size, type: chosen.type, uri: URL.createObjectURL(chosen), browserFile: chosen };
      resolve(wrapped as unknown as PhoneFile);
    };
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

// Send ONE file with some text fields as a web form. The same promise as upload.ts: the server's answer, or an
// ApiError that carries the server's reason. (A browser's fetch gives no progress, so the percent jumps to 100.)
export async function uploadFile<T>(
  file: PhoneFile,
  path: string,
  method: 'POST' | 'PATCH',
  fields: Record<string, string>,
  token: string | null,
  onProgress?: (percent: number) => void,
  fieldName = 'file',
): Promise<T> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  const wrapped = file as unknown as Wrapped;
  form.append(fieldName, wrapped.browserFile, wrapped.name);

  let response: Response;
  try {
    // no Content-Type header: the browser writes it itself, with the form's boundary
    response = await fetch(`${API_URL}${path}`, { method, body: form, headers: { Accept: 'application/json', ...(token ? { Authorization: `JWT ${token}` } : {}) } });
  } catch {
    throw new ApiError(0, '');
  }
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) throw new ApiError(response.status, '', data);
  onProgress?.(100);
  return data as T;
}
