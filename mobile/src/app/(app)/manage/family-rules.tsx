import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { ConfirmResult, DistributionSetup, Factor, PlanPerson, PlanResult, Spread, SpreadMode } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/families/distribution';
const MODES: SpreadMode[] = ['mix', 'together', 'ignore'];

// One choice of a list where only one can be chosen (a "radio" row).
function Option({ label, hint, chosen, disabled = false, onPress }: { label: string; hint?: string; chosen: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.option, chosen && styles.optionOn, disabled && styles.dim]}>
      <MaterialIcons name={chosen ? 'radio-button-checked' : 'radio-button-unchecked'} size={20} color={chosen ? brand.primary : brand.muted} />
      <View style={styles.grow}>
        <AppText variant={chosen ? 'bodyStrong' : 'body'}>{label}</AppText>
        {hint ? (
          <AppText variant="caption" color={brand.muted}>
            {hint}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

// A big number with a small caption.
function Stat({ n, label }: { n: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="heading">{n}</AppText>
      <AppText variant="caption" color={brand.muted} style={styles.center}>
        {label}
      </AppText>
    </View>
  );
}

const personTone = (p: PlanPerson) => (p.gender === 'F' ? 'rose' : p.gender === 'M' ? 'blue' : 'amber');
// "3" when every family has 3, "3-5" when they differ.
const range = (xs: number[]) => (xs.length === 0 ? '-' : Math.min(...xs) === Math.max(...xs) ? String(xs[0]) : `${Math.min(...xs)}-${Math.max(...xs)}`);

// Phase 6b (Family Admin and Super Admin): this year's rules, exactly as on the website's Families page.
// 1. the server tells us who is waiting (setup)   2. we send the rules and get a PREVIEW (plan): nothing is saved
// 3. Confirm sends the preview's pairs back and only then the families are created (it can be undone afterwards).
export default function FamilyRules() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();

  const [setup, setSetup] = useState<DistributionSetup | null>(null);
  const [loadError, setLoadError] = useState('');
  const [size, setSize] = useState('');
  const [picked, setPicked] = useState<number | 'custom'>(0);
  const [female, setFemale] = useState('');
  const [male, setMale] = useState('');
  const [sectionMode, setSectionMode] = useState<SpreadMode>('mix');
  const [dormMode, setDormMode] = useState<SpreadMode>('mix');
  const [dormLevel, setDormLevel] = useState<'room' | 'block'>('room');
  const [priority, setPriority] = useState<Factor[]>(['section', 'dorm', 'gender']);
  const [showBlocks, setShowBlocks] = useState(false);
  const [result, setResult] = useState<PlanResult | null>(null);
  const [placed, setPlaced] = useState(false); // true when the preview already holds the remaining students
  const [open, setOpen] = useState<number | null>(null); // the family whose students are shown
  const [working, setWorking] = useState<'setup' | 'preview' | 'place' | 'confirm' | null>(null);
  const [error, setError] = useState('');
  const busy = working !== null;

  const loadSetup = useCallback(
    async (wanted?: number) => {
      setWorking('setup');
      setError('');
      try {
        const s = await apiRequest<DistributionSetup>(`${BASE}/setup/${wanted ? `?size=${wanted}` : ''}`, { token: accessToken });
        setSetup(s);
        setSize(String(s.size));
        setPicked(0);
        if (s.ratios.length > 0) {
          setFemale(String(s.ratios[0].female));
          setMale(String(s.ratios[0].male));
        }
        // no student has a section on file: the rule cannot be used
        if (s.sections.every((r) => r.value === null)) setSectionMode('ignore');
        setLoadError('');
      } catch (e) {
        const message = friendlyError(e, t('att_err_generic'));
        if (wanted) setError(message);
        else setLoadError(message);
      } finally {
        setWorking(null);
      }
    },
    [accessToken, t],
  );

  useEffect(() => {
    loadSetup();
  }, [loadSetup]);

  if (!setup) {
    return <Screen title={t('fr_title')}>{loadError ? <ErrorView message={loadError} onRetry={() => loadSetup()} /> : <LoadingView />}</Screen>;
  }
  if (setup.students.total === 0) {
    return (
      <Screen title={t('fr_title')}>
        <Card>
          <AppText color={brand.muted}>{t('fr_nobody')}</AppText>
        </Card>
      </Screen>
    );
  }

  const modeLabel = (m: SpreadMode, what: 'section' | 'dorm') => (m === 'ignore' ? t('fr_ignore') : t(`fr_${what}_${m}`));
  const factorLabel = (f: Factor) => (f === 'section' ? t('fr_f_section') : f === 'dorm' ? t('fr_f_dorm') : t('fr_f_gender'));
  const unknown = t('fr_unknown');
  const spread = (rows: Spread[]) => rows.map((r) => `${r.value ?? unknown} (${r.count})`).join(', ');
  // women and men live in different blocks, so each group is read on its own
  const blocksOf = (who: 'women' | 'men') => setup.dorm_blocks.filter((r) => r.value !== null && (r[who] ?? 0) > 0);
  const womenBlocks = blocksOf('women');
  const menBlocks = blocksOf('men');
  const noBlock = setup.dorm_blocks.find((r) => r.value === null)?.count ?? 0;
  const noSection = setup.sections.find((r) => r.value === null)?.count ?? 0;
  const sectionsMissing = noSection === setup.students.total;
  const sizeOk = Number.isInteger(Number(size)) && Number(size) >= 2;

  function move(index: number, delta: number) {
    const to = index + delta;
    if (to < 0 || to >= priority.length) return;
    const next = [...priority];
    [next[index], next[to]] = [next[to], next[index]];
    setPriority(next);
  }

  // The same checks as the server, done first so the person gets the answer at once.
  function problem(): string {
    const s = Number(size);
    const f = Number(female);
    const m = Number(male);
    if (!Number.isInteger(s) || s < 2) return t('fr_bad_size');
    if (!Number.isInteger(f) || !Number.isInteger(m) || f < 1 || m < 1) return t('fr_bad_ratio');
    if (f + m > s) return t('fr_ratio_over', { f, m, s });
    return '';
  }

  async function run(placeRemaining: boolean) {
    const why = problem();
    if (why) {
      setError(why);
      return;
    }
    setWorking(placeRemaining ? 'place' : 'preview');
    setError('');
    try {
      const body = {
        size: Number(size),
        female_per_family: Number(female),
        male_per_family: Number(male),
        section_mode: sectionMode,
        dorm_mode: dormMode,
        dorm_level: dormLevel,
        priority,
        place_remaining: placeRemaining,
      };
      setResult(await apiRequest<PlanResult>(`${BASE}/plan/`, { method: 'POST', body, token: accessToken }));
      setPlaced(placeRemaining);
      setOpen(null);
    } catch (e) {
      setError(friendlyError(e, t('adm_save_failed')));
    } finally {
      setWorking(null);
    }
  }

  async function confirm() {
    if (!result) return;
    setWorking('confirm');
    setError('');
    try {
      const body = { pairs: result.pairs, new_families: result.new_families, size: Number(size) };
      const res = await apiRequest<ConfirmResult>(`${BASE}/confirm/`, { method: 'POST', body, token: accessToken });
      const lines = [t('adm_assigned_n', { n: res.applied }), ...res.skipped.slice(0, 3)];
      Alert.alert(t('fr_title'), lines.join('\n'), [{ text: 'OK', onPress: () => router.back() }]);
    } catch (e) {
      setError(friendlyError(e, t('adm_save_failed')));
    } finally {
      setWorking(null);
    }
  }

  function askConfirm() {
    if (!result) return;
    Alert.alert(t('fr_title'), t('fr_confirm_q', { f: result.new_families.length, n: result.pairs.length }), [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: t('adm_confirm_n', { n: result.pairs.length }), onPress: confirm },
    ]);
  }

  const errorCard = error ? (
    <Card style={styles.errorCard}>
      <AppText variant="bodyStrong" color={brand.danger}>
        {error}
      </AppText>
    </Card>
  ) : null;

  // ---------- the preview ----------
  if (result) {
    return (
      <Screen title={t('fr_title')}>
        <Card style={styles.card}>
          <AppText variant="bodyStrong">{t('fr_result', { p: result.summary.placed, n: result.summary.students, f: result.summary.families })}</AppText>
          <AppButton
            text={working === 'confirm' ? t('adm_working') : t('adm_confirm_n', { n: result.pairs.length })}
            disabled={busy || result.pairs.length === 0}
            onPress={askConfirm}
          />
          {result.remaining.length > 0 && !placed ? (
            <AppButton kind="outline" text={working === 'place' ? t('adm_working') : t('fr_place_rest')} disabled={busy} onPress={() => run(true)} />
          ) : null}
          <AppButton kind="outline" text={t('adm_back')} disabled={busy} onPress={() => setResult(null)} />
        </Card>

        {errorCard}

        {result.remaining.length > 0 ? (
          <Card style={[styles.card, styles.warnCard]}>
            <AppText variant="bodyStrong" color={brand.warning}>
              {t('fr_remaining_n', { n: result.remaining.length })}
            </AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('fr_remaining_hint')}
            </AppText>
            <View style={styles.chips}>
              {result.remaining.map((p) => (
                <Chip key={p.id} text={p.name} tone={personTone(p)} />
              ))}
            </View>
          </Card>
        ) : null}

        <Card style={styles.card}>
          <AppText variant="heading">{t('fr_fair_title')}</AppText>
          <View style={styles.stats}>
            <Stat n={range(result.rows.map((r) => r.total))} label={t('fr_fair_size')} />
            <Stat n={range(result.rows.map((r) => r.women))} label={t('fr_fair_women')} />
          </View>
          <View style={styles.stats}>
            <Stat n={range(result.rows.map((r) => r.men))} label={t('fr_fair_men')} />
            <Stat n={range(result.rows.map((r) => r.dorm_blocks.filter((b) => b.value !== null).length))} label={t('fr_fair_blocks')} />
          </View>
        </Card>

        <AppText variant="caption" color={brand.muted}>
          {t('fr_open_hint')}
        </AppText>
        {result.rows.map((row) => {
          const isOpen = open === row.family_id;
          const unknownCount = row.members.filter((m) => m.gender !== 'F' && m.gender !== 'M').length;
          return (
            <Card key={row.family_id} style={styles.card} onPress={() => setOpen(isOpen ? null : row.family_id)}>
              <View style={styles.line}>
                <AppText variant="bodyStrong" style={styles.grow}>
                  {row.family_name}
                </AppText>
                <MaterialIcons name={isOpen ? 'expand-less' : 'expand-more'} size={22} color={brand.muted} />
              </View>
              <View style={styles.chips}>
                <Chip text={String(row.total)} tone="grey" />
                <Chip text={`${row.women} ♀`} tone="rose" />
                <Chip text={`${row.men} ♂`} tone="blue" />
                {unknownCount > 0 ? <Chip text={`${unknownCount} ?`} tone="amber" /> : null}
                <Chip text={`${row.dorm_blocks.filter((b) => b.value !== null).length} ${t('fr_blocks_word')}`} tone="grey" />
              </View>
              {isOpen ? (
                <>
                  <View style={styles.chips}>
                    {row.members.map((m) => (
                      <Chip key={m.id} text={m.name} tone={personTone(m)} />
                    ))}
                  </View>
                  <AppText variant="caption" color={brand.muted}>
                    {t('fr_sections')}: {spread(row.sections)}
                  </AppText>
                  <AppText variant="caption" color={brand.muted}>
                    {t('fr_blocks')}: {spread(row.dorm_blocks)}
                  </AppText>
                </>
              ) : null}
            </Card>
          );
        })}
      </Screen>
    );
  }

  // ---------- the rules ----------
  return (
    <Screen title={t('fr_title')}>
      <Card style={styles.card}>
        <AppText>
          {t('fr_counts', { n: setup.students.total, w: setup.students.women, m: setup.students.men })}
          {setup.students.no_gender > 0 ? ` ${t('fr_no_gender', { n: setup.students.no_gender })}` : ''}
        </AppText>
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('fr_size')}</AppText>
        <View style={styles.line}>
          <TextInput value={size} onChangeText={(v) => setSize(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" style={[styles.input, styles.number]} />
          <AppButton small kind="outline" text={working === 'setup' ? t('adm_working') : t('fr_update')} disabled={busy || !sizeOk} onPress={() => loadSetup(Number(size))} />
        </View>
        <AppText variant="caption" color={brand.muted}>
          {t('fr_size_hint', { n: setup.families })}
        </AppText>
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('fr_ratio')}</AppText>
        {setup.ratios.map((r, i) => (
          <Option
            key={`${r.female}-${r.male}`}
            label={`${r.female} : ${r.male}`}
            hint={r.left_total === 0 ? t('fr_ratio_exact') : t('fr_ratio_left', { n: r.left_total, w: r.left_female, m: r.left_male })}
            chosen={picked === i}
            onPress={() => {
              setPicked(i);
              setFemale(String(r.female));
              setMale(String(r.male));
            }}
          />
        ))}
        <Option label={t('fr_ratio_own')} hint={t('fr_women_men')} chosen={picked === 'custom'} onPress={() => setPicked('custom')} />
        {picked === 'custom' ? (
          <View style={styles.line}>
            <TextInput value={female} onChangeText={(v) => setFemale(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" style={[styles.input, styles.number]} />
            <AppText variant="heading">:</AppText>
            <TextInput value={male} onChangeText={(v) => setMale(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" style={[styles.input, styles.number]} />
          </View>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('fr_f_section')}</AppText>
        {sectionsMissing ? (
          <AppText variant="caption" color={brand.warning}>
            {t('fr_section_off')}
          </AppText>
        ) : null}
        {MODES.map((m) => (
          <Option key={m} label={modeLabel(m, 'section')} chosen={sectionMode === m} disabled={sectionsMissing} onPress={() => setSectionMode(m)} />
        ))}
        {!sectionsMissing ? (
          <View style={styles.chips}>
            {setup.sections
              .filter((r) => r.value !== null)
              .map((r) => (
                <Chip key={String(r.value)} text={`${t('fr_sec_chip', { v: r.value })}: ${r.count}`} tone="grey" />
              ))}
            {noSection > 0 ? <Chip text={`${t('fr_no_section')}: ${noSection}`} tone="amber" /> : null}
          </View>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('fr_f_dorm')}</AppText>
        {MODES.map((m) => (
          <Option key={m} label={modeLabel(m, 'dorm')} chosen={dormMode === m} onPress={() => setDormMode(m)} />
        ))}
        <AppText variant="label" color={brand.muted}>
          {t('fr_dorm_level')}
        </AppText>
        <Option label={t('fr_level_room')} chosen={dormLevel === 'room'} disabled={dormMode === 'ignore'} onPress={() => setDormLevel('room')} />
        <Option label={t('fr_level_block')} chosen={dormLevel === 'block'} disabled={dormMode === 'ignore'} onPress={() => setDormLevel('block')} />
        <View style={styles.stats}>
          <Stat n={setup.rooms.students_with_room} label={t('fr_stat_with_room')} />
          <Stat n={setup.rooms.rooms} label={t('fr_stat_rooms')} />
          <Stat n={setup.rooms.shared} label={t('fr_stat_shared')} />
        </View>
        <View style={styles.chips}>
          <Chip text={`${t('fr_women_blocks')}: ${womenBlocks.length} ${t('fr_blocks_word')}`} tone="rose" />
          <Chip text={`${t('fr_men_blocks')}: ${menBlocks.length} ${t('fr_blocks_word')}`} tone="blue" />
          {noBlock > 0 ? <Chip text={`${t('fr_no_block')}: ${noBlock}`} tone="amber" /> : null}
        </View>
        <AppText variant="bodyStrong" color={brand.primary} onPress={() => setShowBlocks(!showBlocks)}>
          {t('fr_show_blocks')} {showBlocks ? '▲' : '▼'}
        </AppText>
        {showBlocks ? (
          <>
            <AppText variant="caption" color={brand.muted}>
              {t('fr_blocks_hint')}
            </AppText>
            <View style={styles.chips}>
              {womenBlocks.map((r) => (
                <Chip key={`w${r.value}`} text={`${r.value}: ${r.women}`} tone="rose" />
              ))}
            </View>
            <View style={styles.chips}>
              {menBlocks.map((r) => (
                <Chip key={`m${r.value}`} text={`${r.value}: ${r.men}`} tone="blue" />
              ))}
            </View>
          </>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('fr_priority')}</AppText>
        {priority.map((f, i) => (
          <View key={f} style={styles.line}>
            <AppText color={brand.muted}>{i + 1}.</AppText>
            <AppText style={styles.grow}>{factorLabel(f)}</AppText>
            <Pressable accessibilityLabel={t('fr_up')} disabled={i === 0} onPress={() => move(i, -1)} style={[styles.arrow, i === 0 && styles.dim]}>
              <MaterialIcons name="arrow-upward" size={20} color={brand.primary} />
            </Pressable>
            <Pressable
              accessibilityLabel={t('fr_down')}
              disabled={i === priority.length - 1}
              onPress={() => move(i, 1)}
              style={[styles.arrow, i === priority.length - 1 && styles.dim]}>
              <MaterialIcons name="arrow-downward" size={20} color={brand.primary} />
            </Pressable>
          </View>
        ))}
      </Card>

      {errorCard}

      <AppButton text={working === 'preview' ? t('adm_working') : t('adm_preview')} disabled={busy} onPress={() => run(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
  warnCard: { borderColor: brand.warning, borderWidth: 1.5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: brand.background, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: brand.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  optionOn: { borderColor: brand.primary, backgroundColor: brand.primarySoft },
  dim: { opacity: 0.4 },
  arrow: { borderWidth: 1, borderColor: brand.border, borderRadius: 10, padding: 6 },
  input: {
    fontFamily: font.semibold,
    fontSize: 18,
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
