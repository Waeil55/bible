// The one player (lib/player.ts) with a pretend recording player: chapters that go on from one to the next in the same
// file, a chapter with no recording, a stall that is loaded again, a pause by the phone that is kept, a recording that
// never plays (Retry), verses, and a text read aloud sentence by sentence by the phone or a human voice.
import * as Speech from 'expo-speech';

import { getPlayer, next, pause, placeNow, playChapter, playText, playVerse, previous, resetPlayerForTests, retry, setSleep, stepVerse, toggle } from '@/lib/player';
import { chapterStep, groupEnd, sentenceAt, sentences, sentenceTimes } from '@/lib/playerParts';

type Status = { currentTime: number; duration: number; playing: boolean; isBuffering: boolean; isLoaded: boolean; didJustFinish: boolean; error: string | null };
const mockFake = {
  listener: null as null | ((s: Status) => void),
  replace: jest.fn(),
  play: jest.fn(),
  pause: jest.fn(),
  seekTo: jest.fn((_t: number) => Promise.resolve()),
  currentTime: 0,
  isLoaded: true,
};
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(() => ({
    replace: (...a: unknown[]) => mockFake.replace(...a),
    play: () => mockFake.play(),
    pause: () => mockFake.pause(),
    seekTo: (t: number) => {
      mockFake.currentTime = t;
      return mockFake.seekTo(t);
    },
    setPlaybackRate: jest.fn(),
    setActiveForLockScreen: jest.fn(),
    updateLockScreenMetadata: jest.fn(),
    clearLockScreenControls: jest.fn(),
    addListener: (_e: string, f: (s: Status) => void) => {
      mockFake.listener = f;
      return { remove: jest.fn() };
    },
    get currentTime() {
      return mockFake.currentTime;
    },
    get isLoaded() {
      return mockFake.isLoaded;
    },
  })),
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn(() => Promise.resolve()) }));

const mockBooks = [
  { id: 'Luke', ar: 'لوقا', en: 'Luke', chapters: 24, testament: 'NT' as const },
  { id: 'John', ar: 'يوحنا', en: 'John', chapters: 21, testament: 'NT' as const },
  { id: 'Acts', ar: 'أعمال الرسل', en: 'Acts', chapters: 28, testament: 'NT' as const },
];
const mockVoice = { on: false, url: jest.fn((text: string) => Promise.resolve(`https://helper/speech/${text.length}.mp3`)) };
jest.mock('@/engine', () => ({
  getBooks: () => mockBooks,
  bookById: (id: string) => mockBooks.find((b) => b.id === id),
  voiceAvailable: () => Promise.resolve(mockVoice.on),
  speechUrl: (text: string) => mockVoice.url(text),
}));
jest.mock('@/lib/consent', () => ({ aiChoiceNow: () => Promise.resolve(mockVoice.on ? 'yes' : 'no') }));
jest.mock('@/lib/voices', () => ({ bestVoice: () => Promise.resolve(undefined) }));

// John 3 and 4 share one LibriVox file; John 5 has no recording; Acts 1 is a file of its own
const mockFile = 'https://archive.org/bible_043_kjv_64kb.mp3';
const mockAudio: Record<string, unknown> = {
  'audio/en/John/3.json': { url: mockFile, start: 100, end: 400, timing: { starts: [101, 110, 130], wd: [[101, 101.5, 102], [110, 111], [130, 131]], start: 100, end: 400 }, credit: { name: 'LibriVox' } },
  'audio/en/John/4.json': { url: mockFile, start: 401, end: 900, timing: { starts: [401.2, 420] } },
  'audio/en/John/21.json': { url: 'https://x/John21.mp3' },
  'audio/en/Acts/1.json': { url: 'https://x/Acts1.mp3' },
};
jest.mock('@/lib/api', () => ({
  enc: (s: string) => s,
  getJSON: (rel: string) => Promise.resolve(mockAudio[rel] ?? null),
}));

const status = (patch: Partial<Status>) =>
  mockFake.listener?.({ currentTime: mockFake.currentTime, duration: 3600, playing: true, isBuffering: false, isLoaded: true, didJustFinish: false, error: null, ...patch });
const settle = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => {
  jest.useFakeTimers();
  resetPlayerForTests();
  mockFake.listener = null;
  mockFake.currentTime = 0;
  mockFake.isLoaded = true;
  mockFake.replace.mockClear();
  mockFake.play.mockClear();
  mockFake.pause.mockClear();
  mockFake.seekTo.mockClear();
  (Speech.speak as jest.Mock).mockClear();
  mockVoice.on = false;
  mockVoice.url.mockClear();
});
afterEach(() => {
  resetPlayerForTests();
  jest.useRealTimers();
});

