// The owner's numbers (config/platform: invitations, comments, class codes, stories) and the announcement to everyone.
import { Text } from '@/components/ScaledText';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';

import { useRun } from '@/components/church/owner';
import { Button, ErrorView, Field, Page, SectionTitle, Segmented } from '@/components/ui';
import { getGlobalAIConfig, getServiceKeys, ownerOverview, ownerRecount, platformConfig, setAnnouncement, setGlobalAIConfig, setPlatformConfig, setServiceKey, type GlobalAIProvider, type Overview, type ServiceKeys, type ServiceName } from '@/lib/church';
import { useLang, useT, useTheme } from '@/lib/hooks';
import type { StringKey } from '@/lib/i18n';

// the outside services whose keys the owner sets here (firebase/functions/src/service-keys.js)
const SERVICES: [ServiceName, StringKey, StringKey][] = [
  ['youtube', 'owKeyYoutube', 'owKeyYoutubeHelp'],
  ['horde', 'owKeyHorde', 'owKeyHordeHelp'],
];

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
  const [aiProvider, setAiProvider] = useState<GlobalAIProvider>('builtin');
  const [savedAIProvider, setSavedAIProvider] = useState<GlobalAIProvider>('builtin');
  const [aiKey, setAiKey] = useState('');
  const [aiConfigured, setAiConfigured] = useState(false);
  const [keys, setKeys] = useState<ServiceKeys | null>(null);
  const [keyInput, setKeyInput] = useState<Record<string, string>>({});
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((x) => x + 1), []);
  const { busy, run } = useRun(t('owSettings'), reload);

  useEffect(() => {
    let live = true;
    // the keys are asked apart: an older server without them must not stop the rest of the page
    getServiceKeys().then((k) => live && setKeys(k), () => live && setKeys(null));
    Promise.all([ownerOverview(), platformConfig(), getGlobalAIConfig()]).then(
      ([overview, cfg, ai]) => {
        if (!live) return;
        // The defaults, then what the owner has set (the overview's copy can be a minute old).
        const now = { ...overview.config, ...cfg };
        setO(overview);
        setSaved(now);
        setForm(Object.fromEntries(LIMITS.map(([k]) => [k, String(now[k] ?? '')])));
        setAiProvider(ai.provider);
        setSavedAIProvider(ai.provider);
        setAiConfigured(ai.configured);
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
  const saveAI = () => run(async () => {
    const savedAI = await setGlobalAIConfig(aiProvider, aiKey);
    setSavedAIProvider(savedAI.provider);
    setAiConfigured(savedAI.configured);
    setAiKey('');
  }, t('owAISaved'));

  const saveKey = (name: ServiceName, remove = false) => run(async () => {
    setKeys(await setServiceKey(name, remove ? '' : (keyInput[name] || '').trim()));
    setKeyInput((k) => ({ ...k, [name]: '' }));
  }, remove ? t('owKeyRemoved') : t('owKeySaved'));

  return (
    <Page>
      {keys ? (
        <>
          <SectionTitle>{t('owKeys')}</SectionTitle>
          <View style={{ gap: 12, marginBottom: 14 }}>
            <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 20 }, align]}>{t('owKeysHelp')}</Text>
            {SERVICES.map(([name, label, help]) => {
              const k = keys[name];
              const typed = (keyInput[name] || '').trim();
              return (
                <View key={name} style={{ gap: 6, backgroundColor: c.chip, borderRadius: 12, padding: 12 }}>
                  <Text style={[{ color: c.text, fontWeight: '700', fontSize: 15 }, align]}>{t(label)}</Text>
                  <Text style={[{ color: k?.configured ? c.tint : c.muted, fontSize: 13 }, align]}>
                    {!k?.configured ? t('owKeyNone') : k.source === 'console' ? t('owKeySet', { hint: k.hint }) : t('owKeyServer', { hint: k.hint })}
                  </Text>
                  <Text style={[{ color: c.muted, fontSize: 12.5, lineHeight: 18 }, align]}>{t(help)}</Text>
                  <Field value={keyInput[name] || ''} onChangeText={(v) => setKeyInput((x) => ({ ...x, [name]: v }))} placeholder={t('owKeyPaste')} autoCapitalize="none" autoCorrect={false} secureTextEntry accessibilityLabel={t(label)} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button small title={t('save')} onPress={() => void saveKey(name)} disabled={busy || !typed} />
                    {k?.source === 'console' ? <Button small kind="ghost" title={t('owKeyRemove')} onPress={() => void saveKey(name, true)} disabled={busy} /> : null}
                  </View>
                </View>
              );
            })}
          </View>
        </>
      ) : null}

      <SectionTitle>{t('owAIConfig')}</SectionTitle>
      <View style={{ gap: 10, marginBottom: 14 }}>
        <Text style={[{ color: c.muted, fontSize: 13.5, lineHeight: 20 }, align]}>{t('owAIConfigHelp')}</Text>
        <Segmented value={aiProvider} onChange={setAiProvider} options={[
          { value: 'builtin', label: t('owAIBuiltin') },
          { value: 'gemini', label: 'Gemini' },
          { value: 'openai', label: 'OpenAI' },
          { value: 'anthropic', label: 'Anthropic' },
        ]} />
        {aiProvider !== 'builtin' ? (
          <>
            <Field value={aiKey} onChangeText={setAiKey} placeholder={aiConfigured && aiProvider === savedAIProvider ? t('owAIKeySaved') : t('owAIKey')} autoCapitalize="none" autoCorrect={false} secureTextEntry />
            <Text style={[{ color: c.muted, fontSize: 13 }, align]}>{aiConfigured && aiProvider === savedAIProvider ? t('owAIConfigured') : t('owAINotConfigured')}</Text>
          </>
        ) : null}
        <Button title={t('save')} onPress={() => void saveAI()} disabled={busy || (aiProvider !== 'builtin' && !aiKey.trim() && !(aiConfigured && aiProvider === savedAIProvider))} />
      </View>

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
