import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { AdminFamily } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Person = { id: number; full_name: string; email?: string };

// Search one person by name or email and pick them (the father or the mother).
// The server answers only name and email (a Family Admin must not read the whole user list) and needs 2 letters.
function PersonField({ label, value, onChange }: { label: string; value: Person | null; onChange: (p: Person | null) => void }) {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<Person[]>([]);

  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false; // a slow answer for an old search must not replace a newer one
    const timer = setTimeout(() => {
      apiRequest<{ results: Person[] }>(`/api/admin-console/families/people/?search=${encodeURIComponent(term)}`, { token: accessToken })
        .then((r) => {
          if (!cancelled) setResults(r.results);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, accessToken]);

  return (
    <View style={styles.field}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      {value ? (
        <View style={styles.picked}>
          <View style={styles.grow}>
            <AppText variant="bodyStrong">{value.full_name}</AppText>
            {value.email ? (
              <AppText variant="caption" color={brand.muted}>
                {value.email}
              </AppText>
            ) : null}
          </View>
          <AppButton small kind="danger" text={t('adm_remove')} onPress={() => onChange(null)} />
        </View>
      ) : (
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
          {search.trim().length >= 2 && results.length === 0 ? (
            <AppText variant="caption" color={brand.muted}>
              {t('adm_no_users')}
            </AppText>
          ) : null}
          {results.map((p) => (
            <Pressable
              key={p.id}
              style={styles.result}
              onPress={() => {
                onChange(p);
                setSearch('');
              }}>
              <AppText variant="bodyStrong">{p.full_name}</AppText>
              <AppText variant="caption" color={brand.muted}>
                {p.email}
              </AppText>
            </Pressable>
          ))}
        </>
      )}
    </View>
  );
}

// Phase 6e (Family Admin and Super Admin): create a family by hand, or change / delete one (?id=<family id>).
// The server checks the parents (a man / a woman, year 2 or above, trained, one family per person) and says why not.
export default function FamilyForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;

  const [name, setName] = useState('');
  const [father, setFather] = useState<Person | null>(null);
  const [mother, setMother] = useState<Person | null>(null);
  const [religious, setReligious] = useState('');
  const [members, setMembers] = useState(0);
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Editing: read the family from the list (there is no "one family" address on the server).
  useEffect(() => {
    if (!id) return;
    apiRequest<{ results: AdminFamily[] }>('/api/admin-console/families/', { token: accessToken })
      .then((list) => {
        const family = list.results.find((f) => String(f.id) === id);
        if (!family) return;
        setName(family.name);
        setFather(family.father);
        setMother(family.mother);
        setReligious(family.religious_father ?? '');
        setMembers(family.member_count);
      })
      .catch((e) => setError(friendlyError(e, t('att_err_generic'))))
      .finally(() => setLoading(false));
  }, [id, accessToken, t]);

  async function save() {
    if (!name.trim()) {
      setError(t('fam_name_required'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const body = { name: name.trim(), father_id: father?.id ?? null, mother_id: mother?.id ?? null, religious_father: religious.trim() };
      if (editing) await apiRequest(`/api/admin-console/families/${id}/`, { method: 'PATCH', body, token: accessToken });
      else await apiRequest('/api/admin-console/families/', { method: 'POST', body, token: accessToken });
      router.back();
    } catch (e) {
      setError(friendlyError(e, t('adm_save_failed')));
    } finally {
      setBusy(false);
    }
  }

  function askDelete() {
    Alert.alert(t('fam_delete'), t('fam_delete_confirm', { name, n: members }), [
      { text: t('mng_cancel'), style: 'cancel' },
      {
        text: t('fam_delete'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          setError('');
          try {
            await apiRequest(`/api/admin-console/families/${id}/`, { method: 'DELETE', token: accessToken });
            router.back();
          } catch (e) {
            setError(friendlyError(e, t('adm_save_failed')));
            setBusy(false);
          }
        },
      },
    ]);
  }

  if (loading) return <LoadingView />;

  return (
    <Screen title={editing ? t('fam_set_parents') : t('fam_new')} subtitle={editing ? name : undefined}>
      <Card style={styles.card}>
        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('fam_name')}
          </AppText>
          <TextInput value={name} onChangeText={setName} maxLength={100} style={styles.input} />
        </View>
        <PersonField label={t('fad_father_opt')} value={father} onChange={setFather} />
        <PersonField label={t('fad_mother_opt')} value={mother} onChange={setMother} />
        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('fam_religious')}
          </AppText>
          <TextInput value={religious} onChangeText={setReligious} maxLength={150} style={styles.input} />
        </View>
      </Card>

      {error ? (
        <Card style={styles.errorCard}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {error}
          </AppText>
        </Card>
      ) : null}

      <AppButton text={busy ? t('adm_working') : editing ? t('save') : t('fam_create')} disabled={busy} onPress={save} />
      {editing ? <AppButton kind="danger" text={t('fam_delete')} disabled={busy} onPress={askDelete} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  field: { gap: 6 },
  grow: { flex: 1 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: brand.primary, backgroundColor: brand.primarySoft, borderRadius: 12, padding: 10 },
  result: { borderWidth: 1, borderColor: brand.border, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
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
});
