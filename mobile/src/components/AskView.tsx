// The Bible Helper: questions answered from the pastors' stored explanations, with their sources. Shown as the Ask
// tab, and over any page (modal, app/helper.tsx), where it knows the page that is open (lib/page.ts). Both show the
// same conversation (lib/chatSession.ts), saved as it is written: closing the helper never loses it.
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { Chip, wide } from '@/components/ui';
import { authorName, bookById, wakeHelper, type HelperSource } from '@/engine';
import { useChats } from '@/lib/chats';
import { markTyped, newChat, openChat, sendQuestion, stopAnswer, useChatSession, type Msg } from '@/lib/chatSession';
import { aiAllowed, useAiChoice } from '@/lib/consent';
import { chips, t as translate } from '@/lib/i18n';
import { useKeyboardCover } from '@/lib/keyboard';
import { takePinnedPage, type PageInfo } from '@/lib/page';
import { nowReading, readAloud, stopReading, useReading } from '@/lib/readAloud';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { focusPassage, setPrefs, useApp } from '@/lib/store';
import { useTabBarSpace } from '@/lib/tabBar';
import type { Lang } from '@/lib/types';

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

/**
 * **bold** and simple lists as native text: the whole answer is one selectable text, so a long press copies all of it
 * (or, on Android, the part the reader marks), not one line at a time.
 */
