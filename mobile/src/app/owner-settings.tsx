// The owner's numbers (config/platform: invitations, comments, class codes, stories) and the announcement to everyone.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';

import { useRun } from '@/components/church/owner';
import { Button, ErrorView, Field, Page, SectionTitle } from '@/components/ui';
import { ownerOverview, ownerRecount, platformConfig, setAnnouncement, setPlatformConfig, type Overview } from '@/lib/church';
import { useLang, useT, useTheme } from '@/lib/hooks';
import type { StringKey } from '@/lib/i18n';

const LIMITS: [string, StringKey][] = [
  ['inviteTtlHours', 'limitInviteTtlHours'],
  ['pastorInvitesPerDay', 'limitPastorInvitesPerDay'],
  ['pastorInvitesTotal', 'limitPastorInvitesTotal'],
  ['teacherInvitesPerDay', 'limitTeacherInvitesPerDay'],
  ['autoHideReports', 'limitAutoHideReports'],
  ['commentCooldownSeconds', 'limitCommentCooldownSeconds'],
  ['commentsPerDay', 'limitCommentsPerDay'],
  ['announcementsPerDay', 'limitAnnouncementsPerDay'],
  ['classCodeTries', 'limitClassCodeTries'],
  ['classCodeTriesPerDay', 'limitClassCodeTriesPerDay'],
  ['storyHours', 'limitStoryHours'],
];

/** A whole number from what was typed, in either kind of digits; NaN if it is not one. */
export function typedNumber(s: string): number {
  const digits = s.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  return /^\d+$/.test(digits) ? Number(digits) : NaN;
}

export default function OwnerSettingsScreen() {
  const c = useTheme();
  const t = useT();
  const lang = useLang();
  const align = { textAlign: lang === 'ar' ? ('right' as const) : ('left' as const) };
  const [o, setO] = useState<Overview | null>(null);
  const [saved, setSaved] = useState<Record<string, number | boolean>>({});
  const [form, setForm] = useState<Record<string, string>>({});
  const [en, setEn] = useState('');
  const [ar, setAr] = useState('');
  const [days, setDays] = useState('7');
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((x) => x + 1), []);
  const { busy, run } = useRun(t('owSettings'), reload);

  useEffect(() => {
    let live = true;
    Promise.all([ownerOverview(), platformConfig()]).then(
      ([overview, cfg]) => {
        if (!live) return;
        // The defaults, then what the owner has set (the overview's copy can be a minute old).
        const now = { ...overview.config, ...cfg };
        setO(overview);
        setSaved(now);
        setForm(Object.fromEntries(LIMITS.map(([k]) => [k, String(now[k] ?? '')])));
        setError(null);
      },
      (e: unknown) => live && setError(e instanceof Error ? e : new Error(String(e))),
    );
    return () => {
      live = false;
    };
  }, [tick]);

  if (error) return <ErrorView error={error} onRetry={reload} />;
  if (!o) return <ActivityIndicator color={c.tint} />;

  const saveLimits = () => run(async () => {
    const patch: Record<string, number> = {};
    for (const [k, label] of LIMITS) {
      const n = typedNumber(form[k] || '');
      if (Number.isNaN(n)) throw new Error(t(label));
      if (n !== saved[k]) patch[k] = n;
    }
    if (Object.keys(patch).length) await setPlatformConfig(patch);
  }, t('owSaved'));
  const publish = () => run(async () => {
    const n = typedNumber(days);
    if (Number.isNaN(n)) throw new Error(t('owAnnDays'));
    await setAnnouncement({ en: en.trim(), ar: ar.trim(), days: n });
    setEn('');
    setAr('');
  }, t('owAnnPublished'));

  return (
    <Page>
      <SectionTitle>{t('owAnnouncement')}</SectionTitle>
      <View style={{ gap: 10 }}>
        <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 20 }, align]}>{t('owAnnouncementHelp')}</Text>
        {o.announcement ? (
          <View style={{ gap: 6, backgroundColor: c.chip, borderRadius: 12, padding: 12 }}>
            {o.announcement.ar ? <Text style={{ color: c.text, textAlign: 'right' }}>{o.announcement.ar}</Text> : null}
            {o.announcement.en ? <Text style={{ color: c.text, textAlign: 'left' }}>{o.announcement.en}</Text> : null}
            <Text style={[{ color: c.muted, fontSize: 13 }, align]}>{t('owAnnLive', { when: new Date(o.announcement.until || 0).toLocaleDateString(lang) })}</Text>
          </View>
        ) : <Text style={[{ color: c.text }, align]}>{t('owAnnNone')}</Text>}
        <Field value={ar} onChangeText={setAr} placeholder={t('owAnnAr')} multiline maxLength={400} style={{ minHeight: 70, textAlign: 'right' }} />
        <Field value={en} onChangeText={setEn} placeholder={t('owAnnEn')} multiline maxLength={400} style={{ minHeight: 70, textAlign: 'left' }} />
        <Text style={[{ color: c.muted, fontWeight: '700' }, align]}>{t('owAnnDays')}</Text>
        <Field value={days} onChangeText={setDays} keyboardType="number-pad" maxLength={2} />
        <Button title={t('owAnnPublish')} icon="send" onPress={() => void publish()} disabled={busy || (!en.trim() && !ar.trim())} />
        {o.announcement ? <Button small kind="ghost" title={t('owAnnClear')} onPress={() => void run(() => setAnnouncement({ clear: true }))} disabled={busy} /> : null}
      </View>

      <SectionTitle>{t('owLimits')}</SectionTitle>
      <View style={{ gap: 8 }}>
        <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 20 }, align]}>{t('owLimitsHelp')}</Text>
        {LIMITS.map(([k, label]) => (
          <View key={k} style={{ gap: 4 }}>
            <Text style={[{ color: c.text, fontSize: 14 }, align]}>{t(label)}</Text>
            <Field value={form[k]} onChangeText={(v) => setForm((f) => ({ ...f, [k]: v }))} keyboardType="number-pad" maxLength={5} accessibilityLabel={t(label)} />
          </View>
        ))}
        <Button title={t('save')} onPress={() => void saveLimits()} disabled={busy} />
      </View>

      <SectionTitle>{t('owRepair')}</SectionTitle>
      <Button small kind="soft" title={t('owRecount')} icon="sync" disabled={busy} onPress={() => void run(async () => {
        const r = await ownerRecount();
        Alert.alert(t('owRepair'), t('owRecounted', { fixed: r.fixed, churches: r.churches }));
      })} />
    </Page>
  );
}