describe('a chapter', () => {
  test('plays its part of the file, named in the app’s language, with the reader’s credit', async () => {
    await playChapter('en', 'John', 3, 'ar');
    expect(mockFake.replace).toHaveBeenCalledWith({ uri: mockFile });
    expect(mockFake.seekTo).toHaveBeenCalledWith(100);
    expect(mockFake.play).toHaveBeenCalled();
    const s = getPlayer();
    expect(s.queue[0].title).toBe('يوحنا 3');
    expect(s.queue[0].by).toBe('LibriVox');
    expect(s.want).toBe(true);
    expect(s.duration).toBe(300);
  });

  test('follows the verse and the word being read', async () => {
    await playChapter('en', 'John', 3, 'en');
    mockFake.currentTime = 101.6;
    status({});
    expect(placeNow()).toEqual({ verse: 1, word: 1 });
    expect(getPlayer().position).toBeCloseTo(1.6);
    mockFake.currentTime = 131.2;
    status({});
    expect(placeNow()).toEqual({ verse: 3, word: 1 });
  });

  test('goes on to the next chapter of the same file without loading it again', async () => {
    await playChapter('en', 'John', 3, 'en');
    mockFake.currentTime = 400;
    status({});
    await settle();
    const s = getPlayer();
    expect(s.queue[s.index].ref).toEqual({ lang: 'en', book: 'John', chapter: 4 });
    expect(mockFake.replace).toHaveBeenCalledTimes(1);
    expect(s.want).toBe(true);
  });

  test('a verse: from its start; the verse after; the one before (or this one again, once it is under way)', async () => {
    await playChapter('en', 'John', 3, 'en');
    await playVerse(2);
    expect(mockFake.seekTo).toHaveBeenLastCalledWith(110 - 0.05);
    mockFake.currentTime = 110;
    status({});
    await stepVerse(1);
    expect(mockFake.seekTo).toHaveBeenLastCalledWith(130 - 0.05);
    mockFake.currentTime = 135;
    status({});
    await stepVerse(-1);
    expect(mockFake.seekTo).toHaveBeenLastCalledWith(130 - 0.05);
  });

  test('previous at the start of the first chapter in the queue goes to the chapter before (across books)', async () => {
    await playChapter('en', 'Acts', 1, 'en');
    await previous();
    const s = getPlayer();
    expect(s.queue[s.index].ref).toEqual({ lang: 'en', book: 'John', chapter: 21 });
    expect(s.queue[1].ref?.book).toBe('Acts');
  });

  test('asked for, a chapter with no recording says so; reached by going on, it is passed over', async () => {
    await playChapter('en', 'John', 5, 'en');
    expect(getPlayer().error).toBe('none');
    expect(getPlayer().want).toBe(false);

    await playChapter('en', 'John', 4, 'en');
    mockFake.currentTime = 900;
    status({});
    await settle();
    await settle();
    // John 5 has none, nor (here) any after it: three are passed over, then it stops saying so (offline, it must not
    // run through the whole Bible)
    const s = getPlayer();
    expect(s.queue.map((q) => q.ref?.chapter)).toEqual([4, 5, 6, 7, 8]);
    expect(s.index).toBe(4);
    expect(s.error).toBe('none');
    expect(s.want).toBe(false);
  });

  test('"end of the chapter" on the sleep timer stops at the chapter’s end', async () => {
    await playChapter('en', 'John', 3, 'en');
    setSleep({ kind: 'end' });
    mockFake.currentTime = 400;
    status({});
    await settle();
    expect(getPlayer().want).toBe(false);
    expect(getPlayer().index).toBe(0);
  });
});

describe('staying up', () => {
  test('a stall that does not end is loaded again at the same second', async () => {
    await playChapter('en', 'John', 3, 'en');
    mockFake.currentTime = 150;
    status({});
    status({ playing: false, isBuffering: true });
    mockFake.replace.mockClear();
    await jest.advanceTimersByTimeAsync(15000);
    expect(mockFake.replace).toHaveBeenCalledWith({ uri: mockFile });
    expect(mockFake.seekTo).toHaveBeenLastCalledWith(150);
    expect(getPlayer().want).toBe(true);
  });

  test('after a few tries it says it can’t play, and Retry plays from the same place', async () => {
    await playChapter('en', 'John', 3, 'en');
    mockFake.currentTime = 150;
    status({});
    status({ playing: false, isBuffering: true });
    await jest.advanceTimersByTimeAsync(120000);
    expect(getPlayer().error).toBe('cant');
    expect(getPlayer().want).toBe(false);
    mockFake.replace.mockClear();
    await retry();
    expect(mockFake.replace).toHaveBeenCalledWith({ uri: mockFile });
    expect(mockFake.seekTo).toHaveBeenLastCalledWith(150);
    expect(getPlayer().error).toBe(null);
  });

  test('a pause by the phone (a call) is kept: no reload', async () => {
    await playChapter('en', 'John', 3, 'en');
    mockFake.currentTime = 150;
    status({});
    status({ playing: false, isBuffering: false });
    mockFake.replace.mockClear();
    await jest.advanceTimersByTimeAsync(20000);
    expect(getPlayer().want).toBe(false);
    expect(mockFake.replace).not.toHaveBeenCalled();
  });

  test('an error while playing is loaded again', async () => {
    await playChapter('en', 'John', 3, 'en');
    mockFake.currentTime = 200;
    mockFake.replace.mockClear();
    status({ playing: false, error: 'network' });
    await jest.advanceTimersByTimeAsync(2000);
    expect(mockFake.replace).toHaveBeenCalledWith({ uri: mockFile });
  });

  test('pause and play go on from the same place', async () => {
    await playChapter('en', 'John', 3, 'en');
    mockFake.currentTime = 222;
    status({});
    pause();
    expect(getPlayer().want).toBe(false);
    mockFake.play.mockClear();
    await toggle();
    expect(mockFake.play).toHaveBeenCalled();
    expect(getPlayer().want).toBe(true);
  });
});

