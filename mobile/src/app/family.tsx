import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, RefreshControl, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { timeAgo } from '@/lib/time-ago';
import type { FamilyChild, FamilyPerson, MyFamily } from '@/lib/types';

// A father or mother: name, and tap to call or write.
function ParentCard({ label, person }: { label: string; person: FamilyPerson | null }) {
  const { t } = useTranslation();
  return (
    <Card style={styles.person}>
      <Avatar name={person?.name ?? '?'} size={48} />
      <View style={styles.personText}>
        <AppText variant="label" color={brand.muted}>
          {label}
        </AppText>
        {person ? (
          <>
            <AppText variant="bodyStrong">{person.name}</AppText>
            {person.phone ? (
              <AppText color={brand.primary} onPress={() => Linking.openURL(`tel:${person.phone}`)}>
                {person.phone}
              </AppText>
            ) : null}
            {person.email ? (
              <AppText color={brand.primary} onPress={() => Linking.openURL(`mailto:${person.email}`)}>
                {person.email}
              </AppText>
            ) : null}
          </>
        ) : (
          <AppText color={brand.muted}>{t('fam_not_named')}</AppText>
        )}
      </View>
    </Card>
  );
}

// A brother, a sister or a child of the family.
function MemberRow({ member, showMore }: { member: FamilyChild; showMore: boolean }) {
  const { t } = useTranslation();
  const course = member.course_attendance;
  return (
    <Card style={styles.person}>
      <Avatar name={member.name} size={44} />
      <View style={styles.personText}>
        <AppText variant="bodyStrong">{member.name}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {[member.year ? t('fam_year_n', { n: member.year }) : null, member.department].filter(Boolean).join(' · ')}
        </AppText>
        {member.phone ? (
          <AppText color={brand.primary} onPress={() => Linking.openURL(`tel:${member.phone}`)}>
            {member.phone}
          </AppText>
        ) : null}
        {showMore && course?.percentage != null ? (
          <Chip text={t('fam_classes_pct', { n: course.percentage })} tone={course.percentage >= 75 ? 'green' : 'amber'} />
        ) : null}
      </View>
    </Card>
  );
}

// The page frame. The back arrow and the title come from the header (see app/_layout.tsx), so no Screen here.
function Page({ children, onRefresh, refreshing = false }: { children: ReactNode; onRefresh?: () => void; refreshing?: boolean }) {
  return (
    // the keyboard must not cover the message box (the app draws edge to edge, see Screen)
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.page}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[brand.primary]} tintColor={brand.primary} /> : undefined
        }>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// Write to the family. A father or mother (or a manager) writes to everyone or to ONE child; a child's message is
