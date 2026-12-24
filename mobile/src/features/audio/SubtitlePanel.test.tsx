import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SubtitlePanel } from './SubtitlePanel';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const serve = (ok: boolean) => {
  globalThis.fetch = jest.fn().mockResolvedValue({ ok, text: async () => 'WEBVTT\n\n00:01.000 --> 00:03.000\nCâu một\n\n00:03.000 --> 00:06.000\nCâu hai\n' });
};

it('follows the narration and seeks to a tapped line', async () => {
  serve(true);
  const onSeek = jest.fn();
  const view = render(<SubtitlePanel url="https://x.test/a.vtt" language="vi-VN" positionMillis={1500} onSeek={onSeek} />);
  expect(await screen.findByText('Câu một')).toBeOnTheScreen();
  view.rerender(<SubtitlePanel url="https://x.test/a.vtt" language="vi-VN" positionMillis={4000} onSeek={onSeek} />);
  expect(screen.getByTestId('subtitle-current')).toHaveTextContent('Câu hai');
  fireEvent.press(screen.getByTestId('subtitle-toggle'));
  expect(screen.getByTestId('subtitle-cue-1')).toBeSelected();
  fireEvent.press(screen.getByTestId('subtitle-cue-0'));
  expect(onSeek).toHaveBeenCalledWith(1000);
});

it('stays hidden when the subtitle file cannot be loaded', async () => {
  serve(false);
  render(<SubtitlePanel url="https://x.test/b.vtt" language="vi-VN" positionMillis={0} />);
  await act(async () => undefined);
  expect(screen.queryByTestId('subtitle-panel')).toBeNull();
});
