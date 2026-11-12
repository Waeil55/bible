// Every church on the platform for the owner, in any state, searchable by name, place or language.
import { useLocalSearchParams } from 'expo-router';
import { Text } from '@/components/ScaledText';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { churchMenu, useAskText, useRun } from '@/components/church/owner';
import { Button, ErrorView, Field, Group, Page, Row, Segmented } from '@/components/ui';
import { allChurches, type Church } from '@/lib/church';
import type { Doc } from '@/lib/cloud';
import { useLang, useT, useTheme } from '@/lib/hooks';

export default function OwnerChurchesScreen() {
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  // the console's numbers open this list on their own state
  const asked = useLocalSearchParams<{ status?: string }>().status;
  const [status, setStatus] = useState<Church['status']>(asked === 'pending' || asked === 'suspended' ? asked : 'active');
  const [search, setSearch] = useState('');
  const [list, setList] = useState<Doc<Church>[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((x) => x + 1), []);
  const { busy, run } = useRun(t('owChurches'), reload);
  const [askSheet, askText] = useAskText();

  useEffect(() => {
    let live = true;
    // Waits a moment after typing, so each letter is not a search.
    const timer = setTimeout(() => {
      allChurches(status, { search }).then(
        (r) => {
          if (!live) return;
          setList(r);
          setMore(r.length === 30);
          setError(null);
        },
        (e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))),
      );
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [status, search, tick]);

  const loadMore = () => void run(async () => {
    const last = list?.[list.length - 1]?.data.nameLower;
    const r = await allChurches(status, { search, after: last });
    setList((l) => [...(l || []), ...r.filter((x) => !l?.some((y) => y.id === x.id))]);
    setMore(r.length === 30);
  });

  if (error) return <ErrorView error={error} onRetry={reload} />;
  return (
    <Page>
      {askSheet}
      <View style={{ gap: 10, marginBottom: 12 }}>
        <Segmented value={status} onChange={setStatus} options={[
          { value: 'active' as const, label: t('owStatusActive') },
          { value: 'pending' as const, label: t('owStatusPending') },
          { value: 'suspended' as const, label: t('owStatusSuspended') },
        ]} />
        <Field value={search} onChangeText={setSearch} placeholder={t('owSearchChurches')} autoCorrect={false} />
      </View>
      {!list ? <ActivityIndicator color={c.tint} /> : list.length ? (
        <Group>
          {list.map((d, i) => (
            <Row key={d.id} icon="church" title={d.data.name}
              detail={[d.data.city, d.data.country, d.data.pastorName, t('chMembers', { n: d.data.memberCount || 0 })].filter(Boolean).join(' · ')}
              onPress={() => churchMenu(d, t, run, askText)} last={i === list.length - 1} />
          ))}
        </Group>
      ) : <Text style={{ color: c.muted, textAlign: rtl ? 'right' : 'left' }}>{t('owNoChurchesFound')}</Text>}
      {more ? <View style={{ marginTop: 12 }}><Button small kind="soft" title={t('owLoadMore')} onPress={loadMore} disabled={busy} /></View> : null}
    </Page>
  );
}
