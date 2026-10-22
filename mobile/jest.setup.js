// Native modules the tests stand in for (jest-expo mocks the Expo SDK's own).
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
