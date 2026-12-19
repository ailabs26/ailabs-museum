import { expect, test } from '@playwright/test';
import { createWavFixture, fulfillSeekableAudio } from './fixtures/audioFixture';

test.beforeEach(async ({ page }) => {
  await page.route('**/audio-fixture.wav', async (route) => {
    await fulfillSeekableAudio(route, createWavFixture());
  });
  await page.route('**/audio-fixture-2.wav', async (route) => {
    await fulfillSeekableAudio(route, createWavFixture(8, 11025));
  });
});

test('shows an unavailable state when no audio source is provided', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');

  await expect(page.getByRole('status')).toHaveText('Chưa có audio');
  await expect(page.getByRole('button', { name: 'Phát' })).toBeDisabled();
  await expect(page.locator('audio')).toHaveCount(1);
});

test('plays, pauses, and resumes the local audio source', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();

  const audio = page.locator('audio');
  await expect(page.getByRole('status')).toHaveText('Sẵn sàng phát');
  await expect(audio).toHaveJSProperty('paused', true);

  await page.getByRole('button', { name: 'Phát' }).click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => !element.paused)).toBe(true);
  await expect(page.getByRole('status')).toHaveText('Đang phát');
  const firstPosition = await audio.evaluate((element: HTMLAudioElement) => element.currentTime);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(firstPosition);

  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
  await expect(page.getByRole('status')).toHaveText('Đã tạm dừng');
  const pausedPosition = await audio.evaluate((element: HTMLAudioElement) => element.currentTime);

  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => !element.paused)).toBe(true);
  await expect(page.getByRole('button', { name: 'Tạm dừng' })).toBeVisible();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(pausedPosition);
});

test('reports media errors and allows a deliberate retry', async ({ page }) => {
  let attempts = 0;
  await page.route('**/audio-error.wav', async (route) => {
    attempts += 1;
    await route.fulfill(attempts === 1
      ? { status: 404, contentType: 'text/plain', body: 'missing audio' }
      : { status: 200, contentType: 'audio/wav', body: createWavFixture() });
  });
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-error-source').click();
  await page.getByRole('button', { name: 'Phát' }).click();

  await expect(page.getByRole('alert')).toHaveText('Không phát được audio. Vui lòng thử lại.');
  await page.locator('audio').dispatchEvent('playing');
  await expect(page.getByRole('alert')).toHaveText('Không phát được audio. Vui lòng thử lại.');
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  await page.getByRole('button', { name: 'Thử lại' }).click();
  // `paused` thành false ngay khi gọi play(), trước cả lúc request thử lại tới route: chờ request thứ hai
  // và chờ audio phát thật (currentTime tăng) rồi mới kết luận.
  await expect.poll(() => attempts).toBe(2);
  await expect.poll(() => page.locator('audio').evaluate((element: HTMLAudioElement) => !element.paused && element.currentTime > 0)).toBe(true);
  expect(attempts).toBe(2);
});

test('does not report playing when play is rejected', async ({ page }) => {
  await page.addInitScript(() => {
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.dataset.rejectPlay === 'true') return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
      return originalPlay.call(this);
    };
  });
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  await page.locator('audio').evaluate((element) => { element.dataset.rejectPlay = 'true'; });
  await page.getByRole('button', { name: 'Phát' }).click();

  await expect(page.getByRole('alert')).toHaveText('Không phát được audio. Vui lòng thử lại.');
  await expect(page.getByRole('button', { name: 'Thử lại' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Tạm dừng' })).toHaveCount(0);
});

test('shows ended state and can replay from the beginning', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  const audio = page.locator('audio');
  await page.getByRole('button', { name: 'Phát' }).click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => !element.paused)).toBe(true);
  await audio.evaluate((element: HTMLAudioElement) => { element.currentTime = Math.max(0, element.duration - 0.05); });

  await expect(page.getByRole('status')).toHaveText('Đã phát xong', { timeout: 10_000 });
  await page.getByRole('button', { name: 'Phát' }).click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => !element.paused)).toBe(true);
  await expect(page.getByRole('status')).toHaveText('Đang phát');
});

test('stops and detaches the old audio when the source changes', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  const oldAudio = await page.locator('audio').elementHandle();
  await page.getByRole('button', { name: 'Phát' }).click();
  await expect.poll(() => oldAudio!.evaluate((element: HTMLAudioElement) => !element.paused)).toBe(true);

  await page.getByTestId('load-second-source').click();
  await expect.poll(() => oldAudio!.evaluate((element: HTMLAudioElement) => ({
    paused: element.paused,
    source: element.getAttribute('src'),
  }))).toEqual({ paused: true, source: null });
  await expect(page.locator('audio')).toHaveAttribute('src', '/audio-fixture-2.wav');
  await expect(page.getByRole('status')).toHaveText('Sẵn sàng phát');
});

