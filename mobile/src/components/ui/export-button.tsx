import { useState } from 'react';
import { View } from 'react-native';

import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { brand } from '@/constants/brand';
import { downloadAndShareExcel } from '@/lib/download';
import { useSession } from '@/lib/session';
import { useTranslation } from 'react-i18next';

// "Export to Excel": the same server files as the website's button, then the phone's Share window.
// `path` is the address under /api/analytics/export/ ; `fileName` is the name on the phone.
export function ExportButton({ path, fileName, disabled = false }: { path: string; fileName: string; disabled?: boolean }) {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function run() {
    setBusy(true);
    setFailed(false);
    try {
      await downloadAndShareExcel(path, fileName, accessToken, t('export_excel'));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 4 }}>
      <AppButton kind="outline" text={busy ? t('exporting') : t('export_excel')} disabled={disabled || busy} onPress={run} />
      {failed ? (
        <AppText variant="caption" color={brand.danger}>
          {t('export_failed')}
        </AppText>
      ) : null}
    </View>
  );
}
