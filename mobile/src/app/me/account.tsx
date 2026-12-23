import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { SetupStatus } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Status = { email: string; setup: SetupStatus | null };
type Gender = '' | 'M' | 'F';

// The website's "Email and password" page. It is also the "finish your account" page of a student who signed in
// with a login slip: 1. write your name (once)  2. add your own email (proved with a 6-digit code)
// 3. choose your own password. While a step is REQUIRED the server keeps every other page closed.
export default function AccountScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken, reloadUser } = useSession();

  const [status, setStatus] = useState<Status | null>(null);
  const [loadError, setLoadError] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const wasPending = useRef(false);

  // the name step
  const [names, setNames] = useState({ first_name: '', middle_name: '', last_name: '' });
  const [gender, setGender] = useState<Gender>('');
  // the email step
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null); // filled once the code was sent
  const [code, setCode] = useState('');
  // the password step
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');

  const load = useCallback(async () => {
    const data = await apiRequest<Status>('/api/account/status/', { token: accessToken });
    setStatus(data);
    if (data.setup?.pending) wasPending.current = true;
    return data;
  }, [accessToken]);

  useEffect(() => {
    load().catch((e) => setLoadError(friendlyError(e, t('adm_load_failed'))));
  }, [load, t]);

  // One step: send it, show the result, read the status again.
  async function step(path: string, body: unknown, okText: string): Promise<Status | null> {
    if (busy) return null;
    setBusy(true);
    setNote(null);
    try {
      await apiRequest(path, { method: 'POST', body, token: accessToken });
      setNote({ ok: true, text: okText });
      const data = await load();
      await reloadUser().catch(() => {}); // the rest of the app learns the new name / email
      return data;
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
      return null;
    } finally {
      setBusy(false);
    }
  }

  // When the last missing step is done the account is open: back to the app.
  function leaveIfDone(data: Status | null) {
    if (data && wasPending.current && data.setup && !data.setup.pending) {
      wasPending.current = false;
      setNote({ ok: true, text: t('acc_done') });
    }
  }

  async function saveNames() {
    const data = await step('/api/account/names/', { ...names, gender }, t('acc_name_saved'));
    // the name is written: next, the student completes the profile (year, department, phone)
    if (data && data.setup && !data.setup.required) router.replace('/me/profile-edit' as never);
  }

  async function sendCode() {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await apiRequest<{ sent_to: string }>('/api/account/email-code/', {
        method: 'POST',
        body: { email: newEmail.trim(), current_password: emailPassword },
        token: accessToken,
      });
      setSentTo(res.sent_to);
      setNote({ ok: true, text: t('acc_code_sent', { email: res.sent_to }) });
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode() {
    const data = await step('/api/account/confirm-email/', { code }, t('acc_email_changed'));
    if (!data) return;
    setSentTo(null);
    setCode('');
    setNewEmail('');
    setEmailPassword('');
    if (data.setup?.pending && data.setup.needs_password) setNote({ ok: true, text: t('acc_now_password') });
    leaveIfDone(data);
  }

  async function savePassword() {
    if (next !== again) return setNote({ ok: false, text: t('acc_mismatch') });
    const data = await step('/api/account/change-password/', { current_password: current, new_password: next }, t('acc_password_changed'));
    if (!data) return;
    setCurrent('');
    setNext('');
    setAgain('');
    if (data.setup?.pending && data.setup.needs_email) setNote({ ok: true, text: t('acc_now_email') });
    leaveIfDone(data);
  }

  if (!status) {
    return <Screen title={t('acc_title')}>{loadError ? <ErrorView message={loadError} onRetry={() => load().catch(() => {})} /> : <LoadingView />}</Screen>;
  }

  const setup = status.setup;
  const pending = !!setup?.pending;
  const needsName = !!setup?.needs_name;
  const title = needsName ? t('acc_welcome') : pending ? t('acc_finish_title') : t('acc_title');
  const description = needsName
    ? t('acc_welcome_desc')
    : pending
      ? setup?.must_replace_password
        ? t('acc_replace_pw')
        : setup?.expired
          ? t('acc_required')
          : t('acc_pending', { n: setup?.days_left ?? 0 })
      : t('acc_desc');

  const input = (value: string, onChange: (v: string) => void, opts: { secret?: boolean; email?: boolean; max?: number } = {}) => (
    <TextInput
      value={value}
      onChangeText={onChange}
      secureTextEntry={opts.secret}
      autoCapitalize={opts.secret || opts.email ? 'none' : 'words'}
      autoCorrect={false}
      keyboardType={opts.email ? 'email-address' : 'default'}
      maxLength={opts.max}
      style={styles.input}
    />
  );
  const label = (text: string) => (
    <AppText variant="label" color={brand.muted}>
      {text}
    </AppText>
  );

  return (
    <Screen title={title} subtitle={description}>
      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {needsName ? (
        // ---- step 1: the name, written once ----
        <Card style={styles.card}>
          <AppText variant="heading">{t('acc_name_title')}</AppText>
          <AppText variant="caption" color={brand.muted}>
            {t('acc_name_hint')}
          </AppText>
          {label(t('acc_first_name'))}
          {input(names.first_name, (v) => setNames((n) => ({ ...n, first_name: v })), { max: 50 })}
          {label(t('acc_father_name'))}
          {input(names.middle_name, (v) => setNames((n) => ({ ...n, middle_name: v })), { max: 50 })}
          {label(t('acc_grandfather_name'))}
          {input(names.last_name, (v) => setNames((n) => ({ ...n, last_name: v })), { max: 50 })}
          {label(t('adm_gender'))}
          <View style={styles.row}>
            <AppButton style={styles.grow} kind={gender === 'M' ? 'primary' : 'outline'} text={t('male')} onPress={() => setGender('M')} />
            <AppButton style={styles.grow} kind={gender === 'F' ? 'primary' : 'outline'} text={t('female')} onPress={() => setGender('F')} />
          </View>
          <AppButton text={busy ? t('adm_working') : t('acc_name_save')} disabled={busy || !gender} onPress={saveNames} />
        </Card>
      ) : (
        <>
          {/* ---- the email, proved with a code ---- */}
          <Card style={styles.card}>
            <AppText variant="heading">{t('acc_email')}</AppText>
            <AppText>
              {t('acc_email_now')} <AppText variant="bodyStrong">{status.email}</AppText>
              {pending && setup?.needs_email ? <AppText color={brand.warning}> {t('acc_email_temp')}</AppText> : null}
            </AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('acc_why')}
            </AppText>
            {sentTo === null ? (
              <>
                {label(t('acc_new_email'))}
                {input(newEmail, setNewEmail, { email: true })}
                {label(t('acc_current_password'))}
                {input(emailPassword, setEmailPassword, { secret: true })}
                <AppButton text={busy ? t('acc_sending') : t('acc_send_code')} disabled={busy || !newEmail.trim() || !emailPassword} onPress={sendCode} />
              </>
            ) : (
              <>
                <AppText variant="caption" color={brand.muted}>
                  {t('acc_code_hint', { email: sentTo })}
                </AppText>
                <TextInput
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={[styles.input, styles.code]}
                />
                <AppButton text={busy ? t('adm_working') : t('acc_confirm')} disabled={busy || code.length !== 6} onPress={confirmCode} />
                <AppButton
                  kind="outline"
                  text={t('acc_other_email')}
                  disabled={busy}
                  onPress={() => {
                    setSentTo(null);
                    setCode('');
                  }}
                />
              </>
            )}
          </Card>

          {/* ---- the password ---- */}
          <Card style={styles.card}>
            <AppText variant="heading">{t('acc_password')}</AppText>
            {label(t('acc_current_password'))}
            {input(current, setCurrent, { secret: true })}
            {label(t('acc_new_password'))}
            {input(next, setNext, { secret: true })}
            <AppText variant="caption" color={brand.muted}>
              {t('acc_password_rules')}
            </AppText>
            {label(t('acc_repeat_password'))}
            {input(again, setAgain, { secret: true })}
            <AppButton text={busy ? t('adm_working') : t('acc_change_password')} disabled={busy || !current || !next || !again} onPress={savePassword} />
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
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
  code: { fontFamily: font.bold, fontSize: 24, textAlign: 'center', letterSpacing: 8 },
});
