// Raised hands and the class chat (?id=class, &tab=chat): a student raises a hand to ask a question or to talk; the
// teacher sees the queue, answers in class, writes the answer, or replies in the chat. The chat is the class's own,
// read by its members; the phones look for new hands and messages every few seconds while the screen is open.
import { Text, TextInput } from '@/components/ScaledText';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useClassAccess, useRtl } from '@/components/church/classroom';
import { ago } from '@/components/church/bits';
import { Icon } from '@/components/Icon';
import { Button, Empty, ErrorView, Field, Loading, Segmented, wide } from '@/components/ui';
import { chat as loadChat, deleteMessage, hands as loadHands, lowerHand, myHand, raiseHand, sendMessage, setHand, type ChatMessage, type Hand, type HandKind } from '@/lib/classroom';
import { myUid, type Doc } from '@/lib/cloud';
import { useLang, useT, useTheme } from '@/lib/hooks';

type Tab = 'hands' | 'chat';

export default function ClassHandsScreen() {
  const p = useLocalSearchParams<{ id: string; tab?: string }>();
  const classId = String(p.id);
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const { rtl, align, row } = useRtl();
  const access = useClassAccess(classId);
  const canRead = access.data?.canRead ?? false;
  const lead = access.data?.lead ?? false;
  const [tab, setTab] = useState<Tab>(p.tab === 'chat' ? 'chat' : 'hands');
  const [hands, setHands] = useState<Doc<Hand>[]>([]);
  const [mine, setMine] = useState<Hand | null>(null);
  const [msgs, setMsgs] = useState<Doc<ChatMessage>[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<HandKind>('question');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [replyTo, setReplyTo] = useState<Doc<Hand> | null>(null);
  const [answering, setAnswering] = useState<{ uid: string; text: string } | null>(null);
  const scroll = useRef<ScrollView>(null);
  const me = myUid();

  const load = useCallback(
    () =>
      Promise.all([loadHands(classId), lead ? Promise.resolve(null) : myHand(classId), loadChat(classId)]).then(
        ([h, m, cm]) => {
          setHands(h);
          setMine(m);
          setMsgs(cm);
          setError(null);
          setLoaded(true);
        },
        (e: unknown) => {
          setError(e instanceof Error ? e : new Error(String(e)));
          setLoaded(true);
        },
      ),
    [classId, lead],
  );
  useEffect(() => {
    if (!canRead) return;
    void load();
    const id = setInterval(() => void load(), 4000);
    return () => clearInterval(id);
  }, [canRead, load]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert(access.data?.k.title || '', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const send = () => {
    const body = msg.trim();
    if (!body) return;
    const quoted = replyTo ? `${t('crReplyingTo', { name: replyTo.data.name || '' })}${replyTo.data.text ? ` «${replyTo.data.text}»` : ''}\n${body}` : body;
    setMsg('');
    void act(async () => {
      await sendMessage(classId, quoted, replyTo ? `hand:${replyTo.id}` : undefined);
      if (replyTo) {
        await setHand(classId, replyTo.id, 'done', body).catch(() => undefined);
        setReplyTo(null);
      }
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    });
  };

  if (access.error && !access.data) return <ErrorView error={access.error} onRetry={access.reload} />;
  if (!access.data) return <Loading />;
  if (!canRead) return <Empty text={t('clLocked')} />;
  if (error && !loaded) return <ErrorView error={error} onRetry={load} />;
  if (!loaded) return <Loading />;
  const open = access.data.open;

  const handsBody = (
    <>
      {!lead ? (
        <View style={[st.box, { backgroundColor: c.card, borderColor: mine ? c.gold : c.border }]}>
          {mine ? (
            <>
              <View style={[row, { alignItems: 'center', gap: 10 }]}>
                <Icon name="hand" color={c.gold} size={26} />
                <Text style={[{ color: c.text, fontWeight: '700', flex: 1 }, align]}>{mine.status === 'answering' ? t('crBeingAnswered') : t('crRaised')}</Text>
              </View>
              {mine.text ? <Text style={[{ color: c.muted }, align]}>{mine.text}</Text> : null}
              <Button title={t('crLower')} kind="soft" small icon="close" onPress={() => void act(() => lowerHand(classId))} disabled={busy} />
            </>
          ) : (
            <>
              <Text style={[{ color: c.text, fontWeight: '700' }, align]}>{t('crHandKind')}</Text>
              <Segmented value={kind} onChange={setKind} options={[{ value: 'question' as HandKind, label: t('crAskQuestion') }, { value: 'chat' as HandKind, label: t('crWantChat') }]} />
              {kind === 'question' ? <Field value={text} onChangeText={setText} placeholder={t('crHandText')} maxLength={500} multiline /> : null}
              {busy ? <ActivityIndicator color={c.tint} /> : <Button title={t('crRaise')} icon="hand" onPress={() => void act(() => raiseHand(classId, kind, text))} disabled={!open} />}
            </>
          )}
        </View>
      ) : null}
      <Text style={[st.section, { color: c.muted }, align]}>{`${t('crQueue')} (${hands.length})`}</Text>
      {!hands.length ? <Text style={[{ color: c.muted }, align]}>{t('crNoHands')}</Text> : hands.map((h, i) => (
        <View key={h.id} style={[st.hand, { backgroundColor: h.data.status === 'answering' ? c.chip : c.card, borderColor: h.data.status === 'answering' ? c.gold : c.border }]}>
          <View style={[row, { alignItems: 'center', gap: 10 }]}>
            <Text style={[st.num, { color: c.gold }]}>{i + 1}</Text>
            <Icon name={h.data.kind === 'chat' ? 'chat' : 'hand'} color={c.tint} size={18} />
            <Text style={[{ color: c.text, fontWeight: '700', flex: 1 }, align]}>{h.id === me ? t('crYou') : h.data.name || '—'}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>{h.data.status === 'answering' ? t('crAnswering') : h.data.raisedAt ? ago(h.data.raisedAt, lang) : ''}</Text>
          </View>
          {h.data.text ? <Text style={[{ color: c.text, lineHeight: 22 }, align]}>{h.data.text}</Text> : null}
          {lead ? (
            answering?.uid === h.id ? (
              <>
                <Field value={answering.text} onChangeText={(v) => setAnswering({ uid: h.id, text: v })} placeholder={t('crAnswerPh')} multiline maxLength={1000} />
                <View style={[row, { gap: 8 }]}>
                  <Button title={t('crDone')} icon="check" small onPress={() => void act(async () => { await setHand(classId, h.id, 'done', answering.text); setAnswering(null); })} disabled={busy} />
                  <Button title={t('cancel')} kind="ghost" small onPress={() => setAnswering(null)} />
                </View>
              </>
            ) : (
              <View style={[row, { gap: 8, flexWrap: 'wrap' }]}>
                {h.data.status !== 'answering' ? <Button title={t('crAnswerNow')} icon="volume" small onPress={() => void act(() => setHand(classId, h.id, 'answering'))} disabled={busy} /> : null}
                <Button title={t('crWriteAnswer')} icon="edit" kind="soft" small onPress={() => setAnswering({ uid: h.id, text: '' })} />
                <Button title={t('crReplyInChat')} icon="chat" kind="soft" small onPress={() => { setReplyTo(h); setTab('chat'); }} />
                <Button title={t('crDone')} icon="check" kind="ghost" small onPress={() => void act(() => setHand(classId, h.id, 'done'))} disabled={busy} />
              </View>
            )
          ) : null}
        </View>
      ))}
    </>
  );

  const chatBody = (
    <>
      {!msgs.length ? <Text style={[{ color: c.muted, textAlign: 'center', marginTop: 20 }]}>{t('crNoMessages')}</Text> : msgs.map((m) => {
        const own = m.data.uid === me;
        const teacher = m.data.role !== 'student';
        return (
          <Pressable
            key={m.id}
            onLongPress={own || lead ? () => Alert.alert(t('crChat'), t('crDeleteMessageQ'), [{ text: t('cancel'), style: 'cancel' }, { text: t('delete'), style: 'destructive', onPress: () => void act(() => deleteMessage(classId, m.id)) }]) : undefined}
            style={[st.msg, { alignSelf: own ? (rtl ? 'flex-start' : 'flex-end') : rtl ? 'flex-end' : 'flex-start', backgroundColor: own ? c.tint : teacher ? c.chip : c.card, borderColor: teacher && !own ? c.gold : c.border }]}>
            {!own ? <Text style={[{ color: teacher ? c.gold : c.muted, fontSize: 12, fontWeight: '700' }, align]}>{`${m.data.name || '—'}${teacher ? ` · ${m.data.role === 'pastor' ? t('rolePastor') : t('roleTeacher')}` : ''}`}</Text> : null}
            <Text style={[{ color: own ? (c.dark ? '#18130e' : '#fff') : c.text, fontSize: 16, lineHeight: 23 }, align]} selectable>{m.data.text}</Text>
            <Text style={[{ color: own ? (c.dark ? '#3a2410' : 'rgba(255,255,255,0.8)') : c.muted, fontSize: 11 }, align]}>{m.data.createdAt ? ago(m.data.createdAt, lang) : ''}</Text>
          </Pressable>
        );
      })}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: tab === 'chat' ? t('crChat') : t('crHands') }} />
      <View style={[st.tabs, wide]}>
        <Segmented value={tab} onChange={setTab} options={[{ value: 'hands' as Tab, label: `${t('crHands')}${hands.length ? ` (${hands.length})` : ''}` }, { value: 'chat' as Tab, label: t('crChat') }]} />
      </View>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[st.pad, wide]} keyboardShouldPersistTaps="handled" onContentSizeChange={() => tab === 'chat' && scroll.current?.scrollToEnd({ animated: false })}>
        {tab === 'hands' ? handsBody : chatBody}
      </ScrollView>
      {tab === 'chat' && open ? (
        <View style={[st.composer, wide, { borderTopColor: c.border, backgroundColor: c.bg }]}>
          {replyTo ? (
            <View style={[row, { alignItems: 'center', gap: 8, paddingHorizontal: 4 }]}>
              <Text style={[{ color: c.muted, fontSize: 12, flex: 1 }, align]} numberOfLines={1}>{t('crReplyingTo', { name: replyTo.data.name || '' })}</Text>
              <Pressable onPress={() => setReplyTo(null)} hitSlop={8}><Icon name="close" color={c.muted} size={14} /></Pressable>
            </View>
          ) : null}
          <View style={[row, { alignItems: 'flex-end', gap: 8 }]}>
            <TextInput value={msg} onChangeText={setMsg} placeholder={t('crChatPh')} placeholderTextColor={c.muted} multiline maxLength={1000} style={[st.input, { color: c.text, backgroundColor: c.card, borderColor: c.border, textAlign: rtl ? 'right' : 'left' }]} />
            <Pressable onPress={send} disabled={busy || !msg.trim()} accessibilityRole="button" accessibilityLabel={t('send')} style={[st.send, { backgroundColor: msg.trim() ? c.tint : c.chip }]}>
              {busy ? <ActivityIndicator color={c.dark ? '#18130e' : '#fff'} /> : <Icon name="send" color={msg.trim() ? (c.dark ? '#18130e' : '#fff') : c.muted} size={22} />}
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  tabs: { paddingHorizontal: 16, paddingTop: 10 },
  pad: { padding: 16, gap: 10, paddingBottom: 30 },
  box: { borderRadius: 16, borderWidth: 1.5, padding: 14, gap: 10 },
  section: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 10 },
  hand: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
  num: { fontWeight: '800', minWidth: 20, textAlign: 'center' },
  msg: { maxWidth: '85%', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, padding: 10, gap: 6 },
  input: { flex: 1, borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16, maxHeight: 120 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
