import { placeIn } from '../lib/audio';

// John 3:1-2 in Arabic, as tools/timings/align.py writes it (seconds in the recording)
const timing = {
  starts: [5.38, 13.14],
  wd: [
    [5.38, 5.6, 6.3, 6.64, 7.82, 8.54, 9.92, 11.3],
    [13.14, 13.56, 14.12, 14.66],
  ],
};

describe('placeIn', () => {
  it('is nowhere before the first verse', () => {
    expect(placeIn(timing, 2)).toEqual({ verse: 0, word: -1 });
  });
  it('finds the verse and the word being read', () => {
    expect(placeIn(timing, 6.7)).toEqual({ verse: 1, word: 3 });
    expect(placeIn(timing, 14.7)).toEqual({ verse: 2, word: 3 });
  });
  it('stays on the last word of a verse during the pause after it', () => {
    expect(placeIn(timing, 12.8)).toEqual({ verse: 1, word: 7 });
  });
  it('follows only the verse when the words are not timed', () => {
    expect(placeIn({ starts: timing.starts }, 14)).toEqual({ verse: 2, word: -1 });
    expect(placeIn({ starts: timing.starts, wd: null }, 6)).toEqual({ verse: 1, word: -1 });
  });
});
