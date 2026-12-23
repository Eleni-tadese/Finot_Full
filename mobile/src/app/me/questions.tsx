import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { usePaginated } from '@/hooks/use-paginated';
import { apiRequest, friendlyError } from '@/lib/api';
import { QA_CATEGORIES } from '@/lib/qa';
import { useSession } from '@/lib/session';
import { timeAgo } from '@/lib/time-ago';
import type { QaQuestion } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Tab = 'public' | 'private' | 'mine';

// The website's Q&A page for a student, in three tabs:
//   public   the approved public questions of everybody, with search and a category filter; anyone may answer
//            (an answer waits for the moderator)
//   private  MY private questions and what the counselor answered
//   mine     everything I asked in public, also what is still waiting for approval (so it does not "disappear")
// I may change or delete a question of my own, and delete an answer of my own.
export default function MyQuestions() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken, user } = useSession();
  const [tab, setTab] = useState<Tab>('public');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState(''); // the search after the person stopped typing
  const [category, setCategory] = useState('');
  const [sheet, setSheet] = useState(false);
  const [open, setOpen] = useState<string | null>(null); // the question whose answers are shown
  const [answering, setAnswering] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  // wait a moment after the last letter before asking the server
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 400);
    return () => clearTimeout(timer);
  }, [search]);

  const params = [query ? `search=${encodeURIComponent(query)}` : '', category ? `category=${encodeURIComponent(category)}` : ''].filter(Boolean).join('&');
  const publicList = usePaginated<QaQuestion>(`/api/qa/questions/${params ? `?${params}` : ''}`);
  // a null path loads nothing: only the open tab asks the server
  const privateList = useApi<QaQuestion[]>(tab === 'private' ? '/api/qa/questions/private-inbox/' : null);
  const mineList = useApi<{ questions: QaQuestion[] }>(tab === 'mine' ? '/api/qa/questions/my-contributions/' : null);

  const reloadPublic = publicList.reload;
  const reloadPrivate = privateList.reload;
  const reloadMine = mineList.reload;
  const reloadAll = useCallback(() => {
    reloadPublic();
    if (tab === 'private') reloadPrivate();
    if (tab === 'mine') reloadMine();
  }, [reloadPublic, reloadPrivate, reloadMine, tab]);
  // Coming back from "Ask a question": show it.
  useFocusEffect(reloadAll);

  const items: QaQuestion[] =
    tab === 'public' ? publicList.items : tab === 'private' ? (privateList.data ?? []) : (mineList.data?.questions ?? []).filter((q) => q.visibility === 'PUBLIC');
  const active = tab === 'public' ? publicList : tab === 'private' ? privateList : mineList;
  const firstLoad = active.loading && items.length === 0;

  const categoryName = (id: string) => t(QA_CATEGORIES.find((c) => c.id.toLowerCase() === id.toLowerCase())?.key ?? 'cat_other');

  async function run(action: () => Promise<unknown>, okText: string, failText: string) {
    setBusy(true);
    setNote(null);
    try {
      await action();
      setNote({ ok: true, text: okText });
      reloadAll();
      return true;
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, failText) || failText });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function sendAnswer(q: QaQuestion) {
    const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'Anonymous';
    const sent = await run(
      () => apiRequest('/api/qa/answers/', { method: 'POST', body: { question: q.id, display_name: name, answer_body: text.trim() }, token: accessToken }),
      t('qa_answer_sent'),
      t('failed_post_answer'),
    );
    if (sent) {
      setAnswering(null);
      setText('');
    }
  }

  async function saveQuestion(q: QaQuestion) {
    const saved = await run(
      () => apiRequest(`/api/qa/questions/${q.id}/`, { method: 'PATCH', body: { question_body: text.trim() }, token: accessToken }),
      // a public question that was already approved goes back to the moderator after a change
      q.is_approved && q.visibility === 'PUBLIC' ? t('question_updated_moderation') : t('question_updated'),
      t('failed_update_question'),
    );
    if (saved) {
      setEditing(null);
      setText('');
    }
  }

  function askDelete(kind: 'question' | 'answer', id: string | number) {
    const isQuestion = kind === 'question';
    Alert.alert(t('delete'), t(isQuestion ? 'delete_question_confirm' : 'delete_answer_confirm'), [
      { text: t('mng_cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () =>
          run(
            () => apiRequest(`/api/qa/${isQuestion ? 'questions' : 'answers'}/${id}/`, { method: 'DELETE', token: accessToken }),
            t(isQuestion ? 'question_deleted' : 'answer_deleted'),
            t(isQuestion ? 'failed_delete_question' : 'failed_delete_answer'),
          ),
      },
    ]);
  }

  const tabButton = (key: Tab, label: string) => (
    <Pressable key={key} onPress={() => setTab(key)} style={[styles.tab, tab === key && styles.tabOn]}>
      <AppText variant="caption" color={tab === key ? '#ffffff' : brand.primary} style={styles.center}>
        {label}
      </AppText>
    </Pressable>
  );

  const emptyText =
    tab === 'private' ? t('no_private_questions') : tab === 'public' && (query || category) ? t('no_questions_match_filter') : tab === 'mine' ? t('qa_none_mine') : t('no_questions_yet');

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
      <FlatList
        data={firstLoad ? [] : items}
        keyExtractor={(q) => q.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshing={tab === 'public' ? publicList.refreshing : false}
        onRefresh={reloadAll}
        onEndReached={tab === 'public' ? publicList.loadMore : undefined}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText color={brand.muted}>{tab === 'private' ? t('private_questions_description') : t('qa_page_description')}</AppText>
            <AppButton text={t('ask_question')} onPress={() => router.push('/me/ask' as never)} />
            <View style={styles.tabs}>
              {tabButton('public', t('public_questions'))}
              {tabButton('private', t('my_private_questions'))}
              {tabButton('mine', t('qa_tab_mine'))}
            </View>
            {tab === 'public' ? (
              <>
                <TextInput value={search} onChangeText={setSearch} placeholder={t('qa_search')} placeholderTextColor={brand.muted} autoCorrect={false} style={styles.input} />
                <AppButton small kind={category ? 'primary' : 'outline'} text={category ? categoryName(category) : t('category')} onPress={() => setSheet(true)} />
              </>
            ) : null}
            {note ? (
              <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
                <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
                  {note.text}
                </AppText>
              </Card>
            ) : null}
            {firstLoad ? <LoadingView /> : null}
            {active.error && items.length === 0 ? <ErrorView message={active.error.message} onRetry={active.retry} /> : null}
          </View>
        }
        ListEmptyComponent={firstLoad || active.error ? undefined : <EmptyView icon="forum" message={emptyText} />}
        renderItem={({ item: q }) => {
          const mineQ = q.user !== null && q.user === user?.id;
          const isOpen = open === q.id;
          const waiting = q.visibility === 'PUBLIC' && !q.is_approved;
          return (
            <Card style={styles.card}>
              <View style={styles.chips}>
                <Chip text={categoryName(q.category)} tone="blue" />
                {waiting ? <Chip text={t('pending')} tone="amber" /> : null}
                <Chip text={q.answers.length > 0 ? t('answered') : t('awaiting_answer')} tone={q.answers.length > 0 ? 'green' : 'grey'} />
                <Chip text={timeAgo(q.created_at)} tone="grey" />
              </View>
              <AppText variant="caption" color={brand.muted}>
                {q.display_name}
              </AppText>

              {editing === q.id ? (
                <>
                  <TextInput value={text} onChangeText={setText} multiline style={[styles.input, styles.tall]} />
                  <View style={styles.actions}>
                    <AppButton small text={t('save')} disabled={busy || !text.trim()} onPress={() => saveQuestion(q)} />
                    <AppButton small kind="outline" text={t('mng_cancel')} onPress={() => setEditing(null)} />
                  </View>
                </>
              ) : (
                <AppText variant="bodyStrong">{q.question_body}</AppText>
              )}

              {isOpen
                ? q.answers.map((a) => (
                    <View key={a.id} style={styles.answer}>
                      <AppText variant="caption" color={brand.muted}>
                        {t('answers_by', { name: a.display_name })} · {timeAgo(a.created_at)}
                      </AppText>
                      <AppText>{a.answer_body}</AppText>
                      {a.responder !== null && a.responder === user?.id ? (
                        <AppText variant="caption" color={brand.danger} onPress={() => askDelete('answer', a.id)}>
                          {t('delete')}
                        </AppText>
                      ) : null}
                    </View>
                  ))
                : null}

              {answering === q.id ? (
                <>
                  <TextInput value={text} onChangeText={setText} multiline placeholder={t('write_answer')} placeholderTextColor={brand.muted} style={[styles.input, styles.tall]} />
                  <View style={styles.actions}>
                    <AppButton small text={t('post_answer')} disabled={busy || !text.trim()} onPress={() => sendAnswer(q)} />
                    <AppButton small kind="outline" text={t('mng_cancel')} onPress={() => setAnswering(null)} />
                  </View>
                </>
              ) : null}

              <View style={styles.actions}>
                {q.answers.length > 0 ? (
                  <AppButton small kind="outline" text={`${t('answers_count', { count: q.answers.length })} ${isOpen ? '▲' : '▼'}`} onPress={() => setOpen(isOpen ? null : q.id)} />
                ) : null}
                {q.visibility === 'PUBLIC' && q.is_approved && answering !== q.id ? (
                  <AppButton
                    small
                    kind="outline"
                    text={t('qa_write_answer_btn')}
                    onPress={() => {
                      setAnswering(q.id);
                      setEditing(null);
                      setText('');
                    }}
                  />
                ) : null}
                {mineQ && editing !== q.id ? (
                  <>
                    <AppButton
                      small
                      kind="outline"
                      text={t('edit')}
                      disabled={busy}
                      onPress={() => {
                        setEditing(q.id);
                        setAnswering(null);
                        setText(q.question_body);
                      }}
                    />
                    <AppButton small kind="danger" text={t('delete')} disabled={busy} onPress={() => askDelete('question', q.id)} />
                  </>
                ) : null}
              </View>
            </Card>
          );
        }}
      />

      <ChoiceSheet
        visible={sheet}
        title={t('category')}
        choices={[{ value: '', label: t('all') }, ...QA_CATEGORIES.map((c) => ({ value: c.id, label: t(c.key) }))]}
        selected={category}
        onPick={(value) => {
          setCategory(value);
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.background },
  list: { padding: 20, gap: 12, flexGrow: 1 },
  header: { gap: 10, marginBottom: 4 },
  card: { gap: 8 },
  center: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, borderColor: brand.primary, justifyContent: 'center' },
  tabOn: { backgroundColor: brand.primary },
  answer: { backgroundColor: brand.primarySoft, borderRadius: 12, padding: 12, gap: 4 },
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
  tall: { minHeight: 90, textAlignVertical: 'top' },
});
