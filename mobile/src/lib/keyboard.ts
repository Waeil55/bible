// How much of a view the on-screen keyboard covers, so a text box at the bottom of that view can sit just above the
// keyboard. Measured against where the view really is on the screen, so it is right in a tab (above the tab bar), in
// a sheet that does not reach the top of the screen (the helper over a page on iPhone and iPad), and on Android
// whether the window shrinks for the keyboard or not (edge to edge).
import { useEffect, useRef, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform, type KeyboardEvent, type View } from 'react-native';

/** Whether the on-screen keyboard is up (the floating tab bar steps aside for it). */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const subs = [Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setShown(true)), Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setShown(false))];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return shown;
}

export function useKeyboardCover() {
  const ref = useRef<View>(null);
  const [cover, setCover] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    // moving with the keyboard on iPhone (Android moves the window itself)
    const animate = (e?: KeyboardEvent) => {
      if (ios && e && e.duration) LayoutAnimation.configureNext({ duration: e.duration, update: { duration: e.duration, type: LayoutAnimation.Types.keyboard } });
    };
    const onFrame = (e: KeyboardEvent) => {
      const top = e.endCoordinates.screenY;
      const view = ref.current;
      if (!view) return;
      view.measureInWindow((_x, y, _w, h) => {
        animate(e);
        setCover(Math.max(0, Math.round(y + h - top)));
      });
    };
    const onHide = (e: KeyboardEvent) => {
      animate(e);
      setCover(0);
    };
    const subs = [Keyboard.addListener(ios ? 'keyboardWillChangeFrame' : 'keyboardDidShow', onFrame), Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', onHide)];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return { ref, cover };
}
