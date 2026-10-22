// The pastors who explain this passage (chips) and the explanation's language.
import { StyleSheet, View } from 'react-native';

import { authorName } from '../engine';
import { useLang, useT } from '../lib/hooks';
import type { Lang } from '../lib/types';
import { Chip, ChipRow, Segmented } from './ui';

export function PastorPicker({ authors, author, onAuthor, exLang, onLang }: { authors: string[]; author: string; onAuthor: (a: string) => void; exLang: Lang; onLang: (l: Lang) => void }) {
  const lang = useLang();
  const t = useT();
  return (
    <View style={styles.wrap}>
      <ChipRow>
        {authors.map((a) => (
          <Chip key={a} label={authorName(a, lang)} active={a === author} onPress={() => onAuthor(a)} />
        ))}
      </ChipRow>
      <View style={styles.seg}>
        <Segmented value={exLang} onChange={onLang} options={[{ value: 'ar' as Lang, label: 'العربية' }, { value: 'en' as Lang, label: 'English' }]} />
      </View>
      <View accessibilityLabel={t('explanationLang')} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginBottom: 12 },
  seg: { alignSelf: 'stretch' },
});
