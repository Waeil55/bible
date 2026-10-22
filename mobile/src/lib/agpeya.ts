// The Agpeya's hours and the one for the present time (Prime from 6, Terce from 9, Sext from 12, None from 15,
// Vespers from 17, Compline from 18, the Veil from 21, Midnight until 6).
export const HOUR_TIME: Record<string, [number, number]> = { prime: [6, 9], terce: [9, 12], sext: [12, 15], none: [15, 17], vespers: [17, 18], compline: [18, 21], veil: [21, 24], midnight: [0, 6] };

export function hourAt(d = new Date()): string {
  const h = d.getHours();
  return Object.keys(HOUR_TIME).find((k) => h >= HOUR_TIME[k][0] && h < HOUR_TIME[k][1]) || 'prime';
}
