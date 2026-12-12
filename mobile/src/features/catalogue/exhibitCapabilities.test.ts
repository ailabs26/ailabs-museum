import { exhibit, track } from '@/features/home/homeFixtures';
import { getExhibitCapabilities } from './exhibitCapabilities';

it('reports no capability for a plain exhibit', () => {
  expect(getExhibitCapabilities(exhibit('a', 0))).toEqual({ model: false, audio: false, hotspots: 0 });
});

it('detects model, narration in either language and hotspot count', () => {
  const rich = exhibit('b', 0, {
    model: { url: '/rooms/x/exhibits/b/model?version=1' } as never,
    audio: { vi: null, en: track },
    hotspots: [{ id: '00000000-0000-4000-8000-000000000001', label: 'L', body: 'B', positionX: 0, positionY: 0, positionZ: 0, displayOrder: 0 }],
  });
  expect(getExhibitCapabilities(rich)).toEqual({ model: true, audio: true, hotspots: 1 });
});

it('ignores blank narration URLs', () => {
  const blank = exhibit('c', 0, { audio: { vi: { ...track, audio: { ...track.audio, url: '  ' } }, en: null } });
  expect(getExhibitCapabilities(blank).audio).toBe(false);
});
