import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { ApiError, apiRequest, friendlyError } from '@/lib/api';
import { asList } from '@/lib/list';
import { useSession } from '@/lib/session';
import type { GroupSelection, ManagedGroup, MyMembership, Paginated } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Listed<T> = T[] | Paginated<T>;

// The website's "Select preferences" form: three DIFFERENT groups in order (1st, 2nd, 3rd), why, and my skills.
// Changing the choices = delete the old three, then send the new three (the same steps as the website).
// The form is closed once a group has accepted me, or when the Super Admin closed the choosing.
export default function GroupChoices() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const { pick } = useLocalSearchParams<{ pick?: string }>(); // a group to put first, coming from its page

  const [groups, setGroups] = useState<ManagedGroup[] | null>(null);
  const [existing, setExisting] = useState<GroupSelection[]>([]);
  const [approved, setApproved] = useState(false);
  const [open, setOpen] = useState(true);
  const [choices, setChoices] = useState<[string, string, string]>(['', '', '']);
  const [reason, setReason] = useState('');
  const [skills, setSkills] = useState('');
  const [sheet, setSheet] = useState<0 | 1 | 2 | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const token = accessToken;
        const [g, s] = await Promise.all([
          apiRequest<Listed<ManagedGroup>>('/api/service/groups/', { token }),
          apiRequest<Listed<GroupSelection>>('/api/service/selections/', { token }),
        ]);
        // these two may fail without blocking the form: "in no group" is a 404, and an old server has no configuration
        const member = await apiRequest<MyMembership>('/api/service/groups/my-membership/', { token }).catch(() => null);
        const config = await apiRequest<{ selection_open?: boolean }>('/api/service/configuration/', { token }).catch(() => null);
        if (!alive) return;
        const mine = asList(s).sort((a, b) => a.priority - b.priority);
        setGroups(asList(g));
        setExisting(mine);
        setApproved(!!member && member.role !== 'ADMIN' && (member.memberships ?? []).length > 0);
        setOpen(config?.selection_open !== false);
        if (mine.length >= 3) {
          setChoices([String(mine[0].service_group), String(mine[1].service_group), String(mine[2].service_group)]);
          setReason(mine[0].reason ?? '');
          setSkills(mine[0].skills ?? '');
        } else if (pick) {
          setChoices([pick, '', '']);
        }
      } catch (e) {
        if (alive) setLoadError(friendlyError(e, t('adm_load_failed')));
      }
    })();
    return () => {
      alive = false;
    };
  }, [accessToken, pick, t]);

  if (!groups) {
    return <Screen title={t('select_preferences')}>{loadError ? <ErrorView message={loadError} /> : <LoadingView />}</Screen>;
  }

  const disabled = approved || !open;
  const submitted = existing.length > 0;
  const nameOf = (id: string) => groups.find((g) => String(g.id) === id)?.name ?? '';

  async function save() {
    if (choices.some((c) => !c)) return setError(t('select_three_prefs'));
    if (new Set(choices).size !== 3) return setError(t('all_choices_different'));
    setBusy(true);
    setError('');
    try {
      // the old choices go first, then the new three arrive together
      for (const old of existing) await apiRequest(`/api/service/selections/${old.id}/`, { method: 'DELETE', token: accessToken });
      setExisting([]);
      const selections = choices.map((id, i) => ({ service_group: Number(id), priority: i + 1, skills, reason }));
      await apiRequest('/api/service/selections/', { method: 'POST', body: { selections }, token: accessToken });
      router.back();
    } catch (e) {
      const message = friendlyError(e, t('something_went_wrong'));
      if (e instanceof ApiError && message.includes('currently closed')) setOpen(false);
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  const labels = [t('choice_1st'), t('choice_2nd'), t('choice_3rd')];
  const banner = approved
    ? { text: t('already_approved_msg'), color: brand.success }
    : !open
      ? { text: `${t('selection_closed_msg')} ${t('check_back_later_admin')}`, color: brand.danger }
      : submitted
        ? { text: `${t('already_submitted_msg')} ${t('edit_below_approved')}`, color: brand.warning }
        : { text: t('rank_choices'), color: brand.muted };

  return (
    <Screen title={t('select_preferences')}>
      <Card>
        <AppText color={banner.color}>{banner.text}</AppText>
      </Card>

      <Card style={styles.card}>
        {labels.map((label, i) => (
          <View key={label} style={styles.field}>
            <AppText variant="label" color={brand.muted}>
              {label}
            </AppText>
            <Pressable disabled={disabled} onPress={() => setSheet(i as 0 | 1 | 2)} style={[styles.input, disabled && styles.locked]}>
              <AppText variant="bodyStrong" color={choices[i] ? brand.text : brand.muted}>
                {choices[i] ? nameOf(choices[i]) : t('select_group')}
              </AppText>
            </Pressable>
          </View>
        ))}
        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('reason_choices')}
          </AppText>
          <TextInput
            value={reason}
            onChangeText={setReason}
            editable={!disabled}
            multiline
            placeholder={t('tell_us_why')}
            placeholderTextColor={brand.muted}
            style={[styles.input, styles.tall, disabled && styles.locked]}
          />
        </View>
        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('skills_talents')}
          </AppText>
          <TextInput
            value={skills}
            onChangeText={setSkills}
            editable={!disabled}
            multiline
            placeholder={t('eg_skills')}
            placeholderTextColor={brand.muted}
            style={[styles.input, styles.tall, disabled && styles.locked]}
          />
        </View>
      </Card>

      {error ? (
        <Card style={styles.errorCard}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {error}
          </AppText>
        </Card>
      ) : null}

      <AppButton
        text={busy ? t('adm_working') : approved ? t('already_approved') : !open ? t('selection_closed') : submitted ? t('update_preferences') : t('submit_preferences')}
        disabled={busy || disabled}
        onPress={save}
      />

      <ChoiceSheet
        visible={sheet !== null}
        title={sheet !== null ? labels[sheet] : ''}
        // a group already chosen in another place is left out, so the three are always different
        choices={groups.filter((g) => sheet === null || !choices.some((c, i) => i !== sheet && c === String(g.id))).map((g) => ({ value: String(g.id), label: g.name, hint: g.summary ?? undefined }))}
        selected={sheet !== null ? choices[sheet] : ''}
        onPick={(value) => {
          if (sheet !== null) setChoices((prev) => prev.map((c, i) => (i === sheet ? value : c)) as [string, string, string]);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  field: { gap: 6 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
  locked: { opacity: 0.5 },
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
  tall: { minHeight: 80, textAlignVertical: 'top' },
});
