import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

// Put a text the APP built (a page of slips, a CSV list) into a file in the cache and open the phone's Share
// window, so it can be printed, saved or sent. Nothing leaves the phone until the person chooses where to send it.
export async function shareText(content: string, fileName: string, mimeType: string, dialogTitle?: string): Promise<void> {
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete(); // an older copy with the same name
  file.create();
  await file.write(content);
  if (!(await Sharing.isAvailableAsync())) throw new Error('sharing-unavailable');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle });
}
