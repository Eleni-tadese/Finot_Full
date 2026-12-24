import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ChoiceSheet, type Choice } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { hasRole, ROLES } from '@/lib/roles';
import { useSession } from '@/lib/session';
import type { AdminUser, GroupApplicant, GroupMember, GroupPersonFacts, Paginated } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type FilterKey = 'gender' | 'student_status' | 'batch_year' | 'department' | 'dorm_block' | 'section';
type FilterField = { key: FilterKey; label: string; options: Choice<string>[] };

// Phase 3 (Service Admin): the students who chose this group (accept them) and its members (remove them).
// One request brings both lists; the search and the filters work on the phone.
export default function GroupMembers() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken, user } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const base = `/api/service/groups/${id}`;
  // Phase 5c: only the Super Admin adds a student who did not choose the group (found by name or email)
  const superAdmin = hasRole(user, ROLES.superAdmin);
  const [find, setFind] = useState('');
  const [found, setFound] = useState<AdminUser[]>([]);

  useEffect(() => {
    const term = find.trim();
    if (!superAdmin || term.length < 2) {
      setFound([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      apiRequest<Paginated<AdminUser>>(`/api/admin-console/users/?search=${encodeURIComponent(term)}`, { token: accessToken })
        .then((page) => {
          if (!cancelled) setFound(page.results.slice(0, 8));
        })
        .catch(() => {
          if (!cancelled) setFound([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [find, superAdmin, accessToken]);

  const [applicants, setApplicants] = useState<GroupApplicant[] | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Partial<Record<FilterKey, string>>>({});
  const [openFilter, setOpenFilter] = useState<FilterField | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ applicants: GroupApplicant[]; members: GroupMember[] }>(`${base}/applicants/`, { token: accessToken });
      setApplicants(res.applicants);
      setMembers(res.members);
      setLoadError('');
    } catch (e) {
      setLoadError(friendlyError(e, t('adm_load_failed')));
    }
  }, [base, accessToken, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(kind: 'add-member' | 'remove-member', studentId: number, okKey: string) {
    setBusy(studentId);
    setNote(null);
    try {
      await apiRequest(`${base}/${kind}/`, { method: 'POST', body: { student_id: studentId }, token: accessToken });
      setNote({ ok: true, text: t(okKey) });
      await load();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(null);
    }
  }

  function askRemove(m: GroupMember) {
    Alert.alert(t('adm_remove'), t('mem_confirm_remove', { name: m.full_name }), [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: t('adm_remove'), style: 'destructive', onPress: () => act('remove-member', m.student_id, 'mem_removed') },
    ]);
  }

  // The filter choices come from the people on this page, so every choice matches somebody.
  const fields = useMemo<FilterField[]>(() => {
    const everyone: GroupPersonFacts[] = [...(applicants ?? []), ...members];
    const distinct = (pick: (f: GroupPersonFacts) => string | number | null | undefined) =>
      Array.from(new Set(everyone.map(pick).filter((v): v is string | number => v !== null && v !== undefined && v !== ''))).sort((a, b) => (a > b ? 1 : -1));
    const all: FilterField[] = [
      { key: 'gender', label: t('flt_gender'), options: distinct((f) => f.gender).map((g) => ({ value: String(g), label: g === 'M' ? t('flt_male') : t('flt_female') })) },
      { key: 'student_status', label: t('usr_stage'), options: distinct((f) => f.student_status).map((v) => ({ value: String(v), label: v === 'GRADUATED' ? t('usr_stage_graduated') : t('usr_stage_student') })) },
      { key: 'batch_year', label: t('flt_batch'), options: distinct((f) => f.batch_year).map((b) => ({ value: String(b), label: t('flt_batch_n', { n: b }) })) },
      { key: 'department', label: t('flt_department'), options: distinct((f) => f.department).map((d) => ({ value: String(d), label: String(d) })) },
      { key: 'dorm_block', label: t('flt_dorm'), options: distinct((f) => f.dorm_block).map((b) => ({ value: String(b), label: t('adm_block_n', { n: b }) })) },
      { key: 'section', label: t('flt_section'), options: distinct((f) => f.section).map((s) => ({ value: String(s), label: t('adm_section_n', { n: s }) })) },
    ];
    return all.filter((f) => f.options.length > 0);
  }, [applicants, members, t]);

  if (!applicants) {
    return <Screen title={t('grp_tab_members')}>{loadError ? <ErrorView message={loadError} onRetry={load} /> : <LoadingView />}</Screen>;
  }

  const q = search.trim().toLowerCase();
  const matches = (p: GroupPersonFacts) =>
    (!q || `${p.full_name} ${p.email}`.toLowerCase().includes(q)) &&
    (Object.entries(filters) as [FilterKey, string][]).every(([key, value]) => !value || String(p[key] ?? '').toLowerCase() === value.toLowerCase());
  const shownApplicants = applicants.filter(matches);
  const shownMembers = members.filter(matches);
  const filtering = q !== '' || Object.values(filters).some(Boolean);
  const facts = (p: GroupPersonFacts) =>
    [p.gender === 'M' ? t('flt_male') : p.gender === 'F' ? t('flt_female') : '', p.batch_year ? t('flt_batch_n', { n: p.batch_year }) : '', p.department].filter(Boolean).join(' · ');
  const view = (studentId: number) => router.push(`/manage/group-student?group=${id}&student=${studentId}` as never);
  const countText = (shown: number, total: number) => (shown !== total ? `${shown} / ${total}` : String(total));

  return (
    <Screen title={t('grp_tab_members')} onRefresh={load}>
      {superAdmin ? (
        <Card style={styles.card}>
          <AppText variant="bodyStrong">{t('mem_add_direct')}</AppText>
          <AppText variant="caption" color={brand.muted}>
            {t('mem_add_direct_hint')}
          </AppText>
          <TextInput
            value={find}
            onChangeText={setFind}
            placeholder={t('adm_search_users')}
            placeholderTextColor={brand.muted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          {found.map((p) => (
            <View key={p.id} style={styles.actions}>
              <View style={styles.grow}>
                <AppText variant="bodyStrong">{p.full_name || p.email}</AppText>
                <AppText variant="caption" color={brand.muted}>
                  {p.email}
                </AppText>
              </View>
              <AppButton
                small
                text={t('mem_accept')}
                disabled={busy !== null}
                onPress={async () => {
                  await act('add-member', p.id, 'mem_accepted');
                  setFind('');
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}
      {applicants.length + members.length > 0 ? (
        <>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('adm_search_users')}
            placeholderTextColor={brand.muted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <View style={styles.actions}>
            {fields.map((f) => {
              const chosen = f.options.find((o) => o.value === filters[f.key]);
              return <AppButton key={f.key} small kind={chosen ? 'primary' : 'outline'} text={chosen ? chosen.label : f.label} onPress={() => setOpenFilter(f)} />;
            })}
            {filtering ? (
              <AppButton
                small
                kind="danger"
                text={t('flt_clear')}
                onPress={() => {
                  setFilters({});
                  setSearch('');
                }}
              />
            ) : null}
          </View>
        </>
      ) : null}

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      <AppText variant="heading" style={styles.section}>
        {t('mem_applicants')} ({countText(shownApplicants.length, applicants.length)})
      </AppText>
      <AppText variant="caption" color={brand.muted}>
        {t('mem_applicants_hint')}
      </AppText>
      {shownApplicants.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{applicants.length === 0 ? t('mem_no_applicants') : t('flt_none')}</AppText>
        </Card>
      ) : (
        shownApplicants.map((a) => (
          <Card key={a.student_id} style={styles.card}>
            <AppText variant="bodyStrong">{a.full_name}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {[a.email, facts(a)].filter(Boolean).join(' · ')}
            </AppText>
            <View style={styles.actions}>
              <Chip text={t('mem_priority', { n: a.priority })} tone="blue" />
              {a.current_groups.length > 0 ? (
                <Chip
                  text={t(a.at_limit ? 'mem_at_limit' : 'mem_also_in', { names: a.current_groups.map((g) => g.name).join(' + ') })}
                  tone={a.at_limit ? 'red' : 'amber'}
                />
              ) : null}
            </View>
            {a.skills ? (
              <AppText variant="caption">
                <AppText variant="caption" style={styles.strong}>
                  {t('mem_skills')}:{' '}
                </AppText>
                {a.skills}
              </AppText>
            ) : null}
            {a.reason ? (
              <AppText variant="caption">
                <AppText variant="caption" style={styles.strong}>
                  {t('mem_reason')}:{' '}
                </AppText>
                {a.reason}
              </AppText>
            ) : null}
            <View style={styles.actions}>
              <AppButton small text={t('mem_accept')} disabled={busy !== null || a.at_limit} onPress={() => act('add-member', a.student_id, 'mem_accepted')} />
              <AppButton small kind="outline" text={t('sp_view')} onPress={() => view(a.student_id)} />
            </View>
          </Card>
        ))
      )}

      <AppText variant="heading" style={styles.section}>
        {t('mem_members')} ({countText(shownMembers.length, members.length)})
      </AppText>
      {shownMembers.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{members.length === 0 ? t('mem_no_members') : t('flt_none')}</AppText>
        </Card>
      ) : (
        shownMembers.map((m) => (
          <Card key={m.student_id} style={styles.card}>
            <AppText variant="bodyStrong">{m.full_name}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {[m.email, facts(m)].filter(Boolean).join(' · ')}
            </AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('mem_joined', { date: m.joined_at.slice(0, 10) })}
            </AppText>
            <View style={styles.actions}>
              <AppButton small kind="outline" text={t('sp_view')} onPress={() => view(m.student_id)} />
              <AppButton small kind="danger" text={t('adm_remove')} disabled={busy !== null} onPress={() => askRemove(m)} />
            </View>
          </Card>
        ))
      )}

      <ChoiceSheet
        visible={openFilter !== null}
        title={openFilter?.label ?? ''}
        choices={openFilter ? [{ value: '', label: t('all') }, ...openFilter.options] : []}
        selected={openFilter ? (filters[openFilter.key] ?? '') : ''}
        onPick={(value) => {
          if (openFilter) setFilters((prev) => ({ ...prev, [openFilter.key]: value }));
          setOpenFilter(null);
        }}
        onClose={() => setOpenFilter(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  section: { marginTop: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1 },
  strong: { fontWeight: '700' },
  input: {
    fontFamily: font.regular,
    color: brand.text,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: brand.card,
  },
});
