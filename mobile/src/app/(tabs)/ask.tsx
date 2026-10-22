// The Bible Helper: questions answered from the pastors' stored explanations (offline), with their sources.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Chip } from '@/components/ui';
import { ask, authorName, bookById, wakeHelper, type HelperSource } from '@/engine';
import { aiAllowed, useAiChoice } from '@/lib/consent';
import { chips, t as translate } from '@/lib/i18n';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { focusPassage, useApp } from '@/lib/store';
import type { Lang } from '@/lib/types';

interface Msg {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  sources?: HelperSource[];
  error?: boolean;
  pending?: boolean;
}

let nextId = 1;

/** **bold** and simple lists as native text. */
// a source button: what it says and where it leads (the same kinds as the website's helper)
function sourceLabel(s: HelperSource, lang: Lang, intro: string): string {
  if (s.kind === 'dict') return s.title.split('|')[0].trim();
  if (s.kind === 'library') return [s.by, s.title].filter(Boolean).join(' · ');
  const bk = bookById(s.book);
  if (!bk) return '';
  if (s.kind === 'bible') return `${bk[lang]} ${s.chapter}${s.verse ? ':' + s.verse : ''}`;
  return `${authorName(s.author, lang)} · ${bk[lang]} ${s.chapter === 0 ? intro : s.chapter}`;
}
function openSource(s: HelperSource) {
  if (s.kind === 'dict') router.push({ pathname: '/dictionary/[id]', params: { id: s.id, lang: s.lang } });
  else if (s.kind === 'library') {
    if (s.n) router.push({ pathname: '/library/[id]/[n]', params: { id: s.id, n: String(s.n), lang: s.lang } });
    else router.push({ pathname: '/library/[id]', params: { id: s.id, lang: s.lang } });
  } else if (s.kind === 'bible') {
    focusPassage(s.book, s.chapter, s.verse ?? null);
    router.navigate('/bible');
  } else if (s.verse) router.push({ pathname: '/verse/[book]/[chapter]/[verse]', params: { book: s.book, chapter: String(s.chapter), verse: String(s.verse), author: s.author } });
  else router.push({ pathname: '/explain/[book]/[chapter]', params: { book: s.book, chapter: String(s.chapter), author: s.author } });
}

