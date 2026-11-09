// One Bible reference with its words, in the language being read; a tap opens it in the reader.
// A long list only ever loads the rows on the screen, so a topic with hundreds of verses stays quick.
import { Text } from '@/components/ScaledText';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAsync, useLang, useTheme } from '@/lib/hooks';
import { openPassage } from '@/lib/refs';
import { useApp } from '@/lib/store';
import { parseRef, refLabel, refText } from '@/lib/study';
import { bibleFont } from '@/lib/theme';

export const VerseRef = memo(function VerseRef({ id }: { id: string }) {
  const c = useTheme();
  const lang = useLang();
  const arabic = useApp((s) => s.prefs.readLang) === 'ar';
  const { data, loading } = useAsync(() => refText(id, arabic), [id, arabic]);
  const p = parseRef(id);
  const open = () => {
    if (p) openPassage(p.book, p.chapter, p.verse);
  };
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, { backgroundColor: c.card, borderColor: c.border, opacity: pressed ? 0.7 : 1 }]}>
      <Text style={[styles.ref, { color: c.tint, textAlign: lang === 'ar' ? 'right' : 'left' }]}>{refLabel(id, lang)}</Text>
      {data ? (
        <Text numberOfLines={5} style={[styles.text, { color: c.text, textAlign: arabic ? 'right' : 'left', writingDirection: arabic ? 'rtl' : 'ltr', fontFamily: bibleFont(arabic) }]}>{data}</Text>
      ) : loading ? (
        <View style={[styles.wait, { backgroundColor: c.chip }]} />
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 8, gap: 4 },
  ref: { fontSize: 13.5, fontWeight: '800' },
  text: { fontSize: 16, lineHeight: 25 },
  wait: { height: 16, borderRadius: 6, marginVertical: 4 },
});
