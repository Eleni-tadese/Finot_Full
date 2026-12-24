import { API_URL } from '@/lib/api';

// The BROWSER version of download.ts: the same Excel files, saved with the browser's own download.
// (A browser has no "Share window"; the file lands in the Downloads folder, as on the Finot website.)
//   path     under /api/analytics/export/, or a full path starting with "/"
//   fileName the name the downloaded file gets
export async function downloadAndShareExcel(path: string, fileName: string, token: string | null, _dialogTitle?: string): Promise<void> {
  const address = path.startsWith('/') ? `${API_URL}${path}` : `${API_URL}/api/analytics/export/${path}`;
  const response = await fetch(address, { headers: token ? { Authorization: `JWT ${token}` } : {} });
  if (!response.ok) throw new Error(`download failed: ${response.status}`); // a refused request must not save an error page as .xlsx
  saveBlob(await response.blob(), fileName);
}

// Hand a piece of data to the browser as a file: a hidden link is made, "clicked", and thrown away.
export function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
