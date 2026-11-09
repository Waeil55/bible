// The whole security log for the owner, newest first. Tap a line for the person it is about.
import { Text } from '@/components/ScaledText';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { ago } from '@/components/church/bits';
import { Button, ErrorView, Field, Group, Page, Row } from '@/components/ui';
import { auditLog, type AuditLine } from '@/lib/church';
import type { Doc } from '@/lib/cloud';
import { useLang, useT, useTheme } from '@/lib/hooks';
import { eventNames } from '@/lib/i18n-owner';

export default function OwnerLogScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const [lines, setLines] = useState<Doc<AuditLine>[] | null>(null);
  const [more, setMore] = useState(false);
  const [filter, setFilter] = useState('');
  // The time of the last line shown, when asking for more; `tries` asks again after an error.
  const [ask, setAsk] = useState<{ after?: number; tries: number }>({ tries: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let live = true;
    auditLog(ask.after).then(
      (r) => {
        if (!live) return;
        // A cursor starts at its own line, so the line already shown is left out.
        setLines((old) => (ask.after ? [...(old || []), ...r.filter((x) => !old?.some((y) => y.id === x.id))] : r));
        setMore(r.length === 40);
        setBusy(false);
        setError(null);
      },
      (e: unknown) => {
        if (!live) return;
        setBusy(false);
        setError(e instanceof Error ? e : new Error(String(e)));
      },
    );
    return () => {
      live = false;
    };
  }, [ask]);

  if (error) return <ErrorView error={error} onRetry={() => setAsk((a) => ({ ...a, tries: a.tries + 1 }))} />;
  if (!lines) return <ActivityIndicator color={c.tint} />;

  const label = (e: string) => eventNames[lang][e] || e;
  const words = filter.trim().toLowerCase();
  const shown = words
    ? lines.filter((l) => [label(l.data.event), l.data.event, l.data.reason, l.data.churchId, l.data.by, l.data.uid].some((v) => String(v || '').toLowerCase().includes(words)))
    : lines;
  return (
    <Page>
      <View style={{ marginBottom: 12 }}>
        <Field value={filter} onChangeText={setFilter} placeholder={t('owFilterLog')} autoCapitalize="none" autoCorrect={false} />
      </View>
      {shown.length ? (
        <Group>
          {shown.map((d, i) => {
            const who = d.data.uid || (d.data.by !== 'system' ? d.data.by : '');
            return (
              <Row key={d.id} title={label(d.data.event)} detail={[d.data.reason, d.data.by === 'system' ? 'system' : '', d.data.at ? ago(d.data.at, lang) : ''].filter(Boolean).join(' · ')}
                onPress={who ? () => router.push({ pathname: '/owner-person', params: { uid: who } }) : undefined} last={i === shown.length - 1} />
            );
          })}
        </Group>
      ) : <Text style={{ color: c.muted, textAlign: lang === 'ar' ? 'right' : 'left' }}>{t('owNoActivity')}</Text>}
      {more ? (
        <View style={{ marginTop: 12 }}>
          <Button small kind="soft" title={t('owLoadMore')} disabled={busy} onPress={() => {
            setBusy(true);
            setAsk((a) => ({ after: lines[lines.length - 1]?.data.at, tries: a.tries }));
          }} />
        </View>
      ) : null}
    </Page>
  );
}