// always a reply to the father and mother only (the server decides this, whatever the phone sends).
function MessageBox({ family, onSent }: { family: MyFamily; onSent: () => void }) {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const isParent = family.my_role !== 'child';
  const [body, setBody] = useState('');
  const [to, setTo] = useState<number>(0); // 0 = everyone in the family
  const [alsoEmail, setAlsoEmail] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function send() {
    if (!body.trim() || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await apiRequest<{ told: number; emailed: number }>('/api/service/families/my-family/messages/', {
        method: 'POST',
        body: { body: body.trim(), to_student_id: to || null, email: alsoEmail },
        token: accessToken,
      });
      setNote({ ok: true, text: [t('fam_msg_sent', { n: res.told }), alsoEmail ? t('fam_msg_emailed', { n: res.emailed }) : ''].filter(Boolean).join(' ') });
      setBody('');
      onSent();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  const toName = to ? (family.children.find((c) => c.id === to)?.name ?? '') : t('fam_to_all');

  return (
    <Card style={styles.message}>
      <AppText variant="caption" color={brand.muted}>
        {isParent ? t('fam_write_hint') : t('fam_reply_hint')}
      </AppText>
      {isParent && family.children.length > 0 ? (
        <AppButton small kind="outline" text={`${t('fam_to')}: ${toName}`} onPress={() => setSheet(true)} />
      ) : null}
      <TextInput
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={2000}
        placeholder={isParent ? t('fam_msg_placeholder') : t('fam_reply_placeholder')}
        placeholderTextColor={brand.muted}
        style={styles.input}
      />
      {isParent ? (
        <View style={styles.person}>
          <AppText style={styles.personText}>{t('fam_also_email')}</AppText>
          <Switch value={alsoEmail} onValueChange={setAlsoEmail} trackColor={{ true: brand.primary }} />
        </View>
      ) : null}
      {note ? (
        <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
          {note.text}
        </AppText>
      ) : null}
      <AppButton text={busy ? t('adm_working') : isParent ? t('fam_send') : t('fam_reply')} disabled={busy || !body.trim()} onPress={send} />
      <ChoiceSheet
        visible={sheet}
        title={t('fam_to')}
        choices={[{ value: 0, label: t('fam_to_all') }, ...family.children.map((c) => ({ value: c.id, label: c.name }))]}
        selected={to}
        onPick={(value) => {
          setTo(value);
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
    </Card>
  );
}

export default function FamilyScreen() {
  const { t } = useTranslation();
  const { data: family, error, loading, refreshing, reload, retry } = useApi<MyFamily>('/api/service/families/my-family/');

  if (loading && !family) {
    return (
      <Page>
        <LoadingView />
      </Page>
    );
  }

  // 404 is not a fault: the person simply has no family yet.
  if (error && !family) {
    return (
      <Page>
        {error.status === 404 ? (
          <EmptyView icon="groups" message={t('fam_none_yet')} />
        ) : (
          <ErrorView message={error.message} onRetry={retry} />
        )}
      </Page>
    );
  }

  if (!family) return null;

  const isParent = family.my_role !== 'child';
  const members = isParent ? family.children : family.siblings;

  return (
    <Page onRefresh={reload} refreshing={refreshing}>
      <View>
        <AppText variant="title">{family.name}</AppText>
        <AppText color={brand.muted}>{t('fam_members_n', { n: family.member_count })}</AppText>
      </View>
      {family.religious_father ? (
        <Card>
          <AppText variant="label" color={brand.muted}>
            {t('fam_confession_father')}
          </AppText>
          <AppText variant="bodyStrong">{family.religious_father}</AppText>
        </Card>
      ) : null}

      <ParentCard label={t('fam_father')} person={family.father} />
      <ParentCard label={t('fam_mother')} person={family.mother} />

      <AppText variant="heading" style={styles.section}>
        {isParent ? t('fam_children') : t('fam_siblings')}
      </AppText>
      {members.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('fam_nobody')}</AppText>
        </Card>
      ) : (
        members.map((m) => <MemberRow key={m.id} member={m} showMore={isParent} />)
      )}

      <AppText variant="heading" style={styles.section}>
        {t('fam_messages')}
      </AppText>
      {family.can_send ? <MessageBox family={family} onSent={reload} /> : null}
      {family.messages.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('fam_no_messages')}</AppText>
        </Card>
      ) : (
        family.messages.map((m) => (
          <Card key={m.id} style={styles.message}>
            <AppText variant="caption" color={brand.muted}>
              {(m.mine ? t('fam_you') : (m.sender ?? '')) + (m.to ? ` → ${m.to}` : '') + ` · ${timeAgo(m.created_at)}`}
            </AppText>
            <AppText>{m.body}</AppText>
          </Card>
        ))
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14, paddingBottom: 32, width: '100%', maxWidth: 760, alignSelf: 'center' },
  section: { marginTop: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  personText: { flex: 1, gap: 2 },
  message: { gap: 8 },
  flex: { flex: 1 },
  input: {
    minHeight: 80,
    textAlignVertical: 'top',
    fontFamily: font.regular,
    color: brand.text,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    padding: 12,
    backgroundColor: brand.background,
  },
});