function Rich({ text, color, accent, rtl }: { text: string; color: string; accent: string; rtl: boolean }) {
  const lines = text.split('\n');
  return (
    <View>
      {lines.map((line, i) => {
        const bullet = /^\s*[-•*]\s+/.test(line);
        const body = line.replace(/^\s*[-•*]\s+/, '').replace(/^#{1,4}\s*/, '');
        const parts = body.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
        if (!body.trim()) return <View key={i} style={{ height: 8 }} />;
        return (
          <Text key={i} selectable style={{ color, fontSize: 16, lineHeight: rtl ? 28 : 24, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' }}>
            {bullet ? <Text style={{ color: accent }}>• </Text> : null}
            {parts.map((p, j) => (p.startsWith('**') ? <Text key={j} style={{ fontWeight: '800', color: accent }}>{p.slice(2, -2)}</Text> : <Text key={j}>{p}</Text>))}
          </Text>
        );
      })}
    </View>
  );
}

export default function AskScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string; book?: string; chapter?: string; verse?: string }>();
  const last = useApp((s) => s.history.last);
  const author = useApp((s) => s.prefs.author);
  const geminiKey = useApp((s) => s.prefs.geminiKey);
  const aiChoice = useAiChoice();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<FlatList<Msg>>(null);
  const handledQ = useRef<string | null>(null);

  const send = async (question: string, ctx?: { book?: string; chapter?: number; verse?: number | null }) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    setBusy(true);
    // asked once: may the question go to the helper server's AI? Otherwise the phone answers by itself.
    const server = await aiAllowed({ title: t('aiTitle'), body: t('aiBody'), allow: t('aiAllow'), deny: t('aiDeny') });
    const user: Msg = { id: nextId++, role: 'user', text: q };
    const bot: Msg = { id: nextId++, role: 'assistant', text: '', pending: true };
    const history = msgs.filter((m) => !m.error && !m.pending).slice(-8).map((m) => ({ role: m.role, content: m.text }));
    setMsgs((m) => [...m, user, bot]);
    try {
      const r = await ask(
        { question: q, book: ctx?.book ?? last.book, chapter: ctx?.chapter ?? last.chapter, verse: ctx?.verse ?? null, author, history, geminiKey: geminiKey || undefined, server },
        (text) => setMsgs((m) => m.map((x) => (x.id === bot.id ? { ...x, text } : x))),
      );
      setMsgs((m) => m.map((x) => (x.id === bot.id ? { ...x, text: r.text, sources: r.sources, pending: false } : x)));
    } catch (e) {
      setMsgs((m) => m.map((x) => (x.id === bot.id ? { ...x, text: e instanceof Error ? e.message : String(e), error: true, pending: false } : x)));
    } finally {
      setBusy(false);
    }
  };

  // a question sent from a verse ("Ask about this verse")
  useEffect(() => {
    if (params.q && handledQ.current !== params.q) {
      handledQ.current = params.q;
      void send(params.q, { book: params.book, chapter: params.chapter ? Number(params.chapter) : undefined, verse: params.verse ? Number(params.verse) : null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.q]);

  useEffect(() => {
    if (msgs.length) setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60);
  }, [msgs]);

  // the helper server may be asleep: wake it while the reader types
  useEffect(() => {
    if (aiChoice === 'yes') wakeHelper();
  }, [aiChoice]);

  const rtl = (s: string) => /[؀-ۿ]/.test(s.slice(0, 80));

  return (
    <KeyboardAvoidingView style={[styles.flex, { backgroundColor: c.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
      <View style={[styles.head, { paddingTop: insets.top + 8, borderBottomColor: c.border, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
        <Text style={[styles.headTitle, { color: c.text }]}>{t('helperTitle')}</Text>
        {msgs.length ? (
          <Pressable onPress={() => setMsgs([])} hitSlop={10} accessibilityLabel={t('newChat')}>
            <Text style={{ color: c.tint, fontWeight: '700' }}>{t('newChat')}</Text>
          </Pressable>
        ) : null}
      </View>

      <FlatList
        ref={list}
        data={msgs}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={styles.listPad}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.intro}>
            <Text style={[styles.cross, { color: c.gold }]}>✝</Text>
            <Text style={[styles.introText, { color: c.muted }]}>{t('helperIntro')}</Text>
            <View style={styles.chips}>
              {chips(lang).map((q) => (
                <Chip key={q} label={q} onPress={() => void send(q)} />
              ))}
            </View>
          </View>
        }
        renderItem={({ item: m }) =>
          m.role === 'user' ? (
            <View style={[styles.user, { backgroundColor: c.tint, alignSelf: lang === 'ar' ? 'flex-start' : 'flex-end' }]}>
              <Text style={{ color: c.dark ? '#18130e' : '#fff', fontSize: 16, lineHeight: 23, textAlign: rtl(m.text) ? 'right' : 'left' }}>{m.text}</Text>
            </View>
          ) : (
            <View style={[styles.bot, { backgroundColor: m.error ? 'rgba(192,57,43,0.1)' : c.card, borderColor: c.border }]}>
              {m.pending && !m.text ? (
                <View style={styles.thinking}>
                  <ActivityIndicator color={c.tint} />
                  <Text style={{ color: c.muted }}>{t('thinking')}</Text>
                </View>
              ) : (
                <Rich text={m.text} color={m.error ? '#c0392b' : c.text} accent={c.tint} rtl={rtl(m.text)} />
              )}
              {m.sources && m.sources.length ? (
                <View style={styles.sources}>
                  {m.sources.slice(0, 8).map((s, i) => {
                    // in the answer's own language (an English answer, English book names), never mixed
                    const al: Lang = rtl(m.text) ? 'ar' : 'en';
                    const label = sourceLabel(s, al, translate(al, 'bookIntro'));
                    if (!label) return null;
                    return (
                      <Pressable
                        key={i}
                        onPress={() => openSource(s)}
                        style={[styles.source, { backgroundColor: c.chip }]}>
                        <Text style={{ color: c.tint, fontSize: 12, fontWeight: '600' }}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          )
        }
      />

      <View style={[styles.inputBar, { borderTopColor: c.border, backgroundColor: c.bg, paddingBottom: 8, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={t('askPh')}
          placeholderTextColor={c.muted}
          multiline
          style={[styles.input, { color: c.text, backgroundColor: c.card, borderColor: c.border, textAlign: lang === 'ar' ? 'right' : 'left' }]}
          onSubmitEditing={() => void send(input)}
          blurOnSubmit
        />
        <Pressable onPress={() => void send(input)} disabled={busy || !input.trim()} style={[styles.send, { backgroundColor: c.tint, opacity: busy || !input.trim() ? 0.4 : 1 }]} accessibilityLabel={t('send')}>
          <Icon name="send" color={c.dark ? '#18130e' : '#fff'} size={20} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  headTitle: { fontSize: 22, fontWeight: '800' },
  listPad: { padding: 14, paddingBottom: 24, gap: 10, flexGrow: 1 },
  intro: { alignItems: 'center', paddingTop: 30, paddingHorizontal: 10 },
  cross: { fontSize: 44 },
  introText: { textAlign: 'center', fontSize: 15, lineHeight: 23, marginVertical: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  user: { maxWidth: '86%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  bot: { borderRadius: 18, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  thinking: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  source: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  inputBar: { gap: 8, alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  input: { flex: 1, minHeight: 44, maxHeight: 130, borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
