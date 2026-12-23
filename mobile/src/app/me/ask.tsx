import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { QA_CATEGORIES } from '@/lib/qa';
import { useSession } from '@/lib/session';
import { useTranslation } from 'react-i18next';

// Ask a question. PUBLIC: everybody reads it after a moderator approves it, under a nickname.
// PRIVATE: only a counselor reads it; the student may stay anonymous (the default) and may get an email when it
// is answered. The answer is read in "My private questions".
export default function AskQuestion() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken, user } = useSession();
  const [isPrivate, setIsPrivate] = useState(false);
  const [anonymous, setAnonymous] = useState(true);
  const [emailMe, setEmailMe] = useState(true);
  const [nickname, setNickname] = useState('');
  const [category, setCategory] = useState('');
  const [question, setQuestion] = useState('');
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fullName = [user?.first_name, user?.middle_name, user?.last_name].filter(Boolean).join(' ');
  const showNickname = !isPrivate || anonymous;

  async function send() {
    if (!category) return setError(t('missing_category'));
    if (!question.trim()) return setError(t('missing_qa_fields'));
    setBusy(true);
    setError('');
    try {
      await apiRequest('/api/qa/questions/', {
        method: 'POST',
        token: accessToken,
        body: {
          // a public question, or an anonymous private one, shows only the nickname
          display_name: showNickname ? nickname.trim() || 'Anonymous' : fullName || 'Anonymous',
          category,
          question_body: question.trim(),
          visibility: isPrivate ? 'PRIVATE' : 'PUBLIC',
          anonymous: isPrivate ? anonymous : true,
          email_on_answer: isPrivate ? emailMe : true,
        },
      });
      Alert.alert(isPrivate ? t('private_question_posted') : t('question_posted'), isPrivate ? t('private_question_posted_text') : t('question_posted_text'), [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e) {
      setError(friendlyError(e, t('something_went_wrong')));
    } finally {
      setBusy(false);
    }
  }

  const option = (title: string, hint: string, value: boolean, onChange: (v: boolean) => void) => (
    <View style={styles.switchRow}>
      <View style={styles.grow}>
        <AppText variant="bodyStrong">{title}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {hint}
        </AppText>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: brand.primary }} />
    </View>
  );

  return (
    <Screen title={t('ask_question')} subtitle={t('identity_anonymous')}>
      <Card style={styles.card}>
        <AppText variant="label" color={brand.muted}>
          {t('question_type')} *
        </AppText>
        <View style={styles.row}>
          <AppButton style={styles.grow} kind={!isPrivate ? 'primary' : 'outline'} text={t('public')} onPress={() => setIsPrivate(false)} />
          <AppButton style={styles.grow} kind={isPrivate ? 'primary' : 'outline'} text={t('private')} onPress={() => setIsPrivate(true)} />
        </View>

        {isPrivate ? (
          <>
            {option(t('qa_anonymous'), t('qa_anonymous_hint'), anonymous, setAnonymous)}
            {option(t('qa_email_me'), t('qa_email_me_hint'), emailMe, setEmailMe)}
          </>
        ) : null}

        {showNickname ? (
          <View style={styles.field}>
            <AppText variant="label" color={brand.muted}>
              {t('nickname_optional')}
            </AppText>
            <TextInput value={nickname} onChangeText={setNickname} placeholder={t('nickname_placeholder')} placeholderTextColor={brand.muted} maxLength={50} style={styles.input} />
          </View>
        ) : null}

        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('category')} *
          </AppText>
          <Pressable onPress={() => setSheet(true)} style={styles.input}>
            <AppText variant="bodyStrong" color={category ? brand.text : brand.muted}>
              {category ? t(QA_CATEGORIES.find((c) => c.id === category)?.key ?? 'cat_other') : t('select_category')}
            </AppText>
          </Pressable>
        </View>

        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('your_question')} *
          </AppText>
          <TextInput
            value={question}
            onChangeText={setQuestion}
            multiline
            placeholder={t('type_question_here')}
            placeholderTextColor={brand.muted}
            style={[styles.input, styles.tall]}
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

      <AppButton text={busy ? t('posting') : t('post_question')} disabled={busy} onPress={send} />

      <ChoiceSheet
        visible={sheet}
        title={t('category')}
        choices={QA_CATEGORIES.map((c) => ({ value: c.id, label: t(c.key) }))}
        selected={category}
        onPick={(value) => {
          setCategory(value);
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  field: { gap: 6 },
  row: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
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
  tall: { minHeight: 120, textAlignVertical: 'top' },
});
