// Every account on the platform for the owner: search by email, name or id; with no words, those seen most recently.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ago } from '@/components/church/bits';
import { Button, ErrorView, Field, Group, Page, Row } from '@/components/ui';
import { ownerPeople, type PersonRow } from '@/lib/church';
import { useLang, useT, useTheme } from '@/lib/hooks';

interface Found { asked: number; people: PersonRow[]; matches?: number; scanned: number; more: boolean }

export default function OwnerPeopleScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const align = { textAlign: lang === 'ar' ? ('right' as const) : ('left' as const) };
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState({ words: '', n: 0 });
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let live = true;
    ownerPeople(asked.words).then(
      (r) => {
        if (!live) return;
        setFound({ ...r, asked: asked.n });
        setError(null);
      },
      (e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))),
    );
    return () => {
      live = false;
    };
  }, [asked]);

  const search = () => setAsked((a) => ({ words: q.trim(), n: a.n + 1 }));
  const busy = found?.asked !== asked.n && !error;
  if (error) return <ErrorView error={error} onRetry={search} />;
  const list = found?.people;
  const info = !found ? '' : found.more ? t('owScanLimit', { n: found.scanned }) : found.matches != null ? t('owMatches', { n: found.matches, scanned: found.scanned }) : '';
  return (
    <Page>
      <View style={{ gap: 10, marginBottom: 12 }}>
        <Field value={q} onChangeText={setQ} placeholder={t('owSearchPeople')} autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={search} />
        <Button small title={t('owFind')} icon="search" onPress={search} disabled={busy} />
      </View>
      {busy ? <ActivityIndicator color={c.tint} /> : null}
      {info ? <Text style={[{ color: c.muted, fontSize: 13, marginBottom: 8 }, align]}>{info}</Text> : null}
      {list && !list.length ? <Text style={[{ color: c.muted }, align]}>{t('owNoPeople')}</Text> : null}
      {list?.length ? (
        <Group>
          {list.map((p, i) => (
            <Row key={p.uid} icon={p.owner ? 'shield' : 'person'} danger={p.suspended} title={p.name || p.email || p.uid}
              detail={[p.name ? p.email : '', p.owner ? t('owOwnerBadge') : '', p.suspended ? t('owSuspended') : '', !p.verified ? t('owUnverified') : '', p.lastSignIn ? ago(p.lastSignIn, lang) : t('owNever')].filter(Boolean).join(' · ')}
              onPress={() => router.push({ pathname: '/owner-person', params: { uid: p.uid } })} last={i === list.length - 1} />
          ))}
        </Group>
      ) : null}
    </Page>
  );
}
