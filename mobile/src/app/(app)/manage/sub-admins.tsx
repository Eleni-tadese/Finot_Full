import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { UserSearch } from '@/components/user-search';
import { brand } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { put } from '@/lib/handoff';
import { useSession } from '@/lib/session';
import type { AdminGroup, AdminUser, SubAdminRole } from '@/lib/types';
import { useTranslation } from 'react-i18next';

// the order in which the roles are shown, the same as on the website
const ROLE_ORDER = ['SuperAdmin', 'ServiceAdmin', 'EventManager', 'CourseCoordinator', 'FamilyAdmin', 'QAModerator', 'QACounselor'];

// The same rule as the server: a role may need a minimum year of study; a graduate always qualifies.
function yearProblem(person: AdminUser, minYear?: number | null): 'no_year' | 'too_young' | null {
  if (!minYear || person.student_status === 'GRADUATED') return null;
  if (person.batch_year == null) return 'no_year';
  return person.batch_year < minYear ? 'too_young' : null;
}

// Phase 5e (Super Admin): everyone who helps run the platform, grouped by role. Add a person to a role, or take
// them out of it. The Service Admin role is not given here: it comes with running a group (the list at the end
// opens each group's form, where its admin is chosen).
export default function SubAdmins() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const [roles, setRoles] = useState<SubAdminRole[] | null>(null);
  const [groups, setGroups] = useState<AdminGroup[]>([]);
  const [loadError, setLoadError] = useState('');
  const [adding, setAdding] = useState<string | null>(null); // the role a person is being added to
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, g] = await Promise.all([
        apiRequest<SubAdminRole[]>('/api/admin-console/sub-admins/', { token: accessToken }),
        apiRequest<AdminGroup[]>('/api/admin-console/service-groups/', { token: accessToken }),
      ]);
      const rank = (name: string) => (ROLE_ORDER.indexOf(name) === -1 ? 99 : ROLE_ORDER.indexOf(name));
      setRoles([...r].sort((a, b) => rank(a.name) - rank(b.name)));
      setGroups(g);
      setLoadError('');
    } catch (e) {
      setLoadError(friendlyError(e, t('adm_load_failed')));
    }
  }, [accessToken, t]);

  useEffect(() => {
    load();
  }, [load]);

  if (!roles) {
    return <Screen title={t('adm_sub_title')}>{loadError ? <ErrorView message={loadError} onRetry={load} /> : <LoadingView />}</Screen>;
  }

  // how many admin roles each person holds, so the page can say "2 admin roles"
  const roleCount: Record<number, number> = {};
  roles.forEach((r) => r.members.forEach((m) => (roleCount[m.id] = (roleCount[m.id] ?? 0) + 1)));
  const roleLabel = (r: SubAdminRole) => t(`role_${r.name}`, r.label);

  async function change(userId: number, body: Record<string, string>, okText: string) {
    setBusy(true);
    setNote(null);
    try {
      await apiRequest(`/api/admin-console/users/${userId}/`, { method: 'PATCH', body, token: accessToken });
      setNote({ ok: true, text: okText });
      setAdding(null);
      await load();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  function add(role: SubAdminRole, person: AdminUser) {
    if (role.members.some((m) => m.id === person.id)) return setNote({ ok: true, text: `${person.full_name}: ${t('adm_already')}` });
    const problem = yearProblem(person, role.min_year);
    if (problem) return setNote({ ok: false, text: `${person.full_name}: ${problem === 'no_year' ? t('usr_no_year') : t('usr_need_year', { n: role.min_year })}` });
    change(person.id, { add_role: role.name }, t('adm_added_to_role', { name: person.full_name, role: roleLabel(role) }));
  }

  function askRemove(role: SubAdminRole, member: { id: number; full_name: string }) {
    Alert.alert(t('adm_remove'), t('adm_confirm_remove_role', { name: member.full_name, role: roleLabel(role) }), [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: t('adm_remove'), style: 'destructive', onPress: () => change(member.id, { remove_role: role.name }, t('adm_removed')) },
    ]);
  }

  return (
    <Screen title={t('adm_sub_title')} subtitle={t('adm_sub_desc')} onRefresh={load}>
      <View style={styles.stats}>
        <Stat n={Object.keys(roleCount).length} label={t('sub_stat_people')} />
        <Stat n={roles.filter((r) => r.members.length > 0).length} label={t('sub_stat_roles')} />
        <Stat n={groups.filter((g) => !g.admin).length} label={t('sub_stat_groups')} />
      </View>

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {roles.map((role) => {
        const viaGroup = role.name === 'ServiceAdmin';
        return (
          <Card key={role.name} style={styles.card}>
            <View style={styles.line}>
              <AppText variant="heading" style={styles.grow}>
                {roleLabel(role)} ({role.members.length})
              </AppText>
              {viaGroup ? <Chip text={t('sub_via_group')} tone="grey" /> : <AppButton small text={t('adm_add_person')} disabled={busy} onPress={() => setAdding(adding === role.name ? null : role.name)} />}
            </View>
            {role.description ? (
              <AppText variant="caption" color={brand.muted}>
                {role.description}
              </AppText>
            ) : null}

            {adding === role.name ? <UserSearch label={t('adm_add_to_role', { role: roleLabel(role) })} hint={t('adm_type_two')} onPick={(person) => add(role, person)} /> : null}

            {role.members.length === 0 ? (
              <AppText color={brand.muted}>{t('adm_nobody_yet')}</AppText>
            ) : (
              role.members.map((m) => (
                <View key={m.id} style={styles.member}>
                  <View style={styles.grow}>
                    <AppText variant="bodyStrong">{m.full_name}</AppText>
                    <AppText variant="caption" color={brand.muted}>
                      {m.email}
                    </AppText>
                    <View style={styles.chips}>
                      {roleCount[m.id] > 1 ? <Chip text={t('adm_n_roles', { n: roleCount[m.id] })} tone="blue" /> : null}
                      {!m.is_active ? <Chip text={t('adm_inactive')} tone="red" /> : null}
                    </View>
                  </View>
                  <AppButton small kind="danger" text={t('adm_remove')} disabled={busy} onPress={() => askRemove(role, m)} />
                </View>
              ))
            )}

            {viaGroup ? (
              <>
                <AppText variant="bodyStrong">{t('adm_group_admins')}</AppText>
                <AppText variant="caption" color={brand.muted}>
                  {t('adm_group_admins_hint')}
                </AppText>
                {groups.length === 0 ? <AppText color={brand.muted}>{t('adm_no_groups')}</AppText> : null}
                {groups.map((g) => (
                  <View key={g.id} style={styles.member}>
                    <View style={styles.grow}>
                      <AppText variant="bodyStrong">{g.name}</AppText>
                      <AppText variant="caption" color={g.admin ? brand.muted : brand.warning}>
                        {g.admin ? g.admin.full_name : t('adm_no_admin')}
                      </AppText>
                    </View>
                    {/* the group's form is where its admin is chosen (from its members) */}
                    <AppButton
                      small
                      kind="outline"
                      text={t('edit')}
                      disabled={busy}
                      onPress={() => {
                        put('group', g.id, g);
                        router.push(`/manage/group-info?id=${g.id}&admin=1` as never);
                      }}
                    />
                  </View>
                ))}
              </>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="title" color={brand.primary}>
        {n}
      </AppText>
      <AppText variant="caption" color={brand.muted} style={styles.center}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  center: { textAlign: 'center' },
  grow: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: brand.border, paddingTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: brand.card, borderWidth: 1, borderColor: brand.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6 },
});