test('stops and detaches audio when the player unmounts', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  const audio = await page.locator('audio').elementHandle();
  await page.getByRole('button', { name: 'Phát' }).click();
  await expect.poll(() => audio!.evaluate((element: HTMLAudioElement) => !element.paused)).toBe(true);

  await page.getByTestId('unmount-player').click();
  await expect.poll(() => audio!.evaluate((element: HTMLAudioElement) => ({
    paused: element.paused,
    source: element.getAttribute('src'),
  }))).toEqual({ paused: true, source: null });
  await expect(page.locator('audio')).toHaveCount(0);
});

test('does not let an old pending play request update the replacement source', async ({ page }) => {
  await page.addInitScript(() => {
    let rejectPlay: (() => void) | undefined;
    Reflect.set(window, '__rejectAudioPlay', () => rejectPlay?.());
    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.dataset.pendingPlay === 'true') {
        return new Promise<void>((_, reject) => { rejectPlay = () => reject(new DOMException('stale', 'AbortError')); });
      }
      return originalPlay.call(this);
    };
  });
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  await page.locator('audio').evaluate((element) => { element.dataset.pendingPlay = 'true'; });
  await page.getByRole('button', { name: 'Phát' }).click();
  await page.getByTestId('load-second-source').click();
  await page.evaluate(() => (Reflect.get(window, '__rejectAudioPlay') as () => void)());

  await expect(page.getByRole('status')).toHaveText('Sẵn sàng phát');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('keeps the player keyboard accessible with a visible target and live status', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  const playButton = page.getByRole('button', { name: 'Phát' });
  await playButton.focus();
  await expect(playButton).toBeFocused();
  const box = await playButton.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  await playButton.press('Enter');
  await expect(page.getByRole('status')).toHaveText('Đang phát');
  await expect(page.getByRole('button', { name: 'Tạm dừng' })).toBeFocused();
});

test('reflows long labels and multiple independent players in light and dark themes', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('long-label').click();
  await page.getByTestId('show-second-player').click();
  await page.getByTestId('load-source').click();

  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }

  const players = page.getByRole('region');
  await expect(players).toHaveCount(2);
  await players.nth(0).getByRole('button', { name: 'Phát' }).click();
  await expect(players.nth(0).getByRole('button', { name: 'Tạm dừng' })).toBeVisible();
  await expect(players.nth(1).getByRole('button', { name: 'Phát' })).toBeVisible();
  await players.nth(1).getByRole('button', { name: 'Phát' }).click();
  await expect(players.nth(1).getByRole('status')).toHaveText('Đang phát');
  await expect(players.nth(0).getByRole('status')).toHaveText('Đã tạm dừng');
});

test('stop rewinds native playback and volume control changes native volume', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  const audio = page.locator('audio');
  await page.getByRole('button', { name: 'Phát', exact: true }).click();
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);
  await page.getByRole('slider', { name: 'Âm lượng' }).fill('0.3');
  await expect(audio).toHaveJSProperty('volume', 0.3);
  await page.getByRole('button', { name: 'Dừng', exact: true }).click();
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(audio).toHaveJSProperty('currentTime', 0);
});

