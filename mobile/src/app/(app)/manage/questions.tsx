import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { ApiError, apiRequest } from '@/lib/api';
import { timeAgo } from '@/lib/time-ago';
import { hasRole, ROLES } from '@/lib/roles';
import { useSession } from '@/lib/session';
import type { MyAnswer, PendingAnswer, PrivateQuestion, PublicQuestion, StaleQuestion } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Tab = 'questions' | 'answers' | 'unanswered' | 'private' | 'mine';
const TAB_LABEL: Record<Tab, string> = {
  questions: 'mng_q_tab_questions',
  answers: 'mng_q_tab_answers',
  unanswered: 'mng_q_tab_unanswered',
  private: 'mng_q_tab_private',
  mine: 'mng_q_tab_mine',
};

// Step R5: questions for the QA Moderator (approve public questions and answers) and the QA Counselor (answer the
// private questions in their queue). The server decides who sees what: the counselor's list already hides the asker's
// real name unless the student chose to be named.
// Phase 4 added: Reject (a moderator deletes an unfit question or answer), the tab "Unanswered" (public questions
// waiting for over a week: the moderator's answer is published at once) and the tab "My answers" (history + edit).
export default function ManageQuestions() {
  const { t } = useTranslation();
  const { accessToken, user } = useSession();
  const isModerator = hasRole(user, ROLES.qaModerator);
  const isCounselor = hasRole(user, ROLES.qaCounselor);
  const tabs: Tab[] = [...(isModerator ? (['questions', 'answers', 'unanswered'] as Tab[]) : []), ...(isCounselor ? (['private'] as Tab[]) : []), 'mine'];
  const [tab, setTab] = useState<Tab>(tabs[0] ?? 'questions');

  // Only the active tab loads (a null path loads nothing).
  const questions = useApi<PublicQuestion[]>(tab === 'questions' && isModerator ? '/api/qa/questions/moderation-queue/' : null);
  const answers = useApi<PendingAnswer[]>(tab === 'answers' && isModerator ? '/api/qa/answers/pending/' : null);
  const priv = useApi<PrivateQuestion[]>(tab === 'private' && isCounselor ? '/api/qa/questions/counselor-queue/' : null);
  const stale = useApi<StaleQuestion[]>(tab === 'unanswered' && isModerator ? '/api/qa/questions/unanswered/' : null);
  const mine = useApi<{ answers: MyAnswer[] }>(tab === 'mine' ? '/api/qa/questions/my-contributions/' : null);
  const [editing, setEditing] = useState<number | null>(null); // the answer of mine that is being changed
  const [editText, setEditText] = useState('');
  const [shownQuestions, setShownQuestions] = useState<Record<string, string>>({}); // question id -> its text, loaded on demand

  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  async function post(path: string, body: unknown, key: string, okText: string, reload: () => void) {
    setBusy(key);
    setNote(null);
    try {
      await apiRequest(path, { method: 'POST', body, token: accessToken });
      setNote({ ok: true, text: okText });
      reload();
      return true;
    } catch (e) {
      setNote({ ok: false, text: e instanceof ApiError ? e.message : t('att_err_generic') });
      return false;
    } finally {
      setBusy(null);
    }
  }

  function confirmApprove(path: string, key: string, reload: () => void) {
    Alert.alert(t('mng_q_approve'), t('mng_q_approve_confirm'), [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: t('mng_q_approve'), onPress: () => post(path, {}, key, t('mng_q_approved'), reload) },
    ]);
  }

  // One request that is not a POST (DELETE to reject, PATCH to edit), with the same note and busy handling.
  async function change(method: 'DELETE' | 'PATCH', path: string, body: unknown, key: string, okText: string, failText: string, reload: () => void) {
    setBusy(key);
    setNote(null);
    try {
      await apiRequest(path, { method, body, token: accessToken });
      setNote({ ok: true, text: okText });
      reload();
      return true;
    } catch (e) {
      setNote({ ok: false, text: e instanceof ApiError && e.message ? e.message : failText });
      return false;
    } finally {
      setBusy(null);
    }
  }

  // Reject = delete. It cannot be undone, so the app always asks first.
  function confirmReject(kind: 'question' | 'answer', id: string | number, reload: () => void) {
    const isQuestion = kind === 'question';
    Alert.alert(t('reject'), t(isQuestion ? 'confirm_reject_question' : 'confirm_reject_answer'), [
      { text: t('mng_cancel'), style: 'cancel' },
      {
        text: t('reject'),
        style: 'destructive',
        onPress: () =>
          change(
            'DELETE',
            `/api/qa/${isQuestion ? 'questions' : 'answers'}/${id}/`,
            undefined,
            String(id),
            t(isQuestion ? 'question_rejected' : 'answer_rejected'),
            t(isQuestion ? 'failed_to_reject_question' : 'failed_to_reject_answer'),
            reload,
          ),
      },
    ]);
  }

  // A moderator answers a public question that waited too long: published right away.
  async function publishAnswer(question: StaleQuestion) {
    const name = `${user?.first_name ?? ''} ${user?.last_name ?? ''}`.trim() || 'Moderator';
    const sent = await post('/api/qa/answers/', { question: question.id, display_name: name, answer_body: reply.trim() }, question.id, t('mod_answer_published'), stale.reload);
    if (sent) {
      setReply('');
      setReplyFor(null);
    }
  }

  async function saveEdit(answer: MyAnswer) {
    const saved = await change('PATCH', `/api/qa/answers/${answer.id}/`, { answer_body: editText.trim() }, `a${answer.id}`, t('mng_q_edited'), t('failed_post_answer'), mine.reload);
    if (saved) setEditing(null);
  }

  async function showQuestion(id: string) {
    try {
      const q = await apiRequest<{ question_body: string }>(`/api/qa/questions/${id}/`, { token: accessToken });
      setShownQuestions((prev) => ({ ...prev, [id]: q.question_body }));
    } catch (e) {
      setNote({ ok: false, text: e instanceof ApiError && e.message ? e.message : t('att_err_generic') });
    }
  }

  async function sendAnswer(question: PrivateQuestion) {
    const name = `${user?.first_name ?? ''} ${user?.last_name ?? ''}`.trim() || 'Finot';
    const sent = await post(
      '/api/qa/answers/',
      { question: question.id, display_name: name, answer_body: reply.trim() },
      question.id,
      t('mng_q_sent'),
      priv.reload,
    );
    if (sent) {
      setReply('');
      setReplyFor(null);
    }
  }

  const active = tab === 'questions' ? questions : tab === 'answers' ? answers : tab === 'unanswered' ? stale : tab === 'mine' ? mine : priv;
  const myAnswers = mine.data?.answers ?? [];
  // "nothing here" for the open tab (My answers comes inside an object, the others are plain lists)
  const emptyText =
    tab === 'mine' ? (mine.data && myAnswers.length === 0 ? t('mng_q_no_mine') : '') : Array.isArray(active.data) && active.data.length === 0 ? (tab === 'unanswered' ? t('mod_no_stale') : t('mng_q_none')) : '';

  return (
    <Screen title={t('mng_sec_questions')} onRefresh={active.reload} refreshing={active.refreshing}>
      {tabs.length > 1 ? (
        <View style={styles.tabs}>
          {tabs.map((k) => (
            <Pressable key={k} onPress={() => setTab(k)} style={[styles.tabItem, tab === k && styles.tabItemActive]}>
              <AppText variant="caption" color={tab === k ? '#ffffff' : brand.primary} style={styles.center}>
                {t(TAB_LABEL[k])}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {tab === 'private' ? (
        <AppText variant="caption" color={brand.muted}>
          {t('mng_q_private_note')}
        </AppText>
      ) : null}

      {note ? (
        <Card style={[styles.gap, { borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }]}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {active.loading && !active.data ? <LoadingView /> : null}
      {active.error && !active.data ? <ErrorView message={active.error.message} onRetry={active.retry} /> : null}
      {emptyText ? <EmptyView icon="check-circle" message={emptyText} /> : null}

      {tab === 'questions'
        ? (questions.data ?? []).map((q) => (
            <Card key={q.id} style={styles.gap}>
              <View style={styles.chips}>
                <Chip text={q.category} tone="blue" />
                <Chip text={timeAgo(q.created_at)} tone="grey" />
              </View>
              <AppText variant="caption" color={brand.muted}>
                {t('mng_q_asker', { name: q.display_name })}
              </AppText>
              <AppText>{q.question_body}</AppText>
              <Pressable
                style={[styles.button, busy === q.id && styles.disabled]}
                disabled={busy !== null}
                onPress={() => confirmApprove(`/api/qa/questions/${q.id}/approve/`, q.id, questions.reload)}>
                <AppText variant="bodyStrong" color="#ffffff">
                  {t('mng_q_approve')}
                </AppText>
              </Pressable>
              <Pressable style={[styles.reject, busy !== null && styles.disabled]} disabled={busy !== null} onPress={() => confirmReject('question', q.id, questions.reload)}>
                <AppText variant="bodyStrong" color={brand.danger}>
                  {t('reject')}
                </AppText>
              </Pressable>
            </Card>
          ))
        : null}

      {tab === 'answers'
        ? (answers.data ?? []).map((a) => (
            <Card key={a.id} style={styles.gap}>
              <View style={styles.chips}>
                <Chip text={a.question_category} tone="blue" />
                <Chip text={timeAgo(a.created_at)} tone="grey" />
              </View>
              <AppText variant="caption" color={brand.muted}>
                {a.question_body}
              </AppText>
              <View style={styles.answerBox}>
                <AppText variant="caption" color={brand.muted}>
                  {t('mng_q_from', { name: a.display_name })}
                </AppText>
                <AppText>{a.answer_body}</AppText>
              </View>
              <Pressable
                style={[styles.button, busy === String(a.id) && styles.disabled]}
                disabled={busy !== null}
                onPress={() => confirmApprove(`/api/qa/answers/${a.id}/approve/`, String(a.id), answers.reload)}>
                <AppText variant="bodyStrong" color="#ffffff">
                  {t('mng_q_approve')}
                </AppText>
              </Pressable>
              <Pressable style={[styles.reject, busy !== null && styles.disabled]} disabled={busy !== null} onPress={() => confirmReject('answer', a.id, answers.reload)}>
                <AppText variant="bodyStrong" color={brand.danger}>
                  {t('reject')}
                </AppText>
              </Pressable>
            </Card>
          ))
        : null}

      {tab === 'unanswered' ? (
        <AppText variant="caption" color={brand.muted}>
          {t('mod_stale_desc')}
        </AppText>
      ) : null}
      {tab === 'unanswered'
        ? (stale.data ?? []).map((q) => {
            const open = replyFor === q.id;
            return (
              <Card key={q.id} style={styles.gap}>
                <View style={styles.chips}>
                  <Chip text={q.category} tone="blue" />
                  <Chip text={t('mod_days_waiting', { n: q.days_waiting })} tone="amber" />
                </View>
                <AppText variant="caption" color={brand.muted}>
                  {t('mng_q_asker', { name: q.display_name })}
                </AppText>
                <AppText>{q.question_body}</AppText>
                {q.pending_answers > 0 ? (
                  <AppText variant="caption" color={brand.warning}>
                    {t('mod_has_pending', { n: q.pending_answers })}
                  </AppText>
                ) : null}
                {open ? (
                  <>
                    <TextInput value={reply} onChangeText={setReply} multiline placeholder={t('mng_q_placeholder')} placeholderTextColor={brand.muted} style={styles.input} />
                    <View style={styles.row}>
                      <Pressable
                        style={[styles.button, styles.flex, (reply.trim().length === 0 || busy !== null) && styles.disabled]}
                        disabled={reply.trim().length === 0 || busy !== null}
                        onPress={() => publishAnswer(q)}>
                        <AppText variant="bodyStrong" color="#ffffff">
                          {t('mod_publish_answer')}
                        </AppText>
                      </Pressable>
                      <Pressable
                        style={styles.outline}
                        onPress={() => {
                          setReplyFor(null);
                          setReply('');
                        }}>
                        <AppText variant="bodyStrong" color={brand.primary}>
                          {t('mng_cancel')}
                        </AppText>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <Pressable
                    style={styles.outline}
                    onPress={() => {
                      setReplyFor(q.id);
                      setReply('');
                    }}>
                    <AppText variant="bodyStrong" color={brand.primary}>
                      {t('mng_q_answer')}
                    </AppText>
                  </Pressable>
                )}
              </Card>
            );
          })
        : null}

      {tab === 'mine'
        ? myAnswers.map((a) => {
            const open = editing === a.id;
            return (
              <Card key={a.id} style={styles.gap}>
                <View style={styles.chips}>
                  <Chip text={a.is_approved ? t('mng_q_live') : t('pending')} tone={a.is_approved ? 'green' : 'amber'} />
                  <Chip text={timeAgo(a.created_at)} tone="grey" />
                </View>
                {shownQuestions[a.question] ? (
                  <AppText variant="caption" color={brand.muted}>
                    {shownQuestions[a.question]}
                  </AppText>
                ) : (
                  <AppText variant="caption" color={brand.primary} onPress={() => showQuestion(a.question)}>
                    {t('mng_q_show_question')}
                  </AppText>
                )}
                {open ? (
                  <>
                    <TextInput value={editText} onChangeText={setEditText} multiline style={styles.input} />
                    <View style={styles.row}>
                      <Pressable
                        style={[styles.button, styles.flex, (editText.trim().length === 0 || busy !== null) && styles.disabled]}
                        disabled={editText.trim().length === 0 || busy !== null}
                        onPress={() => saveEdit(a)}>
                        <AppText variant="bodyStrong" color="#ffffff">
                          {t('save')}
                        </AppText>
                      </Pressable>
                      <Pressable style={styles.outline} onPress={() => setEditing(null)}>
                        <AppText variant="bodyStrong" color={brand.primary}>
                          {t('mng_cancel')}
                        </AppText>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <>
                    <View style={styles.answerBox}>
                      <AppText variant="caption" color={brand.muted}>
                        {t('your_answer')}
                      </AppText>
                      <AppText>{a.answer_body}</AppText>
                    </View>
                    <Pressable
                      style={styles.outline}
                      onPress={() => {
                        setEditing(a.id);
                        setEditText(a.answer_body);
                      }}>
                      <AppText variant="bodyStrong" color={brand.primary}>
                        {t('mng_q_edit')}
                      </AppText>
                    </Pressable>
                  </>
                )}
              </Card>
            );
          })
        : null}

      {tab === 'private'
        ? (priv.data ?? []).map((q) => {
            const answered = q.answer_count > 0;
            const open = replyFor === q.id;
            return (
              <Card key={q.id} style={styles.gap}>
                <View style={styles.chips}>
                  <Chip text={q.category} tone="blue" />
                  <Chip text={answered ? t('mng_q_answered') : t('mng_q_waiting')} tone={answered ? 'green' : 'amber'} />
                  <Chip text={timeAgo(q.created_at)} tone="grey" />
                </View>
                <AppText variant="caption" color={brand.muted}>
                  {t('mng_q_asker', { name: q.asker_name || q.display_name })}
                </AppText>
                <AppText>{q.question_body}</AppText>
                {(q.answers ?? []).map((a) => (
                  <View key={a.id} style={styles.answerBox}>
                    <AppText variant="caption" color={brand.muted}>
                      {t('mng_q_from', { name: a.display_name })}
                    </AppText>
                    <AppText>{a.answer_body}</AppText>
                  </View>
                ))}
                {open ? (
                  <>
                    <TextInput
                      value={reply}
                      onChangeText={setReply}
                      multiline
                      placeholder={t('mng_q_placeholder')}
                      placeholderTextColor={brand.muted}
                      style={styles.input}
                    />
                    <View style={styles.row}>
                      <Pressable
                        style={[styles.button, styles.flex, (reply.trim().length === 0 || busy !== null) && styles.disabled]}
                        disabled={reply.trim().length === 0 || busy !== null}
                        onPress={() => sendAnswer(q)}>
                        <AppText variant="bodyStrong" color="#ffffff">
                          {t('mng_q_send')}
                        </AppText>
                      </Pressable>
                      <Pressable
                        style={styles.outline}
                        onPress={() => {
                          setReplyFor(null);
                          setReply('');
                        }}>
                        <AppText variant="bodyStrong" color={brand.primary}>
                          {t('mng_cancel')}
                        </AppText>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <Pressable
                    style={styles.outline}
                    onPress={() => {
                      setReplyFor(q.id);
                      setReply('');
                    }}>
                    <View style={styles.row}>
                      <MaterialIcons name="reply" size={18} color={brand.primary} />
                      <AppText variant="bodyStrong" color={brand.primary}>
                        {t('mng_q_answer')}
                      </AppText>
                    </View>
                  </Pressable>
                )}
              </Card>
            );
          })
        : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  flex: { flex: 1 },
  gap: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, // up to five tabs: they go to a second line instead of shrinking
  tabItem: { flexGrow: 1, flexBasis: '30%', paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, borderColor: brand.primary, justifyContent: 'center' },
  tabItemActive: { backgroundColor: brand.primary },
  answerBox: { backgroundColor: brand.primarySoft, borderRadius: 12, padding: 12, gap: 4 },
  button: { alignItems: 'center', justifyContent: 'center', backgroundColor: brand.primary, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12 },
  outline: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: brand.primary, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12 },
  reject: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: brand.danger, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12 },
  disabled: { opacity: 0.45 },
  input: {
    minHeight: 110,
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
