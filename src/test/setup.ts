jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Saved page sections: no network in tests; pages show their defaults unless a test fills the store.
jest.mock('@/sections/api', () => ({
  listSections: jest.fn().mockResolvedValue([]),
  saveSection: jest.fn().mockResolvedValue(undefined),
  resetSection: jest.fn().mockResolvedValue(undefined),
  removeSectionPhotos: jest.fn().mockResolvedValue(undefined),
  uploadSectionPhoto: jest.fn().mockResolvedValue('u/new.jpg'),
  sectionPhotoUrl: (p: string) => p,
}));
