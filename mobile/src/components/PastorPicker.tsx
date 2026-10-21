// The pastors who explain this passage (chips) and the explanation's language.
import { ScrollView, StyleSheet, View } from 'react-native';

import { authorName } from '../engine';
import { useLang, useT } from '../lib/hooks';
import type { Lang } from '../lib/types';
import { Chip, Segmented } from './ui';

export function PastorPicker({ authors, author, onAuthor, exLang, onLang }: { authors: string[]; author: string; onAuthor: (a: string) => void; exLang: Lang; onLang: (l: Lang) => void }) {
  const lang = useLang();
  const t = useT();
  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, lang === 'ar' && styles.rev]}>
        {authors.map((a) => (
          <Chip key={a} label={authorName(a, lang)} active={a === author} onPress={() => onAuthor(a)} />
        ))}
      </ScrollView>
      <View style={styles.seg}>
        <Segmented value={exLang} onChange={onLang} options={[{ value: 'ar' as Lang, label: 'العربية' }, { value: 'en' as Lang, label: 'English' }]} />
      </View>
      <View accessibilityLabel={t('explanationLang')} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginBottom: 12 },
  chips: { gap: 8, paddingVertical: 2 },
  rev: { flexDirection: 'row-reverse', flexGrow: 1 },
  seg: { alignSelf: 'stretch' },
});