function Rich({ text, color, accent, rtl }: { text: string; color: string; accent: string; rtl: boolean }) {
  const lines = text.replace(/\n{3,}/g, '\n\n').trim().split('\n');
  return (
    <Text selectable style={{ color, fontSize: 16, lineHeight: rtl ? 28 : 24, textAlign: rtl ? 'right' : 'left', writingDirection: rtl ? 'rtl' : 'ltr' }}>
      {lines.map((line, i) => {
        const bullet = /^\s*[-•*]\s+/.test(line);
        const body = line.replace(/^\s*[-•*]\s+/, '').replace(/^#{1,4}\s*/, '');
        const parts = body.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
        return (
          <Text key={i}>
            {i ? '\n' : ''}
            {bullet ? <Text style={{ color: accent }}>• </Text> : null}
            {parts.map((p, j) => (p.startsWith('**') ? <Text key={j} style={{ fontWeight: '800', color: accent }}>{p.slice(2, -2)}</Text> : <Text key={j}>{p}</Text>))}
          </Text>
        );
      })}
    </Text>
  );
}

const isRtl = (s: string) => /[؀-ۿ]/.test(s.slice(0, 80));

// Typing out an answer as it is written, like a person writing: about 35 letters a second (a pace one can read along
// at), faster when the words already received are far ahead, so it is never more than about 10 s behind.
const TYPE_RATE = 35;
const TYPE_TICK = 40;
function TypedAnswer({ msg, color, accent, rtl }: { msg: Msg; color: string; accent: string; rtl: boolean }) {
  const [shown, setShown] = useState(() => (msg.fresh ? 0 : msg.text.length));
  const target = useRef(msg.text.length);
  useEffect(() => {
    target.current = msg.text.length;
  }, [msg.text.length]);
  useEffect(() => {
    if (!msg.fresh) return;
    const timer = setInterval(() => {
      setShown((n) => {
        const t = target.current;
        if (n >= t) return n;
        const perSecond = Math.max(TYPE_RATE, (t - n) / 10);
        return Math.min(t, n + Math.max(1, Math.round((perSecond * TYPE_TICK) / 1000)));
      });
    }, TYPE_TICK);
    return () => clearInterval(timer);
  }, [msg.fresh]);
  // typed to the end of a finished answer: shown whole from now on
  const all = !msg.fresh ? msg.text.length : shown;
  useEffect(() => {
    if (msg.fresh && !msg.pending && shown >= msg.text.length) markTyped(msg.id);
  }, [msg.fresh, msg.pending, msg.id, shown, msg.text.length]);
  let part = msg.text.slice(0, all);
  // (a bold part not yet closed is shown bold, not with its ** marks)
  if ((part.split('**').length - 1) % 2 === 1) part += '**';
  const typing = Boolean(msg.fresh) && (msg.pending || all < msg.text.length);
  return <Rich text={typing ? part + ' ▍' : part} color={color} accent={accent} rtl={rtl} />;
}
// what is read aloud: the words only (no ** marks, no source brackets)
const spoken = (s: string) => s.split('**').join('').replace(/\s*\([^()]{3,80}\)/g, '').replace(/\n+/g, '\n');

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
  const style = useApp((s) => s.prefs.answerStyle) || 'normal';
  const aiChoice = useAiChoice();
  const { msgs, busy } = useChatSession();
  const chats = useChats();
  const [input, setInput] = useState('');
  const reading = useReading();
  const list = useRef<FlatList<Msg>>(null);
  // whether the reader is at the end of the conversation (then it follows the answer being typed)
  const atEnd = useRef(true);
  const handledQ = useRef<string | null>(null);
  const { ref: frame, cover } = useKeyboardCover();
  // the Ask tab: the box sits above the floating tab bar (and above the keyboard, which hides the bar, while typing)
  const tabSpace = useTabBarSpace();
  const foot = cover || (modal ? 0 : tabSpace);

  const send = async (question: string, ctx?: { book?: string; chapter?: number; verse?: number | null }) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    // asked once: may the question go to the helper server's AI? Otherwise the phone answers by itself.
    const server = await aiAllowed({ title: t('aiTitle'), body: t('aiBody'), allow: t('aiAllow'), deny: t('aiDeny') });
    await sendQuestion({
      question: q,
      book: ctx?.book ?? page?.book ?? last.book,
      chapter: ctx?.chapter ?? page?.chapter ?? last.chapter,
      verse: ctx?.verse ?? page?.verse ?? null,
      author,
      geminiKey: geminiKey || undefined,
      server,
      page: page ? { title: page.title, text: page.text } : undefined,
      style,
    });
  };

  // a question sent from a verse or a tool ("Ask about this verse", "Reflect and pray", …)
  useEffect(() => {
    if (params.q && handledQ.current !== params.q) {
      handledQ.current = params.q;
      void send(params.q, { book: params.book, chapter: params.chapter ? Number(params.chapter) : undefined, verse: params.verse ? Number(params.verse) : null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.q]);

  // a saved conversation opened by its address (?chat=…)
  useEffect(() => {
    if (params.chat) {
      openChat(params.chat);
      router.setParams({ chat: '' });
    }
  }, [params.chat]);

  useEffect(() => {
    if (msgs.length) setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60);
  }, [msgs, foot]);

  // the helper server may be asleep: wake it while the reader types
  useEffect(() => {
    if (aiChoice === 'yes') wakeHelper();
  }, [aiChoice]);

  // an answer being read aloud stops when the helper is closed (lib/readAloud.ts: a human voice where there is one)
  useEffect(() => () => {
    if (nowReading()?.startsWith('answer:')) stopReading();
  }, []);
  const speak = (m: Msg) => {
    const id = `answer:${m.id}`;
    if (reading === id) return stopReading();
    readAloud(id, spoken(m.text), isRtl(m.text) ? 'ar' : 'en');
  };

  const row = lang === 'ar' ? 'row-reverse' : 'row';
  const lastId = msgs[msgs.length - 1]?.id;
  const stepText = (m: Msg) => (m.step === 'read' ? t('stepRead') : m.step === 'write' ? t('stepWrite') : m.step === 'search' ? t('stepSearch') : m.step === 'wake' ? t('stepWake') : t('thinking'));
  const styles3: { v: typeof style; label: string }[] = [
    { v: 'simple', label: t('styleSimple') },
    { v: 'normal', label: t('styleNormal') },
    { v: 'deep', label: t('styleDeep') },
  ];

  return (
    <View ref={frame} style={[styles.flex, { backgroundColor: c.bg, paddingBottom: foot }]}>
      <View style={[styles.head, { paddingTop: modal ? 14 : insets.top + 8, borderBottomColor: c.border, flexDirection: row }]}>
        <Text style={[styles.headTitle, { color: c.text }]}>{t('helperTitle')}</Text>
        <View style={[styles.headBtns, { flexDirection: row }]}>
          {msgs.length ? (
            <Pressable onPress={newChat} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('newChat')} style={[styles.histBtn, { backgroundColor: c.chip, flexDirection: row }]}>
              <Icon name="plus" color={c.tint} size={16} />
              <Text style={{ color: c.tint, fontWeight: '700', fontSize: 13 }}>{t('newChat')}</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.push({ pathname: '/chats', params: { from: modal ? 'helper' : 'ask' } })} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('chats')} style={[styles.histBtn, { backgroundColor: c.chip, flexDirection: row }]}>
            <Icon name="history" color={c.tint} size={18} />
            {msgs.length ? null : <Text style={{ color: c.tint, fontWeight: '700', fontSize: 13 }}>{t('chats')}</Text>}
          </Pressable>
          {modal ? (
            <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')} style={[styles.closeBtn, { backgroundColor: c.chip }]}>
              <Icon name="close" color={c.text} size={18} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {page ? (
        <View style={[styles.about, { backgroundColor: c.chip, flexDirection: row }]}>
          <Icon name="sparkles" color={c.tint} size={16} />
          <Text numberOfLines={1} style={[styles.flex, { color: c.text, fontSize: 13, fontWeight: '600', textAlign: lang === 'ar' ? 'right' : 'left' }]}>{`${t('aboutPage')}: ${page.title}`}</Text>
          <Pressable onPress={() => setPageAbout(null)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Icon name="close" color={c.muted} size={16} />
          </Pressable>
        </View>
      ) : null}

      <FlatList
        ref={list}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          atEnd.current = contentSize.height - (contentOffset.y + layoutMeasurement.height) < 140;
        }}
        scrollEventThrottle={100}
        onContentSizeChange={() => {
          if (atEnd.current) list.current?.scrollToEnd({ animated: false });
        }}
        data={msgs}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={[styles.listPad, wide]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        // a question whose answer never came (the app was closed before it began): asked again with one tap
        ListFooterComponent={
          !busy && msgs.length && msgs[msgs.length - 1].role === 'user' ? (
            <View style={[styles.bot, { backgroundColor: c.card, borderColor: c.border }]}>
              <Text style={{ color: c.muted, fontSize: 13, textAlign: lang === 'ar' ? 'right' : 'left' }}>{t('answerStopped')}</Text>
              <View style={[styles.acts, { flexDirection: row }]}>
                <Act icon="sync" label={t('tryAgain')} onPress={() => void send(msgs[msgs.length - 1].text)} />
              </View>
            </View>
          ) : null
        }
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
                  <Pressable key={x.id} onPress={() => openChat(x.id)} accessibilityRole="button" style={({ pressed }) => [styles.recentRow, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1, flexDirection: row }]}>
                    {x.pinned ? <Icon name="pin" color={c.tint} size={14} /> : null}
                    <Text numberOfLines={1} style={{ flex: 1, color: c.text, fontSize: 15, fontWeight: '600', textAlign: isRtl(x.title) ? 'right' : 'left' }}>{x.title}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => router.push({ pathname: '/chats', params: { from: modal ? 'helper' : 'ask' } })} accessibilityRole="button" hitSlop={8}>
                  <Text style={{ color: c.tint, fontWeight: '700', textAlign: 'center', marginTop: 4 }}>{t('allChats')}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item: m }) => {
          if (m.role === 'user')
            return (
              <View style={[styles.user, { backgroundColor: c.tint, alignSelf: lang === 'ar' ? 'flex-start' : 'flex-end' }]}>
                <Text selectable style={{ color: c.dark ? '#18130e' : '#fff', fontSize: 16, lineHeight: 23, textAlign: isRtl(m.text) ? 'right' : 'left' }}>{m.text}</Text>
              </View>
            );
          // in the answer's own language (an English answer, English book names), never mixed
          const al: Lang = isRtl(m.text) ? 'ar' : 'en';
          const isLast = m.id === lastId;
          return (
            <View style={[styles.bot, { backgroundColor: m.error ? 'rgba(192,57,43,0.1)' : c.card, borderColor: c.border }]}>
              {m.pending && !m.text ? (
                <View style={[styles.thinking, { flexDirection: row }]}>
                  <ActivityIndicator color={c.tint} />
                  <Text style={{ color: c.muted }}>{stepText(m)}</Text>
                </View>
              ) : (
                <TypedAnswer msg={m} color={m.error ? '#c0392b' : c.text} accent={c.tint} rtl={al === 'ar'} />
              )}
              {m.stopped || m.cut ? <Text style={{ color: c.muted, fontSize: 12, marginTop: 6, textAlign: al === 'ar' ? 'right' : 'left' }}>{t(m.cut ? 'answerCut' : 'answerStopped')}</Text> : null}
              {!m.fresh && m.sources && m.sources.length ? (
                <View style={[styles.sources, { flexDirection: al === 'ar' ? 'row-reverse' : 'row' }]}>
                  {m.sources.slice(0, 8).map((s, i) => {
                    const label = sourceLabel(s, al, translate(al, 'bookIntro'));
                    if (!label) return null;
                    return (
                      <Pressable key={i} onPress={() => openSource(s)} style={[styles.source, { backgroundColor: c.chip }]}>
                        <Text style={{ color: c.tint, fontSize: 12, fontWeight: '600' }}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              {!m.pending && !m.fresh && m.text ? (
                <AnswerActions
                  msg={m}
                  last={isLast}
                  busy={busy}
                  speaking={reading === `answer:${m.id}`}
                  onSpeak={() => speak(m)}
                  onAgain={() => {
                    const i = msgs.findIndex((x) => x.id === m.id);
                    const q = [...msgs.slice(0, i)].reverse().find((x) => x.role === 'user');
                    if (q) void send(q.text);
                  }}
                  // in the language of the answer above, so the next answer stays in it
                  onMore={() => void send(translate(al, 'explainMore'))}
                  onSimpler={() => void send(translate(al, 'simplerQ'))}
                  // the same answer in the other language
                  onOther={() => void send(al === 'ar' ? translate('en', 'toEnglishQ') : translate('ar', 'toArabicQ'))}
                  otherLabel={al === 'ar' ? t('inEnglish') : t('inArabic')}
                />
              ) : null}
              {isLast && !busy && !m.fresh && m.next && m.next.length ? (
                <View style={styles.next}>
                  <Text style={[styles.nextHead, { color: c.muted, textAlign: al === 'ar' ? 'right' : 'left' }]}>{translate(al, 'askNext')}</Text>
                  {m.next.map((q) => (
                    <Pressable key={q} onPress={() => void send(q)} accessibilityRole="button" style={({ pressed }) => [styles.nextRow, { borderColor: c.border, opacity: pressed ? 0.6 : 1, flexDirection: al === 'ar' ? 'row-reverse' : 'row' }]}>
                      <Icon name="sparkles" color={c.tint} size={14} />
                      <Text style={{ flex: 1, color: c.tint, fontSize: 14, fontWeight: '600', textAlign: al === 'ar' ? 'right' : 'left' }}>{q}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        }}
      />

      <View style={[styles.inputBar, { borderTopColor: c.border, backgroundColor: c.bg, paddingBottom: 8 + (modal && !cover ? insets.bottom : 0) }]}>
        <View style={[styles.styleRow, wide, { flexDirection: row }]}>
          <Text style={{ color: c.muted, fontSize: 12, fontWeight: '700' }}>{t('answerStyle')}</Text>
          {styles3.map((s) => (
            <Pressable key={s.v} onPress={() => setPrefs({ answerStyle: s.v })} accessibilityRole="radio" accessibilityState={{ selected: style === s.v }} style={[styles.styleChip, { backgroundColor: style === s.v ? c.tint : c.chip }]}>
              <Text style={{ color: style === s.v ? (c.dark ? '#18130e' : '#fff') : c.tint, fontSize: 12, fontWeight: '700' }}>{s.label}</Text>
            </Pressable>
          ))}
        </View>
        <View style={[styles.inputRow, wide, { flexDirection: row }]}>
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
            <Pressable onPress={stopAnswer} style={[styles.send, { backgroundColor: c.tint }]} accessibilityRole="button" accessibilityLabel={t('stopAnswer')}>
              <Icon name="stop" color={c.dark ? '#18130e' : '#fff'} size={18} />
            </Pressable>
          ) : (
            <Pressable onPress={() => void send(input)} disabled={!input.trim()} style={[styles.send, { backgroundColor: c.tint, opacity: !input.trim() ? 0.4 : 1 }]} accessibilityRole="button" accessibilityLabel={t('send')}>
              <Icon name="send" color={c.dark ? '#18130e' : '#fff'} size={20} />
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

function Act({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const c = useTheme();
  const rtl = useLang() === 'ar';
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={[styles.act, { borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: disabled ? 0.4 : 1 }]}>
      <Icon name={icon} size={14} color={c.tint} />
      <Text style={{ color: c.tint, fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

// under an answer: copy, share, listen; for the latest one also "explain more", "simpler", the other language and
// "read the passage" (or "try again")
function AnswerActions(p: { msg: Msg; last: boolean; busy: boolean; speaking: boolean; onSpeak: () => void; onAgain: () => void; onMore: () => void; onSimpler: () => void; onOther: () => void; otherLabel: string }) {
  const t = useT();
  const rtl = useLang() === 'ar';
  const [copied, setCopied] = useState(false);
  const { msg, last, busy } = p;
  const plain = msg.text.split('**').join('');
  const verse = msg.sources?.find((s) => s.kind === 'bible');
  return (
    <View style={[styles.acts, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Act icon="copy" label={copied ? t('copied') : t('copy')} onPress={() => void Clipboard.setStringAsync(plain).then(() => setCopied(true))} />
      <Act icon="share" label={t('share')} onPress={() => void Share.share({ message: plain }).catch(() => undefined)} />
      {!msg.error ? <Act icon={p.speaking ? 'stop' : 'volume'} label={p.speaking ? t('stop') : t('listen')} onPress={p.onSpeak} /> : null}
      {last && (msg.error || msg.cut) ? <Act icon="sync" label={t('tryAgain')} onPress={p.onAgain} disabled={busy} /> : null}
      {last && !msg.error ? <Act icon="sparkles" label={t('explainMore')} onPress={p.onMore} disabled={busy} /> : null}
      {last && !msg.error ? <Act icon="leaf" label={t('simpler')} onPress={p.onSimpler} disabled={busy} /> : null}
      {last && !msg.error ? <Act icon="globe" label={p.otherLabel} onPress={p.onOther} disabled={busy} /> : null}
      {last && verse ? <Act icon="book" label={t('readPassage')} onPress={() => openSource(verse)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headBtns: { alignItems: 'center', gap: 10 },
  about: { alignItems: 'center', gap: 8, marginHorizontal: 14, marginTop: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  histBtn: { alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  recent: { alignSelf: 'stretch', marginTop: 26, gap: 8 },
  recentHead: { fontSize: 13, fontWeight: '700' },
  recentRow: { alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  acts: { flexWrap: 'wrap', gap: 6, marginTop: 12 },
  act: { alignItems: 'center', gap: 5, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  next: { marginTop: 14, gap: 6 },
  nextHead: { fontSize: 12, fontWeight: '700' },
  nextRow: { alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9 },
  head: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  headTitle: { fontSize: 22, fontWeight: '800', flexShrink: 1 },
  listPad: { padding: 14, paddingBottom: 24, gap: 10, flexGrow: 1 },
  intro: { alignItems: 'center', paddingTop: 30, paddingHorizontal: 10 },
  cross: { fontSize: 44 },
  introText: { textAlign: 'center', fontSize: 15, lineHeight: 23, marginVertical: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  user: { maxWidth: '86%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  bot: { borderRadius: 18, padding: 14, borderWidth: StyleSheet.hairlineWidth },
  thinking: { gap: 10, alignItems: 'center' },
  sources: { flexWrap: 'wrap', gap: 6, marginTop: 12 },
  source: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 5 },
  inputBar: { paddingHorizontal: 12, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, gap: 6 },
  styleRow: { alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  styleChip: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  inputRow: { gap: 8, alignItems: 'flex-end' },
  input: { flex: 1, minHeight: 44, maxHeight: 130, borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11, fontSize: 16 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
