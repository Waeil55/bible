// Where the reader left off: kept across launches, damaged values ignored, and only pages made to be read are remembered.
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'agape.place';

/** A fresh copy of the module, as a new launch of the app has. */
async function launch(saved?: unknown) {
  await AsyncStorage.clear();
  if (saved !== undefined) await AsyncStorage.setItem(KEY, typeof saved === 'string' ? saved : JSON.stringify(saved));
  jest.resetModules();
  // (the same storage after the reset, as the phone keeps it between launches)
  jest.doMock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: AsyncStorage }));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/lib/place') as typeof import('@/lib/place');
}

describe('the place the reader left', () => {
  it('starts with nothing to go back to', async () => {
    const place = await launch();
    await place.loadPlace();
    expect(place.getPlace()).toEqual({ reading: null, other: null });
  });

  it('comes back after closing the app', async () => {
    jest.useFakeTimers();
    const place = await launch();
    await place.loadPlace();
    place.rememberVerse('Gen', 3, 12);
    place.rememberPage('/agpeya/prime', 'Prime');
    jest.advanceTimersByTime(600);
    jest.useRealTimers();
    await new Promise<void>((r) => setImmediate(() => r()));
    const saved = await AsyncStorage.getItem(KEY);

    const next = await launch(saved);
    await next.loadPlace();
    expect(next.getPlace()).toEqual({ reading: { book: 'Gen', chapter: 3, verse: 12 }, other: { path: '/agpeya/prime', title: 'Prime' } });
  });

  it('ignores what is damaged', async () => {
    for (const bad of ['not json', 'null', '[]', { reading: { book: 5, chapter: 1, verse: 1 } }, { reading: { book: 'Gen', chapter: 0, verse: 1 } }, { other: { path: '/settings', title: 'x' } }]) {
      const place = await launch(bad);
      await place.loadPlace();
      expect(place.getPlace()).toEqual({ reading: null, other: null });
    }
  });

  it('remembers only pages made to be read', async () => {
    const place = await launch();
    await place.loadPlace();
    for (const path of ['/settings', '/search', '/agpeya', '/library', '/profile', '/login']) place.rememberPage(path, 'x');
    expect(place.getPlace().other).toBeNull();
    for (const path of ['/agpeya/prime', '/library/ar/book', '/readings?tab=syn', '/dictionary/love', '/explain/Gen/1', '/verse/Gen/1/1']) {
      place.rememberPage(path, 'x');
      expect(place.getPlace().other?.path).toBe(path);
    }
  });

  it('reads the saved place only once', async () => {
    const place = await launch();
    expect(place.loadPlace()).toBe(place.loadPlace());
  });
});
