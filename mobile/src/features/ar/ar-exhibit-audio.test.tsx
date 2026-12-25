import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import ArExhibitScreen from '../../../app/ar-exhibit';

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ roomSlug: 'gom', exhibitId: 'a' }),
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));
let mockState: object = { status: 'loading' };
jest.mock('@/features/scene3d/usePublicRoom', () => ({
  usePublicRoom: () => ({ state: mockState, retry: jest.fn() }),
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

it('mất mạng thì nói rõ cần kết nối, khác với lỗi tải thông thường', () => {
  mockState = { status: 'error', reason: 'offline' };
  const { rerender } = render(<ThemeProvider><ArExhibitScreen /></ThemeProvider>);
  expect(screen.getByRole('alert')).toHaveTextContent(/đang offline/);
  mockState = { status: 'error', reason: 'failed' };
  rerender(<ThemeProvider><ArExhibitScreen /></ThemeProvider>);
  expect(screen.getByRole('alert')).toHaveTextContent('Không tải được nội dung');
});
