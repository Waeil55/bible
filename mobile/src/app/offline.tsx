// Offline: packs of texts to keep on this device (the Bible, the explanations, the Agpeya, the Synaxarium, a year of
// readings, the chosen translation), each with how much of it is kept, a download that can be stopped, and removal.
import { Text } from '@/components/ScaledText';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Page, wide } from '@/components/ui';
import { getBooks } from '@/engine';
import { HOUR_TIME } from '@/lib/agpeya';
import { getJSON, isStored, prefetch, removeStored } from '@/lib/api';
import { useAsync, useLang, useT, useTheme } from '@/lib/hooks';
import { agpeyaPack, biblePack, explanationsPack, PACK_MB, readingsPack, synaxariumPack, translationPack, type PackId } from '@/lib/offline';
import { useApp } from '@/lib/store';
import { isOwn, listVersions } from '@/lib/translations';

interface Pack {
  id: PackId;
  icon: IconName;
  title: string;
  rels: string[];
}

export default function OfflineScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const rtl = lang === 'ar';
  const readLang = useApp((s) => s.prefs.readLang);
  const version = useApp((s) => s.prefs.version);
  const langs = useMemo(() => [...new Set([lang, readLang])], [lang, readLang]);
  const index = useAsync(() => getJSON<{ days: Record<string, unknown> }>(`katameros/${readLang}/index.json`), [readLang]);
  const versions = useAsync(() => listVersions(), []);
  const [running, setRunning] = useState<PackId | null>(null);
  const [progress, setProgress] = useState(0);
  const [tick, setTick] = useState(0);
  const stopRef = useRef(false);

  const packs: Pack[] = useMemo(() => {
    const books = getBooks();
    const list: Pack[] = [
      { id: 'bible', icon: 'book', title: t('packBible'), rels: biblePack(books) },
      { id: 'explanations', icon: 'sparkles', title: t('packExplanations'), rels: explanationsPack(books) },
      { id: 'agpeya', icon: 'agpeya', title: t('packAgpeya'), rels: agpeyaPack(langs, Object.keys(HOUR_TIME)) },
      { id: 'synaxarium', icon: 'saint', title: t('packSynaxarium'), rels: synaxariumPack(langs) },
      { id: 'readings', icon: 'readings', title: t('packReadings'), rels: readingsPack(langs, Object.keys(index.data?.days || {})) },
    ];
    const v = version && !isOwn(version) ? versions.data?.find((x) => x.code === version) : null;
    if (v) list.push({ id: 'translation', icon: 'globe', title: t('packTranslation', { name: v.name }), rels: translationPack(v.code, v.books) });
    return list;
  }, [t, langs, index.data, version, versions.data]);

  // how much of each pack is kept (read again after every download or removal)
  const kept = useMemo(() => {
    void tick;
    return Object.fromEntries(packs.map((p) => [p.id, p.rels.length ? p.rels.filter(isStored).length / p.rels.length : 0])) as Record<PackId, number>;
  }, [packs, tick]);

  const download = async (p: Pack) => {
    stopRef.current = false;
    setRunning(p.id);
    setProgress(0);
    await prefetch(p.rels, (d, n) => setProgress(d / n), () => stopRef.current);
    setRunning(null);
    setTick((x) => x + 1);
  };
  const remove = (p: Pack) => {
    removeStored(p.rels);
    setTick((x) => x + 1);
  };

  if (Platform.OS === 'web') {
    return (
      <Page>
        <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('offlineWeb')}</Text>
      </Page>
    );
  }

  return (
    <Page>
      <View style={wide}>
        <Text style={[styles.sub, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('offlineSub')}</Text>
        <Text style={[styles.note, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>{t('wifiNote')}</Text>
        {packs.map((p) => {
          const k = kept[p.id] || 0;
          const busy = running === p.id;
          const pct = Math.round((busy ? progress : k) * 100);
          return (
            <View key={p.id} style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
              <View style={[styles.head, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <Icon name={p.icon} size={20} color={c.tint} />
                <View style={styles.flex}>
                  <Text style={[styles.title, { color: c.text, textAlign: rtl ? 'right' : 'left' }]}>{p.title}</Text>
                  <Text style={[styles.meta, { color: c.muted, textAlign: rtl ? 'right' : 'left' }]}>
                    {[t('aboutMB', { n: PACK_MB[p.id] }), k >= 0.999 ? t('allKept') : t('keptPct', { p: pct })].join(' · ')}
                  </Text>
                </View>
              </View>
              <View style={[styles.bar, { backgroundColor: c.chip }]}>
                <View style={[styles.fill, { width: `${pct}%`, backgroundColor: c.tint, alignSelf: rtl ? 'flex-end' : 'flex-start' }]} />
              </View>
              <View style={[styles.actions, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                {busy ? (
                  <Pressable onPress={() => (stopRef.current = true)} accessibilityRole="button" style={[styles.btn, { backgroundColor: c.chip, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <ActivityIndicator color={c.tint} />
                    <Text style={[styles.btnText, { color: c.tint }]}>{t('stopDownload')}</Text>
                  </Pressable>
                ) : k < 0.999 ? (
                  <Pressable onPress={() => void download(p)} disabled={!!running} accessibilityRole="button" style={[styles.btn, { backgroundColor: c.tint, opacity: running ? 0.4 : 1, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <Icon name="download" size={16} color={c.dark ? '#18130e' : '#fff'} />
                    <Text style={[styles.btnText, { color: c.dark ? '#18130e' : '#fff' }]}>{t('download')}</Text>
                  </Pressable>
                ) : null}
                {k > 0 && !busy ? (
                  <Pressable onPress={() => remove(p)} disabled={!!running} accessibilityRole="button" style={[styles.btn, { backgroundColor: c.chip, opacity: running ? 0.4 : 1, flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                    <Icon name="trash" size={16} color={c.muted} />
                    <Text style={[styles.btnText, { color: c.muted }]}>{t('removePack')}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  sub: { fontSize: 15, lineHeight: 22 },
  note: { fontSize: 13, marginTop: 6, marginBottom: 12 },
  card: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10, marginBottom: 10 },
  head: { alignItems: 'center', gap: 12 },
  title: { fontSize: 16, fontWeight: '700' },
  meta: { fontSize: 12, marginTop: 2 },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  actions: { gap: 8 },
  btn: { alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12 },
  btnText: { fontWeight: '700', fontSize: 14 },
});
