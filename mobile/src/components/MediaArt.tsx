// The picture of an album (or of whatever plays): a liturgical colour of its own (the same every time for the same
// album) with an icon.
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from './Icon';

const COLOURS: [string, string][] = [
  ['#7a2e12', '#c26a2c'], // church red
  ['#2b1d0e', '#8a6a3a'], // wood and gold
  ['#1f3a5f', '#4f7cac'], // Theotokos blue
  ['#3b2a59', '#8d6cb8'], // fasting purple
  ['#1e4d3b', '#5a9b75'], // palm green
  ['#5a1e1e', '#b8892b'], // crimson and gold
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

// what the player holds besides albums (lib/player.ts names them so): a Bible chapter, an Agpeya hour, a text read aloud
const KINDS: [string, IconName, number][] = [
  ['bible:', 'book', 5],
  ['agpeya:', 'pray', 1],
  ['speech:', 'volume', 2],
];

export function MediaArt({ id, cat, size, radius = 16 }: { id: string; cat?: string; size: number; radius?: number }) {
  const kind = KINDS.find(([p]) => id.startsWith(p));
  const [a, b] = COLOURS[kind ? kind[2] : hash(id) % COLOURS.length];
  const icon: IconName = kind ? kind[1] : cat === 'sermons' ? 'waveform' : 'music';
  return (
    <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden' }}>
      <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={styles.center}>
        <Icon name={icon} color="rgba(255,255,255,0.92)" size={Math.round(size * 0.38)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ center: { flex: 1, alignItems: 'center', justifyContent: 'center' } });
