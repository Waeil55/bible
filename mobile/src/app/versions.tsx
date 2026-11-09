// Choose the Bible to read: Arabic or English (with the pastors' explanations), or one of the translations in other
// languages, each read alone in its own words.
import { Text } from '@/components/ScaledText';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { ErrorView, Field, Loading, wide } from '@/components/ui';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { setPrefs, setReadLang, useApp } from '@/lib/store';
import { isOwn, listVersions, type Version } from '@/lib/translations';

export default function VersionsScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const readLang = useApp((s) => s.prefs.readLang);
  // ?pick=second: choosing the version shown under each verse, not the one being read
  const second = useLocalSearchParams<{ pick?: string }>().pick === 'second';
  const reading = useApp((s) => s.prefs.version) || readLang;
  const parallel = useApp((s) => s.prefs.parallel);
  const current = second ? parallel : reading;
  const [q, setQ] = useState('');
  const { data, error, loading, reload } = useAsync(() => listVersions(), []);
  const list = useMemo(() => {
    const all = data || [];
    const own = all.filter((v) => isOwn(v.code));
    const rest = all.filter((v) => !isOwn(v.code)).sort((a, b) => a[lang].localeCompare(b[lang], lang));
    const f = q.trim().toLowerCase();
    // the version being read is not offered as the second one: under each verse it would only repeat the verse
    return [...own, ...rest].filter((v) => (!second || v.code !== reading) && (!f || `${v.name} ${v.ar} ${v.en} ${v.title}`.toLowerCase().includes(f)));
  }, [data, lang, q, second, reading]);
  const secondName = useMemo(() => (data || []).find((v) => v.code === parallel), [data, parallel]);

  const choose = (v: Version) => {
    if (second) {
      setPrefs({ parallel: v.code });
      router.back();
      return;
    }
    if (isOwn(v.code)) setReadLang(v.code as 'ar' | 'en', { version: '' });
    else setPrefs({ version: v.code });
    router.back();
  };

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorView error={error || new Error(t('offlineError'))} onRetry={reload} />;

  return (
    <>
    {second ? <Stack.Screen options={{ title: t('parallelVersion') }} /> : null}
    <FlatList
      style={{ backgroundColor: c.bg }}
      contentContainerStyle={[styles.pad, wide]}
      data={list}
      keyExtractor={(v) => v.code}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={styles.head}>
          <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{second ? `${t('parallelSub')} ${t('parallelNotReading')}` : t('versionsSub')}</Text>
          <Field value={q} onChangeText={setQ} placeholder={t('filterPh')} autoCorrect={false} />
          {second ? (
            <Pressable onPress={() => { setPrefs({ parallel: '' }); router.back(); }} accessibilityRole="radio" accessibilityState={{ selected: !parallel }} style={[styles.row, { backgroundColor: !parallel ? c.chip : c.card, borderColor: !parallel ? c.tint : c.border, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              <Text style={[styles.flex, styles.name, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('parallelNone')}</Text>
              {!parallel ? <Icon name="check" size={20} color={c.tint} /> : null}
            </Pressable>
          ) : (
            // reading two versions at once starts here too, not only in the reader's settings
            <Pressable onPress={() => router.push({ pathname: '/versions', params: { pick: 'second' } })} accessibilityRole="button" style={({ pressed }) => [styles.row, { backgroundColor: c.card, borderColor: c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.75 : 1 }]}>
              <Icon name="globe" size={20} color={c.tint} />
              <View style={styles.flex}>
                <Text style={[styles.secondTitle, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{t('parallelVersion')}</Text>
                <Text style={[styles.meta, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{secondName ? secondName.name : t('parallelNone')}</Text>
              </View>
              <Icon name={rtl ? 'left' : 'right'} size={18} color={c.muted} />
            </Pressable>
          )}
        </View>
      }
      ListEmptyComponent={
        <Text style={[styles.sub, { color: c.muted, textAlign: 'center', marginTop: 12 }]}>
          {t('noResults')}
        </Text>
      }
      renderItem={({ item: v }) => {
        const on = v.code === current;
        return (
          <Pressable
            onPress={() => choose(v)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [styles.row, { backgroundColor: on ? c.chip : c.card, borderColor: on ? c.tint : c.border, flexDirection: rtl ? 'row-reverse' : 'row', opacity: pressed ? 0.75 : 1 }]}>
            <View style={styles.flex}>
              <Text style={[styles.name, { color: c.text, textAlign: v.dir === 'rtl' ? 'right' : 'left', writingDirection: v.dir }]}>{v.name}</Text>
              <Text style={[styles.meta, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{[v[lang], v.ed ? v.ed[lang] : v.title].filter(Boolean).join(' · ')}</Text>
              <Text style={[styles.lic, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>
                {[isOwn(v.code) ? t('withExplanations') : '', v.audio ? t('withAudio') : '', v.licence].filter(Boolean).join(' · ')}
              </Text>
            </View>
            {on ? <Icon name="check" size={20} color={c.tint} /> : null}
          </Pressable>
        );
      }}
    />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: 16, paddingBottom: 40, gap: 8 },
  head: { gap: 10, marginBottom: 6 },
  sub: { fontSize: 14, lineHeight: 20 },
  row: { alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1 },
  name: { fontSize: 18, fontWeight: '700' },
  secondTitle: { fontSize: 15.5, fontWeight: '700' },
  meta: { fontSize: 13, marginTop: 2 },
  lic: { fontSize: 11, marginTop: 2 },
});
