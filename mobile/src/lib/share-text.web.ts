import { saveBlob } from '@/lib/download.web';

// The BROWSER version of share-text.ts: a text the app built (the page of slips, a CSV list) is downloaded as a file.
export async function shareText(content: string, fileName: string, mimeType: string, _dialogTitle?: string): Promise<void> {
  saveBlob(new Blob([content], { type: `${mimeType};charset=utf-8` }), fileName);
}
