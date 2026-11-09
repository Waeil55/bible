import { Text } from '@/components/ScaledText';
import { View } from 'react-native';

import { useTheme } from '../lib/hooks';

/** The reader's initials in a circle (or a cross for a guest). */
export function Avatar({ name, size = 56 }: { name: string; size?: number }) {
  const c = useTheme();
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.tint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c.dark ? '#18130e' : '#fff', fontSize: size * 0.38, fontWeight: '800' }}>{initials || '✝'}</Text>
    </View>
  );
}
