import type { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ExportButton } from '@/components/ui/export-button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { etDate } from '@/lib/ethiopia-time';
import { useSession } from '@/lib/session';
import { shareText } from '@/lib/share-text';
import { credentialsCsv, slipsHtml, type Credential } from '@/lib/slips';
import type { ImportBatchRow, ImportPreview, ImportResult, ImportRow } from '@/lib/types';
import { pickFile, uploadFile } from '@/lib/upload';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/accounts/import/';
const CHUNK = 100; // accounts per request: small enough for a slow link, and a broken link loses nothing
// the address students sign in at, printed on every slip (the website, not the API server)
const LOGIN_URL = 'https://finot.pages.dev/login';
type Phase = 'choose' | 'preview' | 'running' | 'paused' | 'done';

// Phase 5g (Super Admin): register students from the organization's Excel list, or make slips without names.
// Each student gets a made-up login email and a random password on a slip.
//   1. choose the file -> the server reads it and answers a PREVIEW (nothing is saved)
//   2. look at the preview (rows with errors are skipped)
//   3. confirm -> the accounts are made 100 at a time; if the internet stops, "Continue" goes on where it stopped
//   4. the passwords are shown ONLY now: share the page of slips (to print) or the list (CSV) before leaving.
export default function RegisterStudents() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const [phase, setPhase] = useState<Phase>('choose');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [graceDays, setGraceDays] = useState('21');
  const [creds, setCreds] = useState<Credential[]>([]);
  const [rejected, setRejected] = useState<{ row: number; errors: string[] }[]>([]);
  const [progress, setProgress] = useState(0);
  const [total, setTotal] = useState(0);
  const [mode, setMode] = useState<'list' | 'blank'>('list');
  const [blankCount, setBlankCount] = useState('100');
  const [saved, setSaved] = useState(false); // the slips were shared at least once
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [batches, setBatches] = useState<ImportBatchRow[]>([]);
  // where the run stands: kept outside the screen's state so "Continue" picks up exactly there
  const next = useRef(0);
  const batchId = useRef<number | null>(null);

  const loadBatches = useCallback(async () => {
    try {
      setBatches((await apiRequest<{ results: ImportBatchRow[] }>(`${BASE}batches/`, { token: accessToken })).results);
    } catch {
      // the list of earlier imports is optional: the page still works without it
    }
  }, [accessToken]);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const days = Math.min(365, Math.max(1, Number(graceDays) || 21));
  const fail = (e: unknown, fallback: string) => setNote({ ok: false, text: friendlyError(e, fallback) || fallback });

  async function choose() {
    setNote(null);
    let file: File | null = null;
    try {
      file = await pickFile();
    } catch {
      return setNote({ ok: false, text: t('adm_save_failed') });
    }
    if (!file) return;
    setBusy(true);
    try {
      const data = await uploadFile<ImportPreview>(file, `${BASE}preview/`, 'POST', {}, accessToken);
      setPreview(data);
      setGraceDays(String(data.grace_days));
      setShowAll(false);
      setPhase('preview');
    } catch (e) {
      fail(e, t('adm_save_failed'));
    } finally {
      setBusy(false);
    }
  }

  function reset(forMode: 'list' | 'blank', howMany: number) {
    next.current = 0;
    batchId.current = null;
    setCreds([]);
    setRejected([]);
    setProgress(0);
    setSaved(false);
    setMode(forMode);
    setTotal(howMany);
  }

  // Make the accounts, 100 at a time. Used for the first run and for "Continue".
  async function run(forMode: 'list' | 'blank', rows: ImportRow[], howMany: number) {
    setPhase('running');
    setNote(null);
    try {
      while (next.current < howMany) {
        let res: ImportResult;
        let size: number;
        if (forMode === 'list') {
          // the server wants the rows without the "errors" and "warnings" it added for the preview
          const slice = rows.slice(next.current, next.current + CHUNK).map(({ errors: _e, warnings: _w, ...clean }) => clean);
          size = slice.length;
          res = await apiRequest<ImportResult>(`${BASE}commit/`, { method: 'POST', body: { batch_id: batchId.current, grace_days: days, rows: slice }, token: accessToken });
        } else {
          size = Math.min(CHUNK, howMany - next.current);
          res = await apiRequest<ImportResult>(`${BASE}blank/`, { method: 'POST', body: { count: size, batch_id: batchId.current, grace_days: days }, token: accessToken });
        }
        batchId.current = res.batch_id;
        setCreds((prev) => [...prev, ...res.created]);
        setRejected((prev) => [...prev, ...res.rejected]);
        next.current += size;
        setProgress(next.current);
      }
      setPhase('done');
      loadBatches();
    } catch (e) {
      fail(e, t('imp_failed'));
      setPhase('paused');
    }
  }

  const goodRows = (preview?.rows ?? []).filter((r) => r.errors.length === 0);

  function ask(message: string, action: () => void) {
    Alert.alert(t('mng_sec_register'), message, [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: 'OK', onPress: action },
    ]);
  }

  function start() {
    ask(t('imp_confirm', { n: goodRows.length, d: days }), () => {
      reset('list', goodRows.length);
      run('list', goodRows, goodRows.length);
    });
  }

  function startBlank() {
    const howMany = Number(blankCount);
    if (!Number.isInteger(howMany) || howMany < 1 || howMany > 3000) return setNote({ ok: false, text: t('imp_blank_range') });
    ask(t('imp_blank_confirm', { n: howMany, d: days }), () => {
      reset('blank', howMany);
      setPreview(null);
      run('blank', [], howMany);
    });
  }

  async function share(kind: 'slips' | 'csv') {
    try {
      if (kind === 'slips') await shareText(slipsHtml(creds, days, LOGIN_URL), 'finot-slips.html', 'text/html', t('imp_share_slips'));
      else await shareText(credentialsCsv(creds), 'student-logins.csv', 'text/csv', t('imp_csv'));
      setSaved(true);
    } catch {
      setNote({ ok: false, text: t('export_failed') });
    }
  }

  function again() {
    const leave = () => {
      setPhase('choose');
      setPreview(null);
      reset('list', 0);
      setNote(null);
    };
    // the passwords exist nowhere else: do not let them be thrown away by accident
    if (creds.length > 0 && !saved) ask(t('imp_only_once'), leave);
    else leave();
  }

  function askUndo(b: ImportBatchRow) {
    ask(t('imp_undo_confirm', { n: b.created - b.signed_in }), async () => {
      try {
        const res = await apiRequest<{ deleted: number; kept: number }>(`${BASE}batches/${b.id}/undo/`, { method: 'POST', body: {}, token: accessToken });
        setNote({ ok: true, text: t('imp_undone', { n: res.deleted, k: res.kept }) });
        loadBatches();
      } catch (e) {
        fail(e, t('adm_save_failed'));
      }
    });
  }

  // rows with errors first, and only 25 until "Show all"
  const shownRows = preview ? (showAll ? preview.rows : [...preview.rows.filter((r) => r.errors.length), ...preview.rows.filter((r) => !r.errors.length)].slice(0, 25)) : [];
  const graceBox = (
    <View style={styles.line}>
      <AppText style={styles.grow}>{t('imp_grace')}</AppText>
      <TextInput value={graceDays} onChangeText={(v) => setGraceDays(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" style={[styles.input, styles.number]} />
      <AppText>{t('days')}</AppText>
    </View>
  );

  return (
    <Screen title={t('imp_title')} subtitle={t('imp_desc')}>
      <AppButton kind="outline" text={t('slp_title')} onPress={() => router.push('/manage/slip-progress' as never)} />

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {phase === 'choose' ? (
        <>
          <Card style={styles.card}>
            <AppText variant="heading">{t('imp_step1')}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('imp_step1_hint')}
            </AppText>
            <ExportButton path={`${BASE}template/`} fileName="students-template.xlsx" label={t('imp_template')} />
            <AppButton text={busy ? t('adm_working') : t('imp_choose')} disabled={busy} onPress={choose} />
          </Card>
          <Card style={styles.card}>
            <AppText variant="heading">{t('imp_blank_title')}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('imp_blank_hint')}
            </AppText>
            <View style={styles.line}>
              <AppText style={styles.grow}>{t('imp_blank_count')}</AppText>
              <TextInput value={blankCount} onChangeText={(v) => setBlankCount(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" style={[styles.input, styles.number]} />
            </View>
            {graceBox}
            <AppButton kind="outline" text={t('imp_blank_go')} disabled={busy} onPress={startBlank} />
          </Card>
        </>
      ) : null}

      {phase === 'preview' && preview ? (
        <>
          <Card style={styles.card}>
            <AppText variant="heading">{t('imp_step2')}</AppText>
            <View style={styles.chips}>
              <Chip text={t('imp_ok_n', { n: preview.valid })} tone="green" />
              {preview.invalid > 0 ? <Chip text={t('imp_bad_n', { n: preview.invalid })} tone="red" /> : null}
              {preview.warnings > 0 ? <Chip text={t('imp_warn_n', { n: preview.warnings })} tone="amber" /> : null}
            </View>
            {shownRows.map((r) => (
              <View key={r.row} style={styles.row}>
                <AppText variant="bodyStrong">
                  {t('imp_row', { n: r.row })}: {[r.first_name, r.middle_name, r.last_name].filter(Boolean).join(' ')}
                </AppText>
                <AppText variant="caption" color={brand.muted}>
                  {[r.gender, r.department, r.phone, [r.dorm_block, r.dorm_room, r.section].filter((v) => v !== null).join(' / ')].filter(Boolean).join(' · ')}
                </AppText>
                {r.errors.map((e) => (
                  <AppText key={e} variant="caption" color={brand.danger}>
                    {e}
                  </AppText>
                ))}
                {r.warnings.map((w) => (
                  <AppText key={w} variant="caption" color={brand.warning}>
                    {w}
                  </AppText>
                ))}
                {r.errors.length === 0 && r.warnings.length === 0 ? (
                  <AppText variant="caption" color={brand.success}>
                    {t('imp_ready')}
                  </AppText>
                ) : null}
              </View>
            ))}
            {!showAll && preview.rows.length > 25 ? <AppButton small kind="outline" text={t('imp_show_all', { n: preview.rows.length })} onPress={() => setShowAll(true)} /> : null}
          </Card>
          <Card style={styles.card}>
            <AppText variant="heading">{t('imp_step3')}</AppText>
            {graceBox}
            <AppText variant="caption" color={brand.muted}>
              {t('imp_grace_hint')}
            </AppText>
            <AppButton text={t('imp_go', { n: goodRows.length })} disabled={goodRows.length === 0} onPress={start} />
            <AppButton kind="outline" text={t('imp_other_file')} onPress={again} />
          </Card>
        </>
      ) : null}

      {phase === 'running' || phase === 'paused' ? (
        <Card style={styles.card}>
          <AppText variant="heading">{t('imp_running')}</AppText>
          <ProgressBar percent={total ? (progress * 100) / total : 0} />
          <AppText>{t('imp_progress', { a: progress, b: total })}</AppText>
          {phase === 'paused' ? (
            <>
              {creds.length > 0 ? <AppText color={brand.muted}>{t('imp_created_so_far', { n: creds.length })}</AppText> : null}
              <AppButton text={t('imp_continue')} onPress={() => run(mode, goodRows, total)} />
            </>
          ) : null}
        </Card>
      ) : null}

      {/* the slips: also shown while paused, so what is already made can be saved */}
      {creds.length > 0 && (phase === 'done' || phase === 'paused') ? (
        <Card style={[styles.card, styles.slips]}>
          <AppText variant="heading">{phase === 'done' ? t('imp_done', { n: creds.length }) : t('imp_partial', { n: creds.length })}</AppText>
          <AppText color={brand.warning}>{t('imp_only_once')}</AppText>
          <AppButton text={t('imp_share_slips')} onPress={() => share('slips')} />
          <AppButton kind="outline" text={t('imp_csv')} onPress={() => share('csv')} />
          {phase === 'done' ? <AppButton kind="outline" text={t('imp_new')} onPress={again} /> : null}
        </Card>
      ) : null}

      {rejected.length > 0 ? (
        <Card style={styles.card}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {t('imp_rejected', { n: rejected.length })}
          </AppText>
          {rejected.slice(0, 30).map((r) => (
            <AppText key={r.row} variant="caption">
              {t('imp_row', { n: r.row })}: {r.errors.join(' ')}
            </AppText>
          ))}
        </Card>
      ) : null}

      <AppText variant="heading" style={styles.section}>
        {t('imp_earlier')}
      </AppText>
      {batches.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('imp_none')}</AppText>
        </Card>
      ) : (
        batches.map((b) => (
          <Card key={b.id} style={styles.card}>
            <AppText variant="bodyStrong">
              {etDate(b.created_at)}
              {b.created_by ? ` · ${b.created_by}` : ''}
            </AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('imp_counts', { c: b.created, s: b.signed_in, d: b.completed })}
            </AppText>
            {b.undone_at ? (
              <Chip text={t('adm_undone')} tone="grey" />
            ) : b.created > b.signed_in ? (
              <AppButton small kind="danger" text={t('adm_undo')} onPress={() => askUndo(b)} />
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  section: { marginTop: 8 },
  slips: { borderColor: brand.warning, borderWidth: 1.5 },
  grow: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { gap: 2, borderTopWidth: 1, borderTopColor: brand.border, paddingTop: 8 },
  input: {
    fontFamily: font.semibold,
    color: brand.text,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: brand.background,
  },
  number: { width: 84, textAlign: 'center' },
});
