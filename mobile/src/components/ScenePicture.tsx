// Christian pictures drawn in the app, to go behind shared verses: a cross on a hill at sunrise, still waters, the
// star of Bethlehem, candles, a Coptic church, a stained-glass window, an open Bible in light, a vine, a wheat field
// and rays of light with a dove's wings. Each number gives one picture (its scene and colours), so "New picture"
// draws another and the same number always draws the same one. No connection needed.
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';

export const SCENES = 10;
const W = 360;
const H = 450;

// a repeatable sequence of numbers from 0 to 1 for one picture
function seq(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];

// skies: top, middle, horizon
const DAWN = [
  ['#2b1a4a', '#c0587a', '#ffc27a'],
  ['#1d2b55', '#7b6aa8', '#ffd9a0'],
  ['#14324a', '#4f8fb0', '#ffe2b0'],
  ['#3a1c12', '#b5532a', '#ffcf7a'],
  ['#0f2238', '#3d6e8f', '#f7c98b'],
] as const;
const NIGHT = [
  ['#05081a', '#121a3c', '#2a2f5a'],
  ['#0b0612', '#1d1236', '#3b2450'],
  ['#020b14', '#0c2540', '#173a5c'],
] as const;

/** A Coptic cross (arms ending in three points), centred on (x, y), arms `s` long. */
function copticCross(x: number, y: number, s: number, fill: string) {
  const w = s * 0.32;
  const arm = (rot: number) => (
    <G key={rot} transform={`rotate(${rot} ${x} ${y})`}>
      <Rect x={x - w / 2} y={y - s} width={w} height={s} fill={fill} />
      <Circle cx={x} cy={y - s - w * 0.35} r={w * 0.42} fill={fill} />
      <Circle cx={x - w * 0.55} cy={y - s + w * 0.05} r={w * 0.32} fill={fill} />
      <Circle cx={x + w * 0.55} cy={y - s + w * 0.05} r={w * 0.32} fill={fill} />
    </G>
  );
  return <G>{[0, 90, 180, 270].map(arm)}<Rect x={x - w / 2} y={y - w / 2} width={w} height={w} fill={fill} /></G>;
}
/** A plain Latin cross standing on (x, y), `h` tall. */
function latinCross(x: number, y: number, h: number, fill: string) {
  const w = h * 0.09;
  return (
    <G>
      <Rect x={x - w / 2} y={y - h} width={w} height={h} fill={fill} />
      <Rect x={x - h * 0.3} y={y - h * 0.74} width={h * 0.6} height={w} fill={fill} />
    </G>
  );
}
/** A hill: a smooth curve across the picture from y0 (left) to y1 (right) peaking at (px, py). */
const hill = (y0: number, px: number, py: number, y1: number) => `M0,${H} L0,${y0} C${px * 0.5},${y0} ${px * 0.6},${py} ${px},${py} C${px + (W - px) * 0.4},${py} ${px + (W - px) * 0.5},${y1} ${W},${y1} L${W},${H} Z`;
/** Rays from (x, y) spreading over `spread` degrees around `dir`. */
function rays(x: number, y: number, n: number, len: number, dir: number, spread: number, color: string, opacity: number) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = ((dir - spread / 2 + (spread * (i + 0.5)) / n) * Math.PI) / 180;
    const a1 = a - 0.035;
    const a2 = a + 0.035;
    out.push(<Polygon key={i} points={`${x},${y} ${x + Math.cos(a1) * len},${y + Math.sin(a1) * len} ${x + Math.cos(a2) * len},${y + Math.sin(a2) * len}`} fill={color} opacity={opacity} />);
  }
  return out;
}
function stars(r: () => number, n: number, maxY: number) {
  return Array.from({ length: n }, (_, i) => <Circle key={i} cx={r() * W} cy={r() * maxY} r={0.5 + r() * 1.3} fill="#fffbe8" opacity={0.4 + r() * 0.6} />);
}

