import { render } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import ArExhibitScreen from '../../../app/ar-exhibit';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ roomSlug: 'gom', exhibitId: 'a' }),
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/features/scene3d/usePublicRoom', () => ({
  usePublicRoom: () => ({ state: { status: 'loading' }, retry: jest.fn() }),
}));
jest.mock('@/core/observability/analytics', () => ({ useTrackExhibitView: jest.fn() }));
jest.mock('@/features/ar/ArExhibitExperienceView', () => ({ ArExhibitExperienceView: () => null }));
jest.mock('@/components/layout/Screen', () => ({
  Screen: ({ children }: { children: React.ReactNode }) => children,
}));

const mockPause = jest.fn(async () => undefined);
jest.mock('@/features/audio/GlobalAudioProvider', () => ({
  useOptionalGlobalAudio: () => ({ pause: mockPause }),
}));

it('pauses the shared audio guide once when AR opens', () => {
  const { rerender } = render(<ThemeProvider><ArExhibitScreen /></ThemeProvider>);
  rerender(<ThemeProvider><ArExhibitScreen /></ThemeProvider>);
  expect(mockPause).toHaveBeenCalledTimes(1);
});
