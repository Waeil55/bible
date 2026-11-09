// A new post for the church (Task1 §16–§18): text, up to 6 photos, a YouTube link (a video or a Short), a Bible verse,
// as a post, an announcement or a 24-hour story, for everyone, the members or the teachers. Pastors and teachers both
// announce: an announcement reaches the notifications and phones of this church's people only (functions/social.js,
// a number a day). Only the pastor publishes photos to everyone (D1); the server checks all of this again.
import { Text } from '@/components/ScaledText';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Button, ErrorView, Field, Loading, Segmented, SectionTitle, wide } from '@/components/ui';
import { getChurch, myMembership, publish, youtubeId, type Church, type Membership, type PostKind, type Visibility } from '@/lib/church';
import { useLang, useT, useTheme } from '@/lib/hooks';

export default function ComposeScreen() {
  const { churchId } = useLocalSearchParams<{ churchId: string }>();
  const c = useTheme();
  const t = useT();
  const rtl = useLang() === 'ar';
  const [church, setChurch] = useState<Church | null>(null);
  const [m, setM] = useState<Membership | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [kind, setKind] = useState<PostKind>('post');
  const [visibility, setVisibility] = useState<Visibility>('members');
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [yt, setYt] = useState('');
  const [ref, setRef] = useState('');
  const [verse, setVerse] = useState('');
  const [progress, setProgress] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getChurch(String(churchId)), myMembership(String(churchId))]).then(
      ([ch, mm]) => { setChurch(ch?.data ?? null); setM(mm); },
      (e: Error) => setError(e),
    );
  }, [churchId]);

  if (error) return <ErrorView error={error} />;
  if (!church) return <Loading />;
  const pastor = m?.status === 'active' && m.role === 'pastor';
  if (!m || m.status !== 'active' || m.role === 'member') return <ErrorView error={new Error(t('chPostersOnly'))} />;

  // A teacher's photos stay inside the church (members or teachers), whatever is chosen.
  const vis: Visibility = photos.length && !pastor && visibility === 'public' ? 'members' : visibility;
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 6 - photos.length, quality: 1, exif: false });
    if (!r.canceled) setPhotos((p) => [...p, ...r.assets.map((a) => a.uri)].slice(0, 6));
  };
  const submit = async () => {
    if (!text.trim() && !photos.length && !yt.trim()) return;
    if (yt.trim() && !youtubeId(yt)) return Alert.alert(t('chNew'), t('chNotOnYouTube'));
    setProgress(t('chPublishing', { d: 0, n: photos.length }));
    try {
      const id = await publish(
        { churchId: String(churchId), churchName: church.name, role: m.role, kind, visibility: vis, text, photos, youtube: yt.trim() || undefined, verse: ref.trim() && verse.trim() ? { ref: ref.trim(), text: verse.trim() } : null },
        (d, n) => setProgress(t('chPublishing', { d, n })),
      );
      router.replace({ pathname: '/post/[id]', params: { id: id } });
    } catch (e) {
      setProgress(null);
      Alert.alert(t('chNew'), e instanceof Error ? e.message : String(e));
    }
  };

  const kinds = [{ value: 'post' as PostKind, label: t('chPost') }, { value: 'announcement' as PostKind, label: t('chAnnouncement') }, { value: 'story' as PostKind, label: t('chStory') }];
  const levels = [
    ...(pastor || !photos.length ? [{ value: 'public' as Visibility, label: t('chVisPublic') }] : []),
    { value: 'members' as Visibility, label: t('chVisMembers') }, { value: 'teachers' as Visibility, label: t('chVisTeachers') },
  ];
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.pad, wide]} keyboardShouldPersistTaps="handled">
        <Text style={{ color: c.muted, textAlign: rtl ? 'right' : 'left' }}>{church.name}</Text>
        <SectionTitle>{t('chKind')}</SectionTitle>
        <Segmented value={kind} onChange={setKind} options={kinds} />
        {kind === 'announcement' ? <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19, textAlign: rtl ? 'right' : 'left' }}>{t('chAnnounceNote')}</Text> : null}
        <SectionTitle>{t('chWho')}</SectionTitle>
        <Segmented value={vis} onChange={setVisibility} options={levels} />
        <Field value={text} onChangeText={setText} placeholder={t('chWrite')} multiline maxLength={5000} style={{ minHeight: 130, textAlignVertical: 'top' }} />

        <View style={[styles.photos, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          {photos.map((u, i) => (
            <Pressable key={u} onPress={() => setPhotos((p) => p.filter((_, j) => j !== i))} accessibilityLabel={t('delete')}>
              <Image source={{ uri: u }} style={styles.thumb} />
              <View style={styles.x}><Icon name="close" color="#fff" size={12} /></View>
            </Pressable>
          ))}
          {photos.length < 6 ? (
            <Pressable onPress={() => void pick()} style={[styles.thumb, styles.add, { borderColor: c.border, backgroundColor: c.card }]} accessibilityRole="button" accessibilityLabel={t('chAddPhotos')}>
              <Icon name="photo" color={c.tint} size={24} />
            </Pressable>
          ) : null}
        </View>
        {photos.length ? <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19, textAlign: rtl ? 'right' : 'left' }}>{t('chPhotosNote')}</Text> : null}

        <Field value={yt} onChangeText={setYt} placeholder={t('chYoutube')} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Field value={ref} onChangeText={setRef} placeholder={t('chVerseRef')} maxLength={60} />
        {ref.trim() ? <Field value={verse} onChangeText={setVerse} placeholder={t('chVerseText')} multiline maxLength={1500} /> : null}

        {progress ? (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <ActivityIndicator color={c.tint} />
            <Text style={{ color: c.muted }}>{progress}</Text>
          </View>
        ) : (
          <Button title={t('chPublish')} icon="send" onPress={() => void submit()} disabled={!text.trim() && !photos.length && !yt.trim()} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 16, gap: 12, paddingBottom: 48 },
  photos: { flexWrap: 'wrap', gap: 8 },
  thumb: { width: 76, height: 76, borderRadius: 12 },
  add: { borderWidth: 1, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  x: { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 10, padding: 3 },
});
