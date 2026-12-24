import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { usePaginated } from '@/hooks/use-paginated';
import { apiRequest, friendlyError } from '@/lib/api';
import { etDateTime } from '@/lib/ethiopia-time';
import { useSession } from '@/lib/session';
import type { EmailOutboxRow, EmailStatus, SmsLogRow, SmsSettings } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const SMS_STATUSES = ['SENT', 'FAILED', 'LIMIT_REACHED', 'INVALID_PHONE'];
const EMAIL_STATUSES = ['WAITING', 'SENT', 'FAILED', 'SKIPPED'];
type Tone = 'green' | 'red' | 'amber' | 'grey';

// A log that the server sends 20 rows at a time: a status filter on top, the rows, and "more" at the end.
// The same piece draws the SMS log and the email outbox; only the address and the way a row is drawn differ.
function Log<T extends { id: number }>({
  title,
  path,
  statuses,
  statusLabel,
  emptyText,
  row,
}: {
  title: string;
  path: string;
  statuses: string[];
  statusLabel: (status: string) => string;
  emptyText: string;
  row: (item: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const list = usePaginated<T>(`${path}${status ? `?status=${status}` : ''}`);

  return (
    <>
      <AppText variant="heading" style={styles.section}>
        {title}
      </AppText>
      <View style={styles.pills}>
        {['', ...statuses].map((s) => (
          <Pressable key={s || 'all'} onPress={() => setStatus(s)} style={[styles.pill, status === s && styles.pillOn]}>
            <AppText variant="caption" color={status === s ? '#ffffff' : brand.text} style={styles.pillText}>
              {s ? statusLabel(s) : t('adm_all_statuses')}
            </AppText>
          </Pressable>
        ))}
      </View>
      {list.loading && list.items.length === 0 ? <LoadingView /> : null}
      {list.error && list.items.length === 0 ? <ErrorView message={list.error.message} onRetry={list.retry} /> : null}
      {!list.loading && !list.error && list.items.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{emptyText}</AppText>
        </Card>
      ) : null}
      {list.items.map((item) => (
        <Card key={item.id} style={styles.card}>
          {row(item)}
        </Card>
      ))}
      {list.hasMore ? <AppButton kind="outline" text={list.loadingMore ? t('adm_working') : t('adm_more')} disabled={list.loadingMore} onPress={list.loadMore} /> : null}
    </>
  );
}

// Phase 5f (Super Admin): the website's Messages page.
//   SMS    switch it on or off, the monthly limit (it stops by itself when reached), and the log
//   Email  the notice at the top of every email (for testing), and the outbox row by row.
//          Sending now, retrying and the daily limit are on the "Email status" screen.
export default function ManageMessages() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const sms = useApi<SmsSettings>('/api/admin-console/sms/settings/');
  const email = useApi<EmailStatus>('/api/admin-console/email/settings/');
  const [limit, setLimit] = useState<string | null>(null); // null = untouched: show the saved value
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  // when the saved notice arrives, the box shows it (until the person types)
  const savedNotice = email.data?.test_notice ?? '';
  useEffect(() => {
    setNotice(null);
  }, [savedNotice]);

  async function save(path: string, body: Record<string, unknown>, after: () => void) {
    setBusy(true);
    setNote(null);
    try {
      await apiRequest(path, { method: 'PATCH', body, token: accessToken });
      setNote({ ok: true, text: t('adm_saved') });
      after();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  const smsTone = (s: string): Tone => (s === 'SENT' ? 'green' : s === 'FAILED' ? 'red' : 'amber');
  const emailTone = (s: string): Tone => (s === 'SENT' ? 'green' : s === 'FAILED' ? 'red' : s === 'WAITING' ? 'amber' : 'grey');
  const s = sms.data;

  return (
    <Screen title={t('adm_messages_title')} subtitle={t('adm_messages_desc')}>
      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {/* ---------------- SMS ---------------- */}
      <AppText variant="title">{t('adm_sms_title')}</AppText>
      <AppText variant="caption" color={brand.muted}>
        {t('adm_sms_desc')}
      </AppText>
      {sms.loading && !s ? <LoadingView /> : null}
      {sms.error && !s ? <ErrorView message={sms.error.message} onRetry={sms.retry} /> : null}
      {s ? (
        <>
          <Card style={styles.switchRow}>
            <View style={styles.grow}>
              <AppText variant="bodyStrong">{t('adm_sms_switch')}</AppText>
              <AppText variant="caption" color={brand.muted}>
                {s.enabled ? t('adm_sms_is_on') : t('adm_sms_is_off')}
              </AppText>
            </View>
            <Switch value={s.enabled} disabled={busy} trackColor={{ true: brand.primary }} onValueChange={(v) => save('/api/admin-console/sms/settings/', { enabled: v }, sms.reload)} />
          </Card>
          <Card style={styles.card}>
            <AppText variant="bodyStrong">{t('adm_sms_limit')}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('adm_sms_limit_hint')}
            </AppText>
            <TextInput value={limit ?? String(s.monthly_limit)} onChangeText={(v) => setLimit(v.replace(/\D/g, '').slice(0, 7))} keyboardType="number-pad" style={styles.input} />
            <AppButton
              text={t('save')}
              disabled={busy || limit === null || limit === ''}
              onPress={() =>
                save('/api/admin-console/sms/settings/', { monthly_limit: Number(limit) }, () => {
                  setLimit(null);
                  sms.reload();
                })
              }
            />
            <AppText variant="caption" color={brand.muted}>
              {t('adm_sms_used')}: {s.sent_this_month} · {t('adm_sms_left')}: {s.remaining_this_month}
            </AppText>
          </Card>
        </>
      ) : null}

      <Log<SmsLogRow>
        title={t('adm_sms_log')}
        path="/api/admin-console/sms/logs/"
        statuses={SMS_STATUSES}
        statusLabel={(st) => t(`sms_status_${st}`)}
        emptyText={t('adm_sms_no_logs')}
        row={(l) => (
          <>
            <View style={styles.line}>
              <AppText variant="bodyStrong" style={styles.grow}>
                {l.user ?? '-'}
              </AppText>
              <Chip text={t(`sms_status_${l.status}`)} tone={smsTone(l.status)} />
            </View>
            <AppText variant="caption" color={brand.muted}>
              {[l.phone, t(`sms_trigger_${l.trigger}`, l.trigger), etDateTime(l.created_at)].filter(Boolean).join(' · ')}
            </AppText>
            {l.error ? (
              <AppText variant="caption" color={brand.danger}>
                {l.error}
              </AppText>
            ) : null}
          </>
        )}
      />

      {/* ---------------- Email ---------------- */}
      <AppText variant="title" style={styles.section}>
        {t('adm_email_title')}
      </AppText>
      <AppButton kind="outline" text={t('mng_sec_email')} onPress={() => router.push('/manage/email' as never)} />
      {email.data ? (
        <Card style={styles.card}>
          <AppText variant="bodyStrong">{t('adm_email_notice')}</AppText>
          <AppText variant="caption" color={brand.muted}>
            {t('adm_email_notice_hint')}
          </AppText>
          <TextInput value={notice ?? savedNotice} onChangeText={setNotice} multiline maxLength={300} style={[styles.input, styles.tall]} />
          <View style={styles.line}>
            <Chip text={savedNotice ? t('adm_email_notice_on') : t('adm_email_notice_off')} tone={savedNotice ? 'amber' : 'grey'} />
          </View>
          <AppButton
            text={t('save')}
            disabled={busy || notice === null || notice === savedNotice}
            onPress={() => save('/api/admin-console/email/settings/', { test_notice: notice ?? '' }, email.reload)}
          />
        </Card>
      ) : null}

      <Log<EmailOutboxRow>
        title={t('adm_email_outbox')}
        path="/api/admin-console/email/outbox/"
        statuses={EMAIL_STATUSES}
        statusLabel={(st) => t(`email_status_${st}`)}
        emptyText={t('adm_email_no_rows')}
        row={(r) => (
          <>
            <View style={styles.line}>
              <AppText variant="bodyStrong" style={styles.grow}>
                {r.subject}
              </AppText>
              <Chip text={t(`email_status_${r.status}`)} tone={emailTone(r.status)} />
            </View>
            <AppText variant="caption" color={brand.muted}>
              {[r.user, r.email].filter(Boolean).join(' · ')}
            </AppText>
            <AppText variant="caption" color={brand.muted}>
              {[t(`email_kind_${r.kind}`, r.kind), r.event, etDateTime(r.created_at)].filter(Boolean).join(' · ')}
            </AppText>
            {r.sent_at ? (
              <AppText variant="caption" color={brand.muted}>
                {t('adm_email_sent')}: {etDateTime(r.sent_at)}
              </AppText>
            ) : null}
            {r.attempts > 0 ? (
              <AppText variant="caption" color={brand.muted}>
                {t('adm_email_attempts', { n: r.attempts })}
              </AppText>
            ) : null}
            {r.error ? (
              <AppText variant="caption" color={brand.danger}>
                {r.error}
              </AppText>
            ) : null}
          </>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  section: { marginTop: 12 },
  grow: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: brand.border, backgroundColor: brand.card },
  pillOn: { backgroundColor: brand.primary, borderColor: brand.primary },
  pillText: { fontWeight: '600' },
  input: {
    fontFamily: font.regular,
    color: brand.text,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: brand.background,
  },
  tall: { minHeight: 70, textAlignVertical: 'top' },
});
