import { File, UploadType } from 'expo-file-system';

import { API_URL, ApiError } from '@/lib/api';

const MB = 1024 * 1024;

// The same rules as the server (backend/resources/validators.py) and the website (features/resources/utils.ts).
// The server is the real gatekeeper; checking here only gives the answer at once, before a slow upload.
const ALLOWED = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.txt', '.jpg', '.jpeg', '.png', '.mp4'];
const MAX_DOCUMENT_MB = 10;
const MAX_VIDEO_MB = 100;

export type FileProblem = { key: 'file_type_not_allowed' } | { key: 'file_empty' } | { key: 'file_too_large_limit'; size: string; limit: number };

// null = the file is fine; otherwise the translation key (and numbers) of what is wrong.
export function checkMaterialFile(file: File): FileProblem | null {
  const dot = file.name.lastIndexOf('.');
  const extension = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  if (!ALLOWED.includes(extension)) return { key: 'file_type_not_allowed' };
  if (file.size === 0) return { key: 'file_empty' };
  const limit = extension === '.mp4' ? MAX_VIDEO_MB : MAX_DOCUMENT_MB;
  if (file.size > limit * MB) return { key: 'file_too_large_limit', size: (file.size / MB).toFixed(1), limit };
  return null;
}

// Open the phone's file chooser. Returns the chosen file, or null when the person closed it.
// mimeTypes narrows what can be chosen, for example 'image/*' for pictures only.
export async function pickFile(mimeTypes?: string | string[]): Promise<File | null> {
  const picked = await File.pickFileAsync(mimeTypes ? { mimeTypes } : undefined);
  return picked.canceled ? null : picked.result;
}

// Send ONE file with some text fields, the way a web form does ("multipart/form-data").
// The phone streams the file from its storage, so a big video is not loaded into memory first.
//   path    for example "/api/resources/materials/"
//   method  POST for a new thing, PATCH to change one
//   fields  the text fields that travel with the file (title, description...)
// A refused upload throws an ApiError carrying the server's answer, so friendlyError() can show the reason.
export async function uploadFile<T>(
  file: File,
  path: string,
  method: 'POST' | 'PATCH',
  fields: Record<string, string>,
  token: string | null,
  onProgress?: (percent: number) => void,
  fieldName = 'file', // the name the server gives the file: "file" for a material, "photo" for an event's image
): Promise<T> {
  let result;
  try {
    result = await file.upload(`${API_URL}${path}`, {
      httpMethod: method,
      uploadType: UploadType.MULTIPART,
      fieldName,
      mimeType: file.type || undefined,
      parameters: fields,
      headers: { Accept: 'application/json', ...(token ? { Authorization: `JWT ${token}` } : {}) },
      onProgress: onProgress ? ({ bytesSent, totalBytes }) => onProgress(totalBytes > 0 ? Math.round((bytesSent * 100) / totalBytes) : 0) : undefined,
    });
  } catch {
    throw new ApiError(0, ''); // no answer at all (no network, the upload was cut)
  }
  let data: unknown = null;
  try {
    data = result.body ? JSON.parse(result.body) : null;
  } catch {
    data = result.body;
  }
  // file.upload() does not throw for 400 or 403: we must look at the status ourselves.
  if (result.status < 200 || result.status >= 300) throw new ApiError(result.status, '', data);
  return data as T;
}