describe('a text read aloud', () => {
  const TEXT = 'In the beginning was the Word. And the Word was with God. And the Word was God. The same was in the beginning with God.';

  test('the phone reads it sentence by sentence; pause stops it; it goes on from the same sentence', async () => {
    await playText('page:/explain/John/1', 'John 1', TEXT, 'en', 'en');
    await settle();
    const speak = Speech.speak as jest.Mock;
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0][0]).toBe('In the beginning was the Word.');
    expect(getPlayer().voice).toBe('phone');
    speak.mock.calls[0][1].onDone();
    expect(speak.mock.calls[1][0]).toBe('And the Word was with God.');
    expect(getPlayer().piece).toBe(1);
    pause();
    // the stopped sentence finishing late does not move on
    speak.mock.calls[1][1].onDone();
    expect(speak).toHaveBeenCalledTimes(2);
    await toggle();
    await settle();
    expect(speak.mock.calls[2][0]).toBe('And the Word was with God.');
  });

  test('next and previous go sentence by sentence; past the last sentence it ends', async () => {
    await playText('t', 'T', TEXT, 'en', 'en');
    await settle();
    await next();
    await settle();
    expect(getPlayer().piece).toBe(1);
    await previous();
    await settle();
    expect(getPlayer().piece).toBe(0);
    const speak = Speech.speak as jest.Mock;
    await next();
    await next();
    await next();
    await settle();
    expect(getPlayer().piece).toBe(3);
    speak.mock.calls[speak.mock.calls.length - 1][1].onDone();
    await settle();
    expect(getPlayer().want).toBe(false);
  });

  test('with the helper’s human voice: a few sentences a recording; when it fails, the phone reads on', async () => {
    mockVoice.on = true;
    await playText('a', 'Answer', TEXT, 'en', 'en');
    await settle();
    expect(getPlayer().voice).toBe('human');
    expect(mockVoice.url).toHaveBeenCalledWith(TEXT);
    expect(mockFake.replace).toHaveBeenCalledWith({ uri: `https://helper/speech/${TEXT.length}.mp3` });
    status({ playing: false, error: 'network' });
    await settle();
    expect(getPlayer().voice).toBe('phone');
    expect((Speech.speak as jest.Mock).mock.calls[0][0]).toBe('In the beginning was the Word.');
  });
});

describe('the arithmetic', () => {
  test('sentences: cut at their ends; short ones kept with the one before; a long one cut at a comma', () => {
    expect(sentences('Amen. He said: Go. Then they went on their way, singing.')).toEqual(['Amen. He said: Go.', 'Then they went on their way, singing.']);
    const long = `${'word '.repeat(40)}, ${'more '.repeat(40)}.`;
    expect(sentences(long, 280).every((s) => s.length <= 280)).toBe(true);
    expect(sentences('في البدء كان الكلمة. والكلمة كان عند الله؟ نعم.')).toEqual(['في البدء كان الكلمة.', 'والكلمة كان عند الله؟ نعم.']);
    // titles, short forms and initials do not end a sentence
    expect(sentences('John 3 — Fr. Tadros Y. Malaty. As in the Gospel according to St. John (cf. Jn. 1:1), He came.')).toEqual([
      'John 3 — Fr. Tadros Y. Malaty.',
      'As in the Gospel according to St. John (cf. Jn. 1:1), He came.',
    ]);
  });

  test('a time falls in a sentence; a human voice reads a few at once', () => {
    const parts = ['a'.repeat(24), 'b'.repeat(50), 'c'.repeat(11)];
    const times = sentenceTimes(parts);
    expect(times).toHaveLength(4);
    expect(sentenceAt(times, 0)).toBe(0);
    expect(sentenceAt(times, times[1] + 0.1)).toBe(1);
    expect(sentenceAt(times, 9999)).toBe(2);
    expect(groupEnd(parts, 0, 80)).toBe(2);
    expect(groupEnd(parts, 0, 10)).toBe(1);
  });

  test('the chapter after and before, across books, and none past the ends', () => {
    expect(chapterStep(mockBooks, 'John', 21, 1)).toEqual({ book: 'Acts', chapter: 1 });
    expect(chapterStep(mockBooks, 'John', 1, -1)).toEqual({ book: 'Luke', chapter: 24 });
    expect(chapterStep(mockBooks, 'Acts', 28, 1)).toBeNull();
    expect(chapterStep(mockBooks, 'Luke', 1, -1)).toBeNull();
  });
});
