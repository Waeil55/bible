// A quiz on one chapter (?book=…&chapter=…), written by the helper's AI from the chapter's own words: five questions,
// each answered by one of its verses, with that verse to read after answering, and the score at the end.
import { Text } from '@/components/ScaledText';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, ErrorView, Loading, wide } from '@/components/ui';
import { bookById, chapterQuiz } from '@/engine';
import { aiAllowed } from '@/lib/consent';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { openPassage } from '@/lib/refs';

export default function QuizScreen() {
  const p = useLocalSearchParams<{ book: string; chapter: string }>();
  const book = String(p.book);
  const chapter = Number(p.chapter) || 1;
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const [seed, setSeed] = useState(0);
  const quiz = useAsync(async () => {
    const ok = await aiAllowed({ title: t('aiTitle'), body: t('aiBody'), allow: t('aiAllow'), deny: t('aiDeny') });
    if (!ok) throw new Error(t('needsAi'));
    return chapterQuiz(book, chapter, lang, seed);
  }, [book, chapter, lang, seed]);
  const [i, setI] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [finished, setFinished] = useState(false);
  const bk = bookById(book);
  const title = t('quizTitle', { b: bk ? bk[lang] : book, c: chapter });
  const again = () => {
    setI(0);
    setChosen(null);
    setRight(0);
    setFinished(false);
    setSeed((s) => s + 1);
  };

  const qs = quiz.data && !quiz.loading ? quiz.data : null;
  const q = qs ? qs[i] : null;
  const choose = (k: number) => {
    if (chosen != null || !q) return;
    setChosen(k);
    if (k === q.answer) setRight((n) => n + 1);
  };

  return (
    <>
      <Stack.Screen options={{ title }} />
      {quiz.loading || !quiz.data ? (
        quiz.error ? <ErrorView error={quiz.error} onRetry={quiz.reload} /> : <Loading label={t('quizMaking')} />
      ) : quiz.error ? (
        <ErrorView error={quiz.error} onRetry={quiz.reload} />
      ) : finished && qs ? (
        <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide, styles.center]}>
          <Text style={[styles.cross, { color: c.gold }]}>✝</Text>
          <Text style={[styles.score, { color: c.text }]}>{t('quizScore', { s: right, n: qs.length })}</Text>
          <Text style={[styles.verdict, { color: c.muted }]}>{right === qs.length ? t('quizPerfect') : right >= qs.length / 2 ? t('quizGood') : t('quizTry')}</Text>
          <View style={styles.gap}>
            <Button title={t('quizAgain')} icon="sync" onPress={again} />
            <Button title={t('readPassage')} icon="book" kind="soft" onPress={() => openPassage(book, chapter)} />
          </View>
        </ScrollView>
      ) : q && qs ? (
        <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={[styles.pad, wide]}>
          <Text style={[styles.count, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('quizOf', { i: i + 1, n: qs.length })}</Text>
          <View style={[styles.bar, { backgroundColor: c.chip }]}>
            <View style={{ width: `${((i + (chosen != null ? 1 : 0)) / qs.length) * 100}%`, height: '100%', backgroundColor: c.tint, borderRadius: 3, alignSelf: rtl ? 'flex-end' : 'flex-start' }} />
          </View>
          <Text selectable style={[styles.q, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{q.q}</Text>
          <View style={styles.gap}>
            {q.options.map((o, k) => {
              const isRight = chosen != null && k === q.answer;
              const isWrong = chosen === k && k !== q.answer;
              return (
                <Pressable
                  key={k}
                  onPress={() => choose(k)}
                  disabled={chosen != null}
                  accessibilityRole="button"
                  style={[
                    styles.option,
                    { flexDirection: rtl ? 'row-reverse' : 'row', borderColor: isRight ? '#2f7d4a' : isWrong ? '#c0392b' : c.border, backgroundColor: isRight ? 'rgba(47,125,74,0.12)' : isWrong ? 'rgba(192,57,43,0.1)' : c.card },
                  ]}>
                  <Text style={[styles.optionText, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{o}</Text>
                  {isRight ? <Icon name="check" color="#2f7d4a" size={20} /> : isWrong ? <Icon name="close" color="#c0392b" size={20} /> : null}
                </Pressable>
              );
            })}
          </View>
          {chosen != null ? (
            <View style={[styles.why, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={{ color: chosen === q.answer ? '#2f7d4a' : '#c0392b', fontWeight: '800', fontSize: 16, textAlign: rtl ? 'right' : 'left' }}>
                {chosen === q.answer ? t('quizRight') : `${t('quizWrong')} ${q.options[q.answer]}`}
              </Text>
              {q.why ? <Text selectable style={{ color: c.text, fontSize: 15, lineHeight: 23, marginTop: 6, textAlign: rtl ? 'right' : 'left' }}>{q.why}</Text> : null}
              <Pressable onPress={() => openPassage(book, chapter, q.verse)} accessibilityRole="button" style={[styles.link, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Icon name="book" color={c.tint} size={16} />
                <Text style={{ color: c.tint, fontWeight: '700' }}>{`${t('readVerse')} · ${bk ? bk[lang] : book} ${chapter}:${q.verse}`}</Text>
              </Pressable>
            </View>
          ) : null}
          {chosen != null ? (
            <View style={styles.next}>
              <Button
                title={i < qs.length - 1 ? t('quizNext') : t('quizSeeScore')}
                onPress={() => {
                  if (i < qs.length - 1) {
                    setI(i + 1);
                    setChosen(null);
                  } else setFinished(true);
                }}
              />
            </View>
          ) : null}
        </ScrollView>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 18, paddingBottom: 48 },
  center: { alignItems: 'center' },
  cross: { fontSize: 44, marginTop: 30 },
  score: { fontSize: 26, fontWeight: '800', marginTop: 12 },
  verdict: { fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 10, marginBottom: 24 },
  gap: { gap: 10, alignSelf: 'stretch' },
  count: { fontSize: 13, fontWeight: '700' },
  bar: { height: 6, borderRadius: 3, marginTop: 8, marginBottom: 18, overflow: 'hidden' },
  q: { fontSize: 21, fontWeight: '800', lineHeight: 31, marginBottom: 18 },
  option: { alignItems: 'center', gap: 10, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14 },
  optionText: { flex: 1, fontSize: 17, lineHeight: 24 },
  why: { marginTop: 18, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  link: { alignItems: 'center', gap: 6, marginTop: 12 },
  next: { marginTop: 18 },
});