function Sky({ id, c }: { id: string; c: readonly string[] }) {
  return (
    <>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c[0]} />
          <Stop offset="0.55" stopColor={c[1]} />
          <Stop offset="1" stopColor={c[2]} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill={`url(#${id})`} />
    </>
  );
}
function Glow({ id, x, y, r, color }: { id: string; x: number; y: number; r: number; color: string }) {
  return (
    <>
      <Defs>
        <RadialGradient id={id} cx={x} cy={y} r={r} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={color} stopOpacity={0.95} />
          <Stop offset="0.35" stopColor={color} stopOpacity={0.45} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={x} cy={y} r={r} fill={`url(#${id})`} />
    </>
  );
}

function scene(n: number) {
  const r = seq(n + 1);
  const kind = n % SCENES;
  const sky = pick(r, DAWN);
  switch (kind) {
    case 0: {
      // a cross on a hill at sunrise
      const sx = 120 + r() * 120;
      return (
        <>
          <Sky id="s0" c={sky} />
          <Glow id="g0" x={sx} y={300} r={220} color="#fff1c4" />
          {rays(sx, 300, 16, 420, -90, 170, '#fff6d8', 0.12)}
          <Path d={hill(330, 90, 300, 320)} fill="#2a1d2f" opacity={0.55} />
          <Path d={hill(380, 230, 315, 350)} fill="#1c1420" />
          {latinCross(230, 318, 120, '#120c10')}
        </>
      );
    }
    case 1: {
      // still waters at sunrise (Psalm 23)
      const sy = 250;
      return (
        <>
          <Sky id="s1" c={sky} />
          <Glow id="g1" x={180} y={sy} r={170} color="#fff0c0" />
          <Circle cx={180} cy={sy} r={26} fill="#fff6dc" />
          <Rect x={0} y={sy + 12} width={W} height={H - sy} fill={sky[1]} opacity={0.9} />
          {Array.from({ length: 12 }, (_, i) => (
            <Rect key={i} x={180 - (60 - i * 4) - r() * 10} y={sy + 22 + i * 13} width={(60 - i * 4) * 2 + r() * 20} height={3} rx={1.5} fill="#fff1c8" opacity={0.65 - i * 0.045} />
          ))}
          <Path d={`M0,${sy + 14} C80,${sy - 30} 120,${sy - 10} 150,${sy + 14} Z`} fill="#1f2a24" />
          <Path d={`M${W},${sy + 14} C300,${sy - 45} 250,${sy - 20} 210,${sy + 14} Z`} fill="#18221d" />
        </>
      );
    }
    case 2: {
      // the star of Bethlehem over the desert
      const night = pick(r, NIGHT);
      const x = 150 + r() * 60;
      return (
        <>
          <Sky id="s2" c={night} />
          {stars(r, 90, 300)}
          <Glow id="g2" x={x} y={110} r={120} color="#fff3c9" />
          {rays(x, 110, 4, 70, 0, 360, '#fffbe8', 0.9)}
          {rays(x, 110, 4, 34, 45, 360, '#fffbe8', 0.8)}
          <Circle cx={x} cy={110} r={6} fill="#ffffff" />
          <Path d={hill(380, 110, 345, 365)} fill="#2b1f2e" />
          <Path d={hill(415, 260, 380, 400)} fill="#1a121c" />
          {/* a little town under the star */}
          {[0, 1, 2, 3].map((i) => (
            <Rect key={i} x={x - 40 + i * 20} y={372 - (i % 2) * 8} width={16} height={20 + (i % 2) * 8} fill="#120c14" />
          ))}
          <Ellipse cx={x - 2} cy={366} rx={10} ry={9} fill="#120c14" />
        </>
      );
    }
    case 3: {
      // three candles
      const warm = pick(r, ['#2a160c', '#1e1008', '#24120f'] as const);
      return (
        <>
          <Rect x={0} y={0} width={W} height={H} fill={warm} />
          {[90, 180, 270].map((x, i) => {
            const h = 130 + i * 25 - (i === 2 ? 50 : 0);
            const top = 330 - h;
            return (
              <G key={x}>
                <Glow id={`g3${i}`} x={x} y={top - 22} r={90} color="#ffcf6b" />
                <Rect x={x - 17} y={top} width={34} height={h + 120} rx={4} fill="#f4e6c8" />
                <Rect x={x - 17} y={top} width={10} height={h + 120} fill="#ffffff" opacity={0.35} />
                <Path d={`M${x},${top - 46} C${x + 13},${top - 22} ${x + 9},${top - 6} ${x},${top - 4} C${x - 9},${top - 6} ${x - 13},${top - 22} ${x},${top - 46} Z`} fill="#ffd27a" />
                <Path d={`M${x},${top - 30} C${x + 6},${top - 18} ${x + 4},${top - 8} ${x},${top - 7} C${x - 4},${top - 8} ${x - 6},${top - 18} ${x},${top - 30} Z`} fill="#fff8e0" />
              </G>
            );
          })}
        </>
      );
    }
    case 4: {
      // a Coptic church at dusk
      const x = 180;
      return (
        <>
          <Sky id="s4" c={sky} />
          <Glow id="g4" x={90 + r() * 180} y={280} r={200} color="#ffe2a8" />
          <Path d={hill(360, 180, 340, 360)} fill="#1b1418" />
          <G fill="#140e12">
            <Rect x={x - 80} y={250} width={160} height={110} />
            <Rect x={x - 112} y={210} width={34} height={150} />
            <Rect x={x + 78} y={210} width={34} height={150} />
            <Ellipse cx={x} cy={252} rx={56} ry={50} />
            <Ellipse cx={x - 95} cy={212} rx={17} ry={22} />
            <Ellipse cx={x + 95} cy={212} rx={17} ry={22} />
          </G>
          {copticCross(x, 180, 16, '#140e12')}
          {copticCross(x - 95, 172, 9, '#140e12')}
          {copticCross(x + 95, 172, 9, '#140e12')}
          {[-45, -15, 15, 45].map((d) => (
            <Rect key={d} x={x + d - 6} y={300} width={12} height={22} rx={6} fill="#ffd27a" opacity={0.85} />
          ))}
        </>
      );
    }
    case 5: {
      // a stained-glass window with a Coptic cross
      const glass = ['#7a1f1f', '#1f3f7a', '#b98a1f', '#1f6a4f', '#5a2a7a', '#a8471f'];
      const cells = [];
      for (let y = 0; y < 9; y++)
        for (let x = 0; x < 7; x++) cells.push(<Rect key={`${x}.${y}`} x={x * 52 - 4} y={y * 52 - 6} width={50} height={50} fill={pick(r, glass)} opacity={0.75 + r() * 0.25} />);
      return (
        <>
          <Rect x={0} y={0} width={W} height={H} fill="#0d0a08" />
          {cells}
          <Glow id="g5" x={180} y={200} r={190} color="#fff0c8" />
          {copticCross(180, 200, 70, '#f6e7c1')}
        </>
      );
    }
    case 6: {
      // an open Bible in light
      return (
        <>
          <Sky id="s6" c={['#2a1608', '#5a3212', '#a8702a']} />
          <Glow id="g6" x={180} y={250} r={240} color="#ffe9b8" />
          {rays(180, 290, 22, 460, -90, 180, '#fff4d6', 0.1)}
          <Path d="M180,300 C140,285 90,282 55,292 L55,372 C95,362 140,365 180,380 Z" fill="#f7ecd4" />
          <Path d="M180,300 C220,285 270,282 305,292 L305,372 C265,362 220,365 180,380 Z" fill="#efe1c2" />
          <Path d="M180,300 L180,380" stroke="#b08a52" strokeWidth={2} />
          {[0, 1, 2, 3, 4].map((i) => (
            <G key={i}>
              <Rect x={72} y={304 + i * 12} width={88} height={2.5} fill="#c9b48c" />
              <Rect x={200} y={304 + i * 12} width={88} height={2.5} fill="#c9b48c" />
            </G>
          ))}
          <Path d="M48,378 C95,368 140,372 180,388 C220,372 265,368 312,378 L312,388 C265,380 220,384 180,398 C140,384 95,380 48,388 Z" fill="#5a2a12" />
        </>
      );
    }
    case 7: {
      // the true vine
      const green = pick(r, ['#16301c', '#1d2a14', '#122a24'] as const);
      const grapes = [];
      for (const [cx, cy] of [[110, 250], [250, 210], [190, 330]] as const)
        for (let row = 0; row < 5; row++) for (let i = 0; i <= 4 - row; i++) grapes.push(<Circle key={`${cx}.${row}.${i}`} cx={cx + (i - (4 - row) / 2) * 15} cy={cy + row * 14} r={8} fill={row % 2 ? '#5a2a6a' : '#6b3580'} />);
      return (
        <>
          <Rect x={0} y={0} width={W} height={H} fill={green} />
          <Glow id="g7" x={180} y={120} r={260} color="#f3d58a" />
          <Path d="M-10,180 C80,120 150,230 240,170 C300,130 330,160 380,140" stroke="#5a3a18" strokeWidth={8} fill="none" />
          <Path d="M-10,300 C70,260 140,320 220,290 C290,260 320,300 380,280" stroke="#5a3a18" strokeWidth={6} fill="none" />
          {[[60, 150], [170, 185], [300, 140], [90, 285], [270, 280]].map(([x, y], i) => (
            <Path key={i} d={`M${x},${y} c-18,-26 -46,-12 -40,10 c-14,8 -6,30 14,24 c10,16 34,6 26,-12 c18,-6 18,-28 0,-22 Z`} fill="#3f6b2a" opacity={0.95} />
          ))}
          {grapes}
        </>
      );
    }
    case 8: {
      // a wheat field
      const stalks = [];
      for (let i = 0; i < 46; i++) {
        const x = (i / 46) * W + r() * 8;
        const top = 250 + r() * 70;
        const lean = (r() - 0.5) * 18;
        stalks.push(
          <G key={i}>
            <Path d={`M${x},${H} Q${x + lean * 0.3},${(H + top) / 2} ${x + lean},${top}`} stroke="#8a6a2a" strokeWidth={2} fill="none" />
            {[0, 1, 2, 3, 4].map((k) => (
              <Ellipse key={k} cx={x + lean + (k % 2 ? 3 : -3)} cy={top + 6 + k * 7} rx={3} ry={6} fill="#e3b45a" transform={`rotate(${k % 2 ? 25 : -25} ${x + lean} ${top + 6 + k * 7})`} />
            ))}
          </G>,
        );
      }
      return (
        <>
          <Sky id="s8" c={sky} />
          <Glow id="g8" x={260} y={230} r={200} color="#fff0c0" />
          <Circle cx={260} cy={230} r={30} fill="#fff6dc" />
          <Rect x={0} y={300} width={W} height={150} fill="#a0782e" />
          {stalks}
        </>
      );
    }
    default: {
      // rays of light and a dove's wings
      return (
        <>
          <Sky id="s9" c={['#0e1a3a', '#2a4a8a', '#c9d8f0']} />
          {rays(180, 40, 18, 520, 90, 120, '#ffffff', 0.13)}
          <Glow id="g9" x={180} y={150} r={210} color="#ffffff" />
          <G fill="#ffffff">
            <Ellipse cx={180} cy={170} rx={20} ry={11} />
            <Circle cx={198} cy={164} r={8} />
            <Polygon points="205,163 214,166 205,168" fill="#e0b058" />
            <Path d="M172,166 C150,120 110,105 80,110 C110,122 135,140 160,172 Z" />
            <Path d="M186,166 C210,118 250,102 282,106 C252,120 226,140 200,172 Z" />
            <Path d="M162,172 L140,186 L166,180 Z" />
          </G>
          {stars(r, 25, 420)}
        </>
      );
    }
  }
}

/** One Christian picture, filling its box (shaped 4:5 like the share card). */
export function ScenePicture({ n }: { n: number }) {
  return (
    <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice">
      {scene(Math.abs(Math.floor(n)))}
    </Svg>
  );
}
