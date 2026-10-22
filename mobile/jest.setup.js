// Native modules the tests stand in for (jest-expo mocks the Expo SDK's own).
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// expo-audio has no Jest mock of its own: a silent player
jest.mock('expo-audio', () => {
  const player = () => ({ play: jest.fn(), pause: jest.fn(), replace: jest.fn(), seekTo: jest.fn(() => Promise.resolve()), setPlaybackRate: jest.fn(), setActiveForLockScreen: jest.fn(), clearLockScreenControls: jest.fn(), addListener: jest.fn(() => ({ remove: jest.fn() })), remove: jest.fn(), isLoaded: false, playing: false });
  return {
    createAudioPlayer: jest.fn(player),
    useAudioPlayer: jest.fn(player),
    useAudioPlayerStatus: jest.fn(() => ({ playing: false, isBuffering: false, currentTime: 0, duration: 0, didJustFinish: false })),
    setAudioModeAsync: jest.fn(() => Promise.resolve()),
  };
});
