// Thiết lập chung cho test (MOB-E14-01).
import '@testing-library/react-native/extend-expect';

// AsyncStorage không có native module trong Jest: dùng mock chính thức (bộ nhớ) cho mọi test.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// NetInfo không có native module trong Jest: dùng mock chính thức.
jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// expo-haptics gọi native module: mock để mọi test chạm hotspot không phụ thuộc thiết bị.
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
}));

afterEach(() => {
  const haptics = jest.requireMock('expo-haptics') as {
    selectionAsync?: jest.Mock;
    impactAsync?: jest.Mock;
  };
  haptics.selectionAsync?.mockReset().mockImplementation(() => Promise.resolve());
  haptics.impactAsync?.mockReset().mockImplementation(() => Promise.resolve());
});

// expo-linear-gradient là native view: trong Jest thay bằng View thường (giữ props để assert màu).
jest.mock('expo-linear-gradient', () => {
  const { View } = jest.requireActual('react-native');
  return { LinearGradient: View };
});

// Font editorial: Jest giữ fallback hệ thống (useFonts trả chưa tải) để snapshot/style ổn định.
jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: jest.fn(() => [false, null]),
}));

// expo-camera là native module: Jest dùng CameraView giả (View giữ props để test gọi `onBarcodeScanned`)
// và quyền camera đã cấp; test cần trạng thái khác thì `jest.mocked(useCameraPermissions).mockReturnValue(...)`.
jest.mock('expo-camera', () => {
  const { createElement } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  const permission = { granted: true, canAskAgain: true, status: 'granted', expires: 'never' };
  return {
    CameraView: (props: Record<string, unknown>) => createElement(View, { testID: 'camera-view', ...props }),
    useCameraPermissions: jest.fn(() => [permission, jest.fn(async () => permission), jest.fn(async () => permission)]),
  };
});
