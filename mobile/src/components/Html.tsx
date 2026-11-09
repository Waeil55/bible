// Renders the small HTML the explanations, the Agpeya, the library and the dictionary use
// (<h3>, <p>, <b>, <br>, <sup>, <a data-v> verse links, <a data-e> dictionary links)
// as native text, in the right direction for Arabic or English.
import { Text } from '@/components/ScaledText';
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../lib/hooks';
import { useApp } from '../lib/store';
import { lookFont, useReadingLook } from './Reading';

type Inline = { text: string; bold?: boolean; sup?: boolean; ref?: string; entry?: string };
type Block = { kind: 'h' | 'p'; parts: Inline[] };

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export const decode = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : all;
    }
    return ENT[e.toLowerCase()] ?? all;
  });

export function parseHtml(html: string): Block[] {
  const blocks: Block[] = [];
  const re = /<(h[1-6]|p)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  let last = 0;
  const pushLoose = (chunk: string) => {
    const txt = chunk.replace(/<[^>]+>/g, '').trim();
    if (txt) blocks.push({ kind: 'p', parts: inline(chunk) });
  };
  while ((m = re.exec(html))) {
    if (m.index > last) pushLoose(html.slice(last, m.index));
    const parts = inline(m[2]);
    if (parts.some((p) => p.text.trim())) blocks.push({ kind: m[1].toLowerCase() === 'p' ? 'p' : 'h', parts });
    last = m.index + m[0].length;
  }
  if (last < html.length) pushLoose(html.slice(last));
  return blocks;
}

function inline(s: string): Inline[] {
  const out: Inline[] = [];
  let bold = 0;
  let sup = 0;
  let ref: string | undefined;
  let entry: string | undefined;
  const tokens = s.split(/(<[^>]+>)/);
  for (const tok of tokens) {
    if (!tok) continue;
    if (tok.startsWith('<')) {
      const tag = tok.toLowerCase();
      if (/^<(b|strong)\b/.test(tag)) bold++;
      else if (/^<\/(b|strong)>/.test(tag)) bold = Math.max(0, bold - 1);
      else if (/^<sup\b/.test(tag)) sup++;
      else if (/^<\/sup>/.test(tag)) sup = Math.max(0, sup - 1);
      else if (/^<a\b/.test(tag)) {
        ref = (/data-v="([^"]+)"/.exec(tok) || [])[1];
        entry = (/data-e="([^"]+)"/.exec(tok) || [])[1];
      } else if (/^<\/a>/.test(tag)) ref = entry = undefined;
      else if (/^<br\s*\/?>/.test(tag)) out.push({ text: '\n' });
      continue;
    }
    const text = decode(tok).replace(/\s+/g, ' ');
    if (text) out.push({ text, bold: bold > 0, sup: sup > 0, ref, entry });
  }
  if (out.length) {
    out[0] = { ...out[0], text: out[0].text.replace(/^\s+/, '') };
    const l = out.length - 1;
    out[l] = { ...out[l], text: out[l].text.replace(/\s+$/, '') };
  }
  return out;
}

const isArabic = (s: string) => /[؀-ۿ]/.test(s.slice(0, 200));

export const Html = memo(function Html({ html, onRef, onEntry, size = 17, onHeading }: { html: string; onRef?: (ref: string) => void; onEntry?: (id: string) => void; size?: number; onHeading?: (n: number, y: number) => void }) {
  const c = useTheme();
  // on a reading page: its font and line spacing too
  const look = useReadingLook();
  const scale = useApp((s) => s.prefs.fontScale);
  const blocks = useMemo(() => parseHtml(html), [html]);
  const rtl = useMemo(() => isArabic(html.replace(/<[^>]+>/g, '')), [html]);
  const fs = size * scale;
  const align = rtl ? 'right' : 'left';
  const fontFamily = look ? lookFont(look, rtl, 'prose') : undefined;
  const spacing = look ? look.spacing : 1;
  const headingIndex = useMemo(() => {
    let n = -1;
    return blocks.map((b) => (b.kind === 'h' ? ++n : -1));
  }, [blocks]);
  return (
    <View>
      {blocks.map((b, i) => (
        <Text
          key={i}
          selectable
          onLayout={onHeading && headingIndex[i] >= 0 ? (e) => onHeading(headingIndex[i], e.nativeEvent.layout.y) : undefined}
          style={[
            b.kind === 'h' ? styles.h : styles.p,
            { color: b.kind === 'h' ? c.tint : c.text, fontSize: b.kind === 'h' ? fs * 1.08 : fs, lineHeight: (b.kind === 'h' ? fs * 1.08 : fs) * (rtl ? 1.85 : 1.6) * spacing, textAlign: align, writingDirection: rtl ? 'rtl' : 'ltr', fontFamily },
          ]}>
          {b.parts.map((p, j) =>
            (p.ref && onRef) || (p.entry && onEntry) ? (
              <Text key={j} style={{ color: c.tint, textDecorationLine: 'underline' }} onPress={() => (p.ref && onRef ? onRef(p.ref) : onEntry?.(p.entry as string))}>
                {p.text}
              </Text>
            ) : (
              <Text key={j} style={[p.bold && styles.b, p.sup && { fontSize: fs * 0.62, color: c.verseNum }]}>
                {p.text}
              </Text>
            ),
          )}
        </Text>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  h: { fontWeight: '700', marginTop: 18, marginBottom: 6 },
  p: { marginBottom: 10 },
  b: { fontWeight: '700' },
});
