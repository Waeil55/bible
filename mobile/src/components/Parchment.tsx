// The paper behind the reader in the classic theme: the picture in assets/background.png (copied to assets/images, where
// the app's bundler reaches it). Its foot is burnt nearly black, and under the floating tab bar that would read as a dark
// band. So the sheet runs 8% below the screen: what shows ends in the same warm tan as its top (PARCHMENT.edge).
import { Image, StyleSheet, View } from 'react-native';

export function Parchment() {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.clip]}>
      <Image source={require('../../assets/images/parchment.png')} resizeMode="cover" style={styles.sheet} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  sheet: { position: 'absolute', top: 0, left: 0, width: '100%', height: '108.7%' },
});
