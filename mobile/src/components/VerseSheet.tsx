// What can be done with a verse: listen from it, its explanation, share as a picture, bookmark, highlight, note, copy, ask.
import { Text, TextInput } from '@/components/ScaledText';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bookById } from '../engine';
import { askHelper } from '../lib/askHelper';
import { useLang, useT, useTheme } from '../lib/hooks';
import { t as translate } from '../lib/i18n';
import { markKey, setMark, useApp } from '../lib/store';
import { bibleFont, HIGHLIGHT_COLORS, type HighlightColor } from '../lib/theme';
import type { ReaderVerse } from '../lib/translations';
import { Icon, type IconName } from './Icon';
import { CloseButton } from './ui';

export function VerseSheet({ book, chapter, verse, onClose, onListen }: { book: string; chapter: number; verse: ReaderVerse | null; onClose: () => void; onListen?: (n: number) => void }) {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const readLang = useApp((s) => s.prefs.readLang);
  const insets = useSafeAreaInsets();
  const key = verse ? markKey(book, chapter, verse.n) : '';
  const mark = useApp((s) => (key ? s.marks[key] : undefined));
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

  // another verse: start fresh (adjusting state while rendering, as React recommends over an effect)
  const [shownKey, setShownKey] = useState(key);
  if (shownKey !== key) {
    setShownKey(key);
    setEditing(false);
    setCopied(false);
    setNote(mark?.note || '');
  }

  if (!verse) return null;
  const bk = bookById(book);
  const ref = `${bk ? bk[lang] : book} ${chapter}:${verse.n}`;
  // the words on the page: a translation's own, or the Arabic / English
  const text = verse.x || (readLang === 'ar' ? verse.ar : verse.en);
  const textRtl = verse.x ? /[֐-ࣿ]/.test(verse.x) : readLang === 'ar';
  const tap = () => void Haptics.selectionAsync().catch(() => undefined);
  // questions about the verse are asked (and so answered) in the language it is read in
  const qLang = verse.x ? lang : readLang;

  const go = (fn: () => void) => {
    onClose();
    setTimeout(fn, 180);
  };

  const actions: { icon: IconName; label: string; onPress: () => void; active?: boolean }[] = [
    // the chapter's recording from this verse (the reader then follows it verse by verse)
    ...(onListen ? [{ icon: 'play' as IconName, label: t('plListenFrom'), onPress: () => go(() => onListen(verse.n)) }] : []),
    { icon: 'sparkles', label: t('explanation'), onPress: () => go(() => router.push({ pathname: '/verse/[book]/[chapter]/[verse]', params: { book, chapter: String(chapter), verse: String(verse.n) } })) },
    { icon: 'word', label: t('studyVerse'), onPress: () => go(() => router.push({ pathname: '/study/[book]/[chapter]/[verse]', params: { book, chapter: String(chapter), verse: String(verse.n), tab: 'words' } })) },
    { icon: 'link', label: t('crossRefs'), onPress: () => go(() => router.push({ pathname: '/study/[book]/[chapter]/[verse]', params: { book, chapter: String(chapter), verse: String(verse.n), tab: 'refs' } })) },
    { icon: 'globe', label: t('compareVersions'), onPress: () => go(() => router.push({ pathname: '/study/[book]/[chapter]/[verse]', params: { book, chapter: String(chapter), verse: String(verse.n), tab: 'versions' } })) },
    { icon: 'share', label: t('share'), onPress: () => go(() => router.push({ pathname: '/share', params: { book, chapter: String(chapter), verse: String(verse.n) } })) },
    { icon: mark?.bm ? 'bookmarkFill' : 'bookmark', label: mark?.bm ? t('bookmarked') : t('bookmark'), active: !!mark?.bm, onPress: () => { tap(); setMark(key, { bm: !mark?.bm }); } },
    { icon: 'note', label: t('note'), active: !!mark?.note, onPress: () => setEditing((e) => !e) },
    {
      icon: 'copy', label: copied ? t('copied') : t('copy'),
      onPress: async () => {
        await Clipboard.setStringAsync(`${text} (${ref})`);
        tap();
        setCopied(true);
      },
    },
    {
      icon: 'ask', label: t('askVerse'),
      // asked (and so answered) in the language the verse is read in; a translation's verse in the app's language
      onPress: () => go(() => router.push({ pathname: '/(tabs)/ask', params: { q: translate(verse.x ? lang : readLang, 'askVerseQ', { v: verse.n, b: bk ? bk[verse.x ? lang : readLang] : book, c: chapter }), book, chapter: String(chapter), verse: String(verse.n) } })),
    },
    // the helper's AI on this verse: a reflection and a prayer, the verses related to it, all the pastors' light on it
    { icon: 'pray', label: t('reflectVerse'), onPress: () => go(() => askHelper(translate(qLang, 'reflectQ', { b: bk ? bk[qLang] : book, c: chapter, v: verse.n }), { book, chapter, verse: verse.n })) },
    { icon: 'related', label: t('relatedVerses'), onPress: () => go(() => router.push({ pathname: '/verses', params: { kind: 'related', book, chapter: String(chapter), verse: String(verse.n) } })) },
    { icon: 'quote', label: t('compareFathers'), onPress: () => go(() => askHelper(translate(qLang, 'compareQ', { b: bk ? bk[qLang] : book, c: chapter, v: verse.n }), { book, chapter, verse: verse.n })) },
  ];

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onClose}>
      <Pressable style={styles.shade} onPress={onClose} accessibilityLabel={t('close')} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { backgroundColor: c.card, paddingBottom: insets.bottom + 14 }]}>
          <View style={[styles.grip, { backgroundColor: c.border }]} />
          <CloseButton onPress={onClose} style={[styles.x, lang === 'ar' ? { left: 14 } : { right: 14 }]} />
          <Text style={[styles.ref, { color: c.tint }]}>{ref}</Text>
          <Text numberOfLines={3} style={[styles.text, { color: c.text, textAlign: textRtl ? 'right' : 'left', writingDirection: textRtl ? 'rtl' : 'ltr', fontFamily: verse.x ? undefined : bibleFont(readLang === 'ar') }]}>{text}</Text>

          <View style={styles.grid}>
            {actions.map((a) => (
              <Pressable key={a.label} onPress={a.onPress} style={({ pressed }) => [styles.action, { backgroundColor: a.active ? c.chip : 'transparent', opacity: pressed ? 0.6 : 1 }]} accessibilityRole="button">
                <Icon name={a.icon} color={c.tint} size={24} />
                <Text numberOfLines={2} style={[styles.actionText, { color: c.text }]}>{a.label}</Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.colors}>
            {HIGHLIGHT_COLORS.map((h: HighlightColor) => (
              <Pressable
                key={h}
                onPress={() => { tap(); setMark(key, { hl: mark?.hl === h ? null : h }); }}
                accessibilityLabel={`${t('highlight')} ${h}`}
                style={[styles.dot, { backgroundColor: c.highlight[h], borderColor: mark?.hl === h ? c.tint : c.border, borderWidth: mark?.hl === h ? 3 : 1 }]}
              />
            ))}
            {mark?.hl ? (
              <Pressable onPress={() => setMark(key, { hl: null })} style={styles.clear} accessibilityLabel={t('delete')}>
                <Icon name="close" color={c.muted} size={18} />
              </Pressable>
            ) : null}
          </View>

          {editing ? (
            <View style={styles.noteBox}>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder={t('notePh')}
                placeholderTextColor={c.muted}
                multiline
                autoFocus
                style={[styles.noteInput, { color: c.text, borderColor: c.border, textAlign: lang === 'ar' ? 'right' : 'left' }]}
              />
              <View style={styles.noteRow}>
                {mark?.note ? (
                  <Pressable onPress={() => { setMark(key, { note: null }); setNote(''); setEditing(false); }}>
                    <Text style={{ color: '#c0392b', fontWeight: '600' }}>{t('delete')}</Text>
                  </Pressable>
                ) : <View />}
                <Pressable onPress={() => { setMark(key, { note: note.trim() || null }); setEditing(false); tap(); }}>
                  <Text style={{ color: c.tint, fontWeight: '700', fontSize: 16 }}>{t('save')}</Text>
                </Pressable>
              </View>
            </View>
          ) : mark?.note ? (
            <Text style={[styles.savedNote, { color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{mark.note}</Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 8 },
  grip: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: 12 },
  x: { position: 'absolute', top: 12, zIndex: 1 },
  ref: { fontSize: 15, fontWeight: '800', marginBottom: 4, textAlign: 'center' },
  text: { fontSize: 18, lineHeight: 28, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  action: { width: '24%', alignItems: 'center', paddingVertical: 10, borderRadius: 14, gap: 5, marginBottom: 4 },
  actionText: { fontSize: 12, textAlign: 'center', fontWeight: '600' },
  colors: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16, paddingVertical: 10 },
  dot: { width: 34, height: 34, borderRadius: 17 },
  clear: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  noteBox: { marginTop: 4 },
  noteInput: { minHeight: 80, borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 16, textAlignVertical: 'top' },
  noteRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 4 },
  savedNote: { fontSize: 15, lineHeight: 22, paddingVertical: 6, fontStyle: 'italic' },
});