test('captions follow native cues and can be toggled without stopping audio', async ({ page }) => {
  await page.route('**/guide.vtt', route => route.fulfill({ contentType: 'text/vtt', body: 'WEBVTT\n\n00:00.000 --> 00:02.000\nCue một\n\n00:02.000 --> 00:04.000\n<b>Cue hai</b>\n' }));
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-caption-source').click();
  await page.getByRole('button', { name: 'Phát', exact: true }).click();
  const audio = page.locator('audio');
  await expect(page.getByLabel('Phụ đề hiện tại')).toHaveText('Cue một');
  await audio.evaluate((el: HTMLAudioElement) => { el.currentTime = 3; });
  await expect(page.getByLabel('Phụ đề hiện tại')).toHaveText('Cue hai');
  await expect(page.getByLabel('Phụ đề hiện tại').locator('b')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tắt phụ đề' }).click();
  await expect(page.getByLabel('Phụ đề hiện tại')).toHaveCount(0);
  await expect(audio).toHaveJSProperty('paused', false);
  await page.getByRole('button', { name: 'Bật phụ đề' }).click();
  await expect(page.getByLabel('Phụ đề hiện tại')).toHaveText('Cue hai');
});

test('seek stays disabled and makes no media requests before metadata is loaded', async ({ page }) => {
  const audioRequests: string[] = [];
  page.on('request', request => { if (request.url().includes('audio-fixture.wav')) audioRequests.push(request.url()); });
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  await expect(page.getByRole('slider', { name: 'Tua âm thanh' })).toBeDisabled();
  await expect(page.getByLabel('Thời gian hiện tại')).toHaveText('00:00');
  await expect(page.getByLabel('Tổng thời lượng')).toHaveText('--:--');
  expect(audioRequests).toEqual([]);
  await expect(page.locator('audio')).toHaveAttribute('preload', 'none');
});

test('native timeline seeks while playing and paused with keyboard support and Stop resets it', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  const audio = page.locator('audio');
  const seek = page.getByRole('slider', { name: 'Tua âm thanh' });
  await page.getByRole('button', { name: 'Phát', exact: true }).click();
  await expect(page.getByLabel('Tổng thời lượng')).toHaveText('00:08');
  await expect(seek).toBeEnabled();
  await expect(page.getByRole('status')).toHaveText('Đang phát');
  await seek.fill('4');
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThanOrEqual(4);
  await expect(audio).toHaveJSProperty('seeking', false);
  await expect(audio).toHaveJSProperty('paused', false);
  await page.getByRole('button', { name: 'Tạm dừng', exact: true }).click();
  await expect(audio).toHaveJSProperty('paused', true);
  await seek.fill('2');
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeCloseTo(2, 1);
  await expect(audio).toHaveJSProperty('paused', true);
  await expect(page.getByLabel('Thời gian hiện tại')).toHaveText('00:02');
  await seek.press('ArrowRight');
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeCloseTo(3, 1);
  await seek.press('End');
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeCloseTo(8, 1);
  await seek.press('Home');
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBe(0);
  const box = (await seek.boundingBox())!;
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.click(middle.x, middle.y);
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeCloseTo(4, 1);
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, middle.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeCloseTo(6, 1);
  await expect(audio).toHaveJSProperty('paused', true);
  await page.getByRole('button', { name: 'Dừng', exact: true }).click();
  await expect(seek).toHaveValue('0');
  await expect(page.getByLabel('Tổng thời lượng')).toHaveText('00:08');
});

test('seeking after ended never autoplays and changing sources resets duration and time', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  await page.getByRole('button', { name: 'Phát', exact: true }).click();
  const audio = page.locator('audio');
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.duration)).toBe(8);
  await audio.evaluate((el: HTMLAudioElement) => { el.currentTime = 7.95; });
  await expect(page.getByRole('status')).toHaveText('Đã phát xong', { timeout: 10000 });
  await page.getByRole('slider', { name: 'Tua âm thanh' }).fill('2');
  await expect(page.getByRole('button', { name: 'Tiếp tục', exact: true })).toBeVisible();
  await expect(audio).toHaveJSProperty('paused', true);
  const oldAudio = await audio.elementHandle();
  await page.getByTestId('load-second-source').click();
  await oldAudio!.evaluate(el => { el.dispatchEvent(new Event('durationchange')); el.dispatchEvent(new Event('seeked')); });
  await expect(page.getByLabel('Tổng thời lượng')).toHaveText('--:--');
  await expect(page.getByLabel('Thời gian hiện tại')).toHaveText('00:00');
  await expect(page.getByRole('slider', { name: 'Tua âm thanh' })).toBeDisabled();
});
test('invalid durations and playback errors disable seeking without showing invalid time', async ({ page }) => {
  await page.route('**/audio-error.wav', route => route.fulfill({ status: 404 }));
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  for (const duration of [NaN, Infinity, 0, -1]) {
    await page.locator('audio').evaluate((el, value) => {
      Object.defineProperty(el, 'duration', { configurable: true, value });
      el.dispatchEvent(new Event('durationchange'));
    }, duration);
    await expect(page.getByLabel('Tổng thời lượng')).toHaveText('--:--');
    await expect(page.getByRole('slider', { name: 'Tua âm thanh' })).toBeDisabled();
  }
  await page.getByTestId('load-error-source').click();
  await page.getByRole('button', { name: 'Phát', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thử lại', exact: true })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Tua âm thanh' })).toBeDisabled();
});

test('volume at zero shows the muted speaker and the speaker button toggles sound back to the last level', async ({ page }) => {
  await page.goto('/tests/fixtures/audio-player.html');
  await page.getByTestId('load-source').click();
  const audio = page.locator('audio');
  const slider = page.getByRole('slider', { name: 'Âm lượng' });
  await slider.fill('0.4');
  await slider.fill('0');
  await expect(audio).toHaveJSProperty('muted', true);
  const unmute = page.getByRole('button', { name: 'Bật tiếng' });
  await expect(unmute).toHaveAttribute('aria-pressed', 'true');
  await unmute.click();
  await expect(audio).toHaveJSProperty('muted', false);
  await expect(audio).toHaveJSProperty('volume', 0.4);
  await expect(slider).toHaveValue('0.4');
  await page.getByRole('button', { name: 'Tắt tiếng' }).click();
  await expect(audio).toHaveJSProperty('muted', true);
  await expect(slider).toHaveValue('0');
  await page.getByRole('button', { name: 'Bật tiếng' }).click();
  await expect(slider).toHaveValue('0.4');
});
