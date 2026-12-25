import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { I18nProvider, useI18n } from '@/core/i18n/I18nProvider';
import { translationsQueryKey } from '@/core/i18n/translations-api';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { GuidedTourBar, type GuidedTourController } from './GuidedTourBar';

function makeController(overrides: Partial<GuidedTourController> = {}): GuidedTourController {
  return {
    ready: true,
    canStart: true,
    phase: 'idle',
    start: jest.fn(),
    pause: jest.fn(),
    tour: {
      status: 'idle',
      steps: [],
      currentStep: null,
      currentIndex: -1,
      total: 0,
      progress: 0,
      canNext: false,
      canPrevious: false,
      start: jest.fn(),
      pause: jest.fn(),
      resume: jest.fn(),
      next: jest.fn(),
      previous: jest.fn(),
      exit: jest.fn(),
      goTo: jest.fn(),
      reconcileRoom: jest.fn(),
      invalidateRoom: jest.fn(),
      startDwell: jest.fn(),
      pauseDwell: jest.fn(),
    },
    ...overrides,
  };
}

function renderWithProviders(ui: React.ReactElement, locale: 'vi' | 'en' = 'vi') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <I18nProvider initialLocale={locale}>
        <ThemeProvider>{ui}</ThemeProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('GuidedTourBar', () => {
  it('drops its own card frame when embedded in the 3D dock', () => {
    const { getByTestId, rerender } = renderWithProviders(<GuidedTourBar controller={makeController()} embedded />);
    expect(StyleSheet.flatten(getByTestId('guided-tour-bar').props.style))
      .toMatchObject({ backgroundColor: 'transparent', borderWidth: 0, padding: 0 });
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider initialLocale="vi"><ThemeProvider><GuidedTourBar controller={makeController()} /></ThemeProvider></I18nProvider>
      </QueryClientProvider>,
    );
    expect(StyleSheet.flatten(getByTestId('guided-tour-bar').props.style).borderWidth).toBe(1);
  });


  it('disables start when not ready or room is empty and shows empty message', () => {
    const { getByRole, getByText } = renderWithProviders(
      <GuidedTourBar controller={makeController({ ready: true, canStart: false })} />,
    );

    const startButton = getByRole('button', { name: 'Bắt đầu tham quan có hướng dẫn' });
    expect(startButton.props.accessibilityState.disabled).toBe(true);
    expect(getByText('Phòng chưa có hiện vật để tham quan.')).toBeTruthy();
  });

  it('renders active controls with polite live status and fires handlers', () => {
    const controller = makeController({
      phase: 'viewing',
      tour: {
        ...makeController().tour,
        status: 'running',
        currentIndex: 1,
        total: 3,
        canNext: true,
        canPrevious: true,
      },
    });

    const { getByRole, getByText } = renderWithProviders(<GuidedTourBar controller={controller} />);

    const status = getByText('2/3 hiện vật · Đang xem');
    expect(status.props.testID).toBe('guided-tour-viewing-2');
    expect(getByRole('button', { name: 'Tạm dừng' }).props.testID).toBe('guided-tour-pause');
    expect(status.props.accessibilityLiveRegion).toBe('polite');

    fireEvent.press(getByRole('button', { name: 'Hiện vật trước' }));
    fireEvent.press(getByRole('button', { name: 'Tạm dừng' }));
    fireEvent.press(getByRole('button', { name: 'Hiện vật tiếp theo' }));
    fireEvent.press(getByRole('button', { name: 'Thoát hướng dẫn' }));

    expect(controller.tour.previous).toHaveBeenCalledTimes(1);
    expect(controller.pause).toHaveBeenCalledTimes(1);
    expect(controller.tour.next).toHaveBeenCalledTimes(1);
    expect(controller.tour.exit).toHaveBeenCalledTimes(1);
  });

  it('switches labels to English when locale is en', () => {
    const controller = makeController({
      phase: 'paused',
      tour: {
        ...makeController().tour,
        status: 'paused',
        currentIndex: 0,
        total: 2,
        canNext: true,
        canPrevious: false,
      },
    });

    const { getByRole, getByText } = renderWithProviders(<GuidedTourBar controller={controller} />, 'en');

    expect(getByText('1/2 exhibits · Paused')).toBeTruthy();
    expect(getByRole('button', { name: 'Previous exhibit' }).props.accessibilityState.disabled).toBe(true);
    expect(getByRole('button', { name: 'Resume' })).toBeTruthy();
    expect(getByRole('button', { name: 'Next exhibit' })).toBeTruthy();
    expect(getByRole('button', { name: 'Exit guided tour' })).toBeTruthy();
  });

  it('formats progress with the active locale and uses the CMS template without restarting the tour', () => {
    const controller = makeController({
      phase: 'paused',
      tour: { ...makeController().tour, status: 'paused', currentIndex: 1023, total: 2048 },
    });
    const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    client.setQueryData(translationsQueryKey('vi'), {});
    client.setQueryData(translationsQueryKey('fr'), {
      'ui.mobile.guided.progress': '{phase} — étape {current} sur {total} ({exhibits})',
    });
    function LocaleToggle() {
      const { setLocale } = useI18n();
      return <Text onPress={() => setLocale('fr')}>FR</Text>;
    }
    const { getByText } = render(<QueryClientProvider client={client}>
      <I18nProvider initialLocale="vi">
        <ThemeProvider><LocaleToggle /><GuidedTourBar controller={controller} /></ThemeProvider>
      </I18nProvider>
    </QueryClientProvider>);
    fireEvent.press(getByText('FR'));
    const current = new Intl.NumberFormat('fr').format(1024);
    const total = new Intl.NumberFormat('fr').format(2048);
    expect(getByText(/étape/).props.children).toBe(`En pause — étape ${current} sur ${total} (objets)`);
    expect(controller.start).not.toHaveBeenCalled();
    expect(controller.tour.resume).not.toHaveBeenCalled();
  });
});
