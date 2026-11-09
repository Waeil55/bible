import { createContext, forwardRef, useContext } from 'react';
import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, type TextInputProps, type TextProps, type TextStyle } from 'react-native';

import { useApp } from '@/lib/store';

const NestedText = createContext(false);

function scaledStyle(style: TextProps['style'], scale: number, nested: boolean) {
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  const fontSize = flat?.fontSize;
  const lineHeight = flat?.lineHeight;
  return [
    style,
    fontSize != null ? { fontSize: fontSize * scale } : nested ? null : { fontSize: 16 * scale },
    lineHeight != null ? { lineHeight: lineHeight * scale } : null,
  ];
}

export const Text = forwardRef<NativeText, TextProps>(function ScaledText({ style, ...props }, ref) {
  const scale = useApp((s) => Math.min(1.5, Math.max(0.9, s.prefs.uiFontScale || 1.15)));
  const nested = useContext(NestedText);
  return (
    <NestedText.Provider value>
      <NativeText ref={ref} {...props} style={scaledStyle(style, scale, nested)} />
    </NestedText.Provider>
  );
});

export const TextInput = forwardRef<NativeTextInput, TextInputProps>(function ScaledTextInput({ style, ...props }, ref) {
  const scale = useApp((s) => Math.min(1.5, Math.max(0.9, s.prefs.uiFontScale || 1.15)));
  return <NativeTextInput ref={ref} {...props} style={scaledStyle(style, scale, false)} />;
});
