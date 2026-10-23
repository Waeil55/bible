import { voiceScore } from '@/lib/voices';

const v = (identifier: string, name: string, quality = 'Default') => ({ identifier, name, quality });

describe('the most natural voice', () => {
  test("Apple's Premium voices first, then Enhanced, then the plain ones; toy voices never", () => {
    const premium = voiceScore(v('com.apple.voice.premium.en-US.Zoe', 'Zoe (Premium)', 'Enhanced'));
    const enhanced = voiceScore(v('com.apple.voice.enhanced.en-US.Evan', 'Evan (Enhanced)', 'Enhanced'));
    const compact = voiceScore(v('com.apple.voice.compact.en-US.Samantha', 'Samantha'));
    const toy = voiceScore(v('com.apple.speech.synthesis.voice.Zarvox', 'Zarvox'));
    expect(premium).toBeGreaterThan(enhanced);
    expect(enhanced).toBeGreaterThan(compact);
    expect(compact).toBeGreaterThan(toy);
  });

  test("Google's network voices before its local ones, and a man's voice where the quality is the same", () => {
    expect(voiceScore(v('ar-xa-x-arz-network', 'ar-xa-x-arz-network', 'Enhanced'))).toBeGreaterThan(voiceScore(v('ar-xa-x-arz-local', 'ar-xa-x-arz-local')));
    expect(voiceScore(v('com.apple.voice.enhanced.ar-001.Majed', 'Majed (Enhanced)', 'Enhanced'))).toBeGreaterThan(voiceScore(v('com.apple.voice.enhanced.ar-001.Laila', 'Laila (Enhanced)', 'Enhanced')));
  });
});
