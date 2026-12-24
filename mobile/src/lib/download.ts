import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { API_URL } from '@/lib/api';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Download an Excel file that the server builds (the website's "Export to Excel") and open the phone's Share window,
// so the person can save it, open it in a spreadsheet app or send it by Telegram or email.
//
//   path     the address under /api/analytics/export/, for example "course-attendance/<id>/" or "families/";
//            a path that starts with "/" is taken as it is (for example "/api/admin-console/users/export/?role=...")
//   fileName the name the file gets on the phone, for example "course-attendance.xlsx"
//
// The file goes to the app's CACHE folder (the phone may delete it later: it can always be downloaded again).
// A refused or failed request throws (File.downloadFileAsync rejects when the answer is not 2xx).
export async function downloadAndShareExcel(path: string, fileName: string, token: string | null, dialogTitle?: string): Promise<void> {
  const target = new File(Paths.cache, fileName);
  const address = path.startsWith('/') ? `${API_URL}${path}` : `${API_URL}/api/analytics/export/${path}`;
  const file = await File.downloadFileAsync(address, target, {
    headers: token ? { Authorization: `JWT ${token}` } : {},
    idempotent: true, // an older copy with the same name is replaced
  });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('sharing-unavailable');
  }
  await Sharing.shareAsync(file.uri, { mimeType: XLSX, UTI: 'org.openxmlformats.spreadsheetml.sheet', dialogTitle });
}
