// The Bible Helper: questions answered from the pastors' stored explanations (offline), with their sources. Shown as
// the Ask tab, and over any page (modal, app/helper.tsx), where it knows the page that is open (lib/page.ts).
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { Chip, wide } from '@/components/ui';
import { ask, authorName, bookById, wakeHelper, type HelperSource } from '@/engine';
import { newChatId, saveChat, useChats, type ChatMsg } from '@/lib/chats';
import { aiAllowed, useAiChoice } from '@/lib/consent';
import { chips, t as translate } from '@/lib/i18n';
import { takePinnedPage, type PageInfo } from '@/lib/page';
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
  stopped?: boolean;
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

export function AskView({ modal = false }: { modal?: boolean }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string; book?: string; chapter?: string; verse?: string; chat?: string }>();
  const last = useApp((s) => s.history.last);
  // the page the helper was opened over (the Ask button on every page); the reader can set it aside
  const [page, setPageAbout] = useState<PageInfo | null>(() => (modal ? takePinnedPage() : null));
  const author = useApp((s) => s.prefs.author);
  const geminiKey = useApp((s) => s.prefs.geminiKey);
  const aiChoice = useAiChoice();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [chatId, setChatId] = useState(newChatId);
  const list = useRef<FlatList<Msg>>(null);
  const handledQ = useRef<string | null>(null);
  // the answer the reader stopped: its words stop arriving and it is not saved as finished
  const stoppedId = useRef<number | null>(null);
  const answering = useRef<number | null>(null);

  // a saved conversation opened from the list (?chat=…): shown once, as React recommends (state set while rendering)
  const chats = useChats();
  const [openedChat, setOpenedChat] = useState<string | null>(null);
  if (params.chat && params.chat !== openedChat) {
    const saved = chats.find((x) => x.id === params.chat);
    if (saved) {
      setOpenedChat(params.chat);
      setChatId(saved.id);
      setMsgs(saved.msgs.map((m) => ({ id: nextId++, role: m.role, text: m.text, sources: m.sources, error: m.error })));
    }
  }

  const keep = (all: Msg[]): ChatMsg[] => all.filter((m) => !m.pending).map((m) => ({ role: m.role, text: m.text, sources: m.sources, error: m.error }));
  const newChat = () => {
    setMsgs([]);
    setChatId(newChatId());
    // the conversation opened from the list leaves the address, so it can be opened again later
    setOpenedChat(null);
    if (params.chat) router.setParams({ chat: '' });
  };
  const stop = () => {
    if (answering.current === null) return;
    stoppedId.current = answering.current;
    const id = answering.current;
    setMsgs((m) => m.map((x) => (x.id === id ? { ...x, pending: false, stopped: true } : x)));
    setBusy(false);
  };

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
    answering.current = bot.id;
    const before = msgs;
    let done: Msg;
    try {
      const r = await ask(
        {
          question: q,
          book: ctx?.book ?? page?.book ?? last.book,
          chapter: ctx?.chapter ?? page?.chapter ?? last.chapter,
          verse: ctx?.verse ?? page?.verse ?? null,
          author,
          history,
          geminiKey: geminiKey || undefined,
          server,
          page: page ? { title: page.title, text: page.text } : undefined,
        },
        (text) => {
          if (stoppedId.current !== bot.id) setMsgs((m) => m.map((x) => (x.id === bot.id ? { ...x, text } : x)));
        },
      );
      done = { ...bot, text: r.text, sources: r.sources, pending: false };
    } catch (e) {
      done = { ...bot, text: e instanceof Error ? e.message : String(e), error: true, pending: false };
    }
    answering.current = null;
    if (stoppedId.current === bot.id) return; // stopped: the words so far stay as they are
    setMsgs((m) => m.map((x) => (x.id === bot.id ? done : x)));
    setBusy(false);
    // kept on this phone only (lib/chats.ts)
    saveChat({ id: chatId, t: Date.now(), title: '', msgs: keep([...before, user, done]) });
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
      <View style={[styles.head, { paddingTop: modal ? 14 : insets.top + 8, borderBottomColor: c.border, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
        <Text style={[styles.headTitle, { color: c.text }]}>{t('helperTitle')}</Text>
        <View style={[styles.headBtns, { flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
          {modal ? (
            <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
              <Icon name="close" color={c.tint} size={24} />
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.push('/chats')} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('chats')} style={[styles.histBtn, { backgroundColor: c.chip, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
            <Icon name="history" color={c.tint} size={18} />
            <Text style={{ color: c.tint, fontWeight: '700', fontSize: 13 }}>{t('chats')}</Text>
          </Pressable>
          {msgs.length ? (
            <Pressable onPress={newChat} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('newChat')}>
              <Text style={{ color: c.tint, fontWeight: '700' }}>{t('newChat')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {page ? (
        <View style={[styles.about, { backgroundColor: c.chip, flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
          <Icon name="sparkles" color={c.tint} size={16} />
          <Text numberOfLines={1} style={[styles.flex, { color: c.text, fontSize: 13, fontWeight: '600', textAlign: lang === 'ar' ? 'right' : 'left' }]}>{`${t('aboutPage')}: ${page.title}`}</Text>
          <Pressable onPress={() => setPageAbout(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Icon name="close" color={c.muted} size={16} />
          </Pressable>
        </View>
      ) : null}

      <FlatList
        ref={list}
        data={msgs}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={[styles.listPad, wide]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.intro}>
            <Text style={[styles.cross, { color: c.gold }]}>✝</Text>
            <Text style={[styles.introText, { color: c.muted }]}>{t('helperIntro')}</Text>
            <View style={styles.chips}>
              {(page ? [t('pageQ1'), t('pageQ2'), t('pageQ3')] : chips(lang)).map((q) => (
                <Chip key={q} label={q} onPress={() => void send(q)} />
              ))}
            </View>
            {chats.length && !page ? (
              <View style={styles.recent}>
                <Text style={[styles.recentHead, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{t('recentChats')}</Text>
                {chats.slice(0, 3).map((x) => (
                  <Pressable key={x.id} onPress={() => router.setParams({ chat: x.id })} accessibilityRole="button" style={({ pressed }) => [styles.recentRow, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
                    <Text numberOfLines={1} style={{ color: c.text, fontSize: 15, fontWeight: '600', textAlign: rtl(x.title) ? 'right' : 'left' }}>{x.title}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => router.push('/chats')} accessibilityRole="button" hitSlop={8}>
                  <Text style={{ color: c.tint, fontWeight: '700', textAlign: 'center', marginTop: 4 }}>{t('allChats')}</Text>
                </Pressable>
              </View>
            ) : null}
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
              {m.stopped ? <Text style={{ color: c.muted, fontSize: 12, marginTop: 6 }}>{t('answerStopped')}</Text> : null}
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
              {!m.pending && m.text ? (
                <AnswerActions
                  msg={m}
                  last={m.id === msgs[msgs.length - 1]?.id}
                  busy={busy}
                  onAgain={() => {
                    const i = msgs.findIndex((x) => x.id === m.id);
                    const q = [...msgs.slice(0, i)].reverse().find((x) => x.role === 'user');
                    if (q) void send(q.text);
                  }}
                  // in the language of the answer above, so the next answer stays in it
                  onMore={() => void send(translate(rtl(m.text) ? 'ar' : 'en', 'explainMore'))}
                />
              ) : null}
            </View>
          )
        }
      />

      <View style={[styles.inputBar, { borderTopColor: c.border, backgroundColor: c.bg, paddingBottom: 8 }]}>
        <View style={[styles.inputRow, wide, { flexDirection: lang === 'ar' ? 'row-reverse' : 'row' }]}>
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
          {busy ? (
            <Pressable onPress={stop} style={[styles.send, { backgroundColor: c.tint }]} accessibilityRole="button" accessibilityLabel={t('stopAnswer')}>
              <Icon name="stop" color={c.dark ? '#18130e' : '#fff'} size={18} />
            </Pressable>
          ) : (
            <Pressable onPress={() => void send(input)} disabled={!input.trim()} style={[styles.send, { backgroundColor: c.tint, opacity: !input.trim() ? 0.4 : 1 }]} accessibilityRole="button" accessibilityLabel={t('send')}>
              <Icon name="send" color={c.dark ? '#18130e' : '#fff'} size={20} />
            </Pressable>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

type ActIcon = 'copy' | 'share' | 'book' | 'sparkles' | 'sync';
function Act({ icon, label, onPress, disabled }: { icon: ActIcon; label: string; onPress: () => void; disabled?: boolean }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={[styles.act, { borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: disabled ? 0.4 : 1 }]}>
      <Icon name={icon} size={14} color={c.tint} />
      <Text style={{ color: c.tint, fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

// under an answer: copy, share, and for the latest one "explain more" / "read the passage" (or "try again")
function AnswerActions({ msg, last, busy, onAgain, onMore }: { msg: Msg; last: boolean; busy: boolean; onAgain: () => void; onMore: () => void }) {
  const t = useT();
  const rtl = useLang() === 'ar';
  const [copied, setCopied] = useState(false);
  const plain = msg.text.split('**').join('');
  const verse = msg.sources?.find((s) => s.kind === 'bible');
  return (
    <View style={[styles.acts, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Act icon="copy" label={copied ? t('copied') : t('copy')} onPress={() => void Clipboard.setStringAsync(plain).then(() => setCopied(true))} />
      <Act icon="share" label={t('share')} onPress={() => void Share.share({ message: plain }).catch(() => undefined)} />
      {last && msg.error ? <Act icon="sync" label={t('tryAgain')} onPress={onAgain} disabled={busy} /> : null}
      {last && !msg.error ? <Act icon="sparkles" label={t('explainMore')} onPress={onMore} disabled={busy} /> : null}
      {last && verse ? <Act icon="book" label={t('readPassage')} onPress={() => openSource(verse)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headBtns: { alignItems: 'center', gap: 18 },
  about: { alignItems: 'center', gap: 8, marginHorizontal: 14, marginTop: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  histBtn: { alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  recent: { alignSelf: 'stretch', marginTop: 26, gap: 8 },
  recentHead: { fontSize: 13, fontWeight: '700' },
  recentRow: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  acts: { flexWrap: 'wrap', gap: 6, marginTop: 12 },
  act: { alignItems: 'center', gap: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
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
  inputBar: { paddingHorizontal: 12, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  inputRow: { gap: 8, alignItems: 'flex-end' },
  input: { flex: 1, minHeight: 44, maxHeight: 130, borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
