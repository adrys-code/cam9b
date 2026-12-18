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

// Native notifications module: no native side in Jest. Tests drive these mocks directly.
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, HIGH: 4, MAX: 5 },
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  setNotificationChannelAsync: jest.fn().mockResolvedValue(null),
  getDevicePushTokenAsync: jest.fn().mockResolvedValue({ type: 'android', data: 'test-token' }),
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
}));

// Botiga data: no network in tests (the header's cart reads it on every page). Shop tests set
// these mocks' answers themselves.
jest.mock('@/shop/api', () => {
  const settings = {
    pickupPlace: 'La Masia de la Guineueta',
    pickupHours: { ca: 'Dimecres de 19 a 21 h', es: 'Miércoles de 19 a 21 h' },
    leadTime: { ca: 'unes 3–4 setmanes', es: 'unas 3–4 semanas' },
  };
  class ShopError extends Error {
    key: string;
    constructor(k: string) {
      super(k);
      this.key = k;
    }
  }
  return {
    ShopError,
    DEFAULT_SETTINGS: settings,
    isMissing: () => false,
    shopPhotoUrl: (p: string) => p,
    listProducts: jest.fn().mockResolvedValue([]),
    listCategories: jest.fn().mockResolvedValue([]),
    saveCategory: jest.fn().mockResolvedValue(undefined),
    setCategorySorts: jest.fn().mockResolvedValue(undefined),
    deleteCategory: jest.fn().mockResolvedValue(undefined),
    getProduct: jest.fn().mockResolvedValue(null),
    saveProduct: jest.fn().mockResolvedValue('p-new'),
    uploadProductPhotos: jest.fn().mockResolvedValue([]),
    getShopSettings: jest.fn().mockResolvedValue(settings),
    saveShopSettings: jest.fn().mockResolvedValue(undefined),
    listCart: jest.fn().mockResolvedValue([]),
    getShopHandlingFee: jest.fn().mockResolvedValue(0),
    addToCart: jest.fn().mockResolvedValue(undefined),
    setCartQuantity: jest.fn().mockResolvedValue(undefined),
    removeFromCart: jest.fn().mockResolvedValue(undefined),
    startShopCheckout: jest.fn().mockResolvedValue({ url: 'https://pay.example/cs', orderId: 'o1' }),
    getOrder: jest.fn().mockResolvedValue(null),
    listMyOrders: jest.fn().mockResolvedValue([]),
    listAllOrders: jest.fn().mockResolvedValue([]),
    advanceOrders: jest.fn().mockResolvedValue(0),
  };
});
