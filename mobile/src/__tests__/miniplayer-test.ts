import { closePlayer, expandPlayer, getPlayer, minimizePlayer } from '@/lib/player';

describe('the mini player above the tab bar', () => {
  test('it can be made small, shown in full again, and closed (paused, hidden)', () => {
    expect(getPlayer().mini).toBe('full');
    minimizePlayer();
    expect(getPlayer().mini).toBe('small');
    expandPlayer();
    expect(getPlayer().mini).toBe('full');
    closePlayer();
    expect(getPlayer().mini).toBe('hidden');
    expect(getPlayer().playing).toBe(false);
  });
});
