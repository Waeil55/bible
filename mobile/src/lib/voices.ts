// The most natural voice this phone has for a language, for reading aloud (lib/readAloud.ts): Apple's Premium voices,
// then its Enhanced ones (iPhone and iPad: Settings › Accessibility › Spoken Content › Voices adds them), Google's
// network voices on Android, and a man's voice where there is a choice. Undefined: the system's default voice.
import * as Speech from 'expo-speech';

import type { Lang } from './types';

// men's voices the phones ship (by name or Google's voice codes)
const MEN = /\b(aaron|arthur|daniel|evan|fred|gordon|jamie|lee|majed|maged|nathan|oliver|reed|rishi|tom|tarik|tariq|x-iom|x-iol|x-tpd|x-arz|x-ard)\b/i;

/** How natural a voice sounds, as far as the phone says (higher is better). */
export function voiceScore(v: { identifier: string; name: string; quality?: string }): number {
  const id = `${v.identifier} ${v.name}`.toLowerCase();
  let s = 0;
  if (id.includes('premium')) s += 6;
  if (v.quality === 'Enhanced' || id.includes('enhanced')) s += 4;
  if (id.includes('network')) s += 4; // Google's voices made on its servers
  if (id.includes('neural')) s += 4;
  if (id.includes('compact')) s -= 2;
  if (id.includes('eloquence') || /novelty|bells|bubbles|cellos|whisper|zarvox|trinoids|superstar|organ|jester|bahh|boing|albert|bad news|good news|wobble/.test(id)) s -= 20; // the toy voices
  if (MEN.test(id)) s += 1;
  return s;
}

const chosen: Partial<Record<Lang, Promise<string | undefined>>> = {};
export function bestVoice(lang: Lang): Promise<string | undefined> {
  chosen[lang] =
    chosen[lang] ||
    Speech.getAvailableVoicesAsync()
      .then((all) => {
        const mine = all.filter((v) => v.language && v.language.toLowerCase().startsWith(lang));
        // English: the American and British voices before others
        const local = (v: { language: string }) => (lang === 'en' && /^en[-_](us|gb)/i.test(v.language) ? 0.5 : 0);
        const best = mine.sort((a, b) => voiceScore(b) + local(b) - (voiceScore(a) + local(a)))[0];
        return best ? best.identifier : undefined;
      })
      .catch(() => undefined);
  return chosen[lang]!;
}
