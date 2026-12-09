/** Cấu hình Jest dùng preset jest-expo (MOB-E14-01). */
module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/src', '<rootDir>/app'],
  setupFilesAfterEnv: ['<rootDir>/jest-setup.ts'],
  modulePathIgnorePatterns: ['<rootDir>/.expo/'],
  testPathIgnorePatterns: ['/node_modules/', '[/\\\\]\\.expo[/\\\\]'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|@sentry/react-native|native-base|react-native-svg|three|@react-three/.*|expo-three|@reactvision/react-viro))',
  ],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts'],
};
