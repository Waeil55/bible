import { decode, parseHtml } from '@/components/Html';

describe('the explanations HTML', () => {
  test('headings and paragraphs become blocks, with bold and verse numbers kept', () => {
    const blocks = parseHtml('<h3>The Vine</h3><p><b>1</b> I am the <sup>2</sup>true vine</p>');
    expect(blocks.map((b) => b.kind)).toEqual(['h', 'p']);
    expect(blocks[1].parts).toEqual([
      { text: '1', bold: true, sup: false, ref: undefined, entry: undefined },
      { text: ' I am the ', bold: false, sup: false, ref: undefined, entry: undefined },
      { text: '2', bold: false, sup: true, ref: undefined, entry: undefined },
      { text: 'true vine', bold: false, sup: false, ref: undefined, entry: undefined },
    ]);
  });

  test('verse links and dictionary links carry their targets', () => {
    const [p] = parseHtml('<p>See <a data-v="John.15.1">John 15:1</a> and <a data-e="A_032">آبا</a>.</p>');
    expect(p.parts.find((x) => x.text === 'John 15:1')?.ref).toBe('John.15.1');
    expect(p.parts.find((x) => x.text === 'آبا')?.entry).toBe('A_032');
  });

  test('text outside any paragraph is kept, and empty paragraphs are dropped', () => {
    const blocks = parseHtml('loose words<p>  </p><p>kept</p>');
    expect(blocks).toHaveLength(2);
  });

  test('entities are decoded, unknown ones left as they are', () => {
    expect(decode('&laquo;Amen&raquo; &amp; &#1575;&#x644; &nope;')).toBe('«Amen» & ال &nope;');
  });

  test('script-like markup never survives as text', () => {
    const [p] = parseHtml('<p>safe<script>alert(1)</script></p>');
    expect(p.parts.map((x) => x.text).join('')).not.toMatch(/<|>/);
  });
});
