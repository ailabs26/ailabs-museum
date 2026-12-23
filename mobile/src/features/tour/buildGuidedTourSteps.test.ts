import { buildGuidedTourSteps } from './buildGuidedTourSteps';

const roomId = '00000000-0000-4000-8000-000000000001';

describe('buildGuidedTourSteps', () => {
  it('returns an empty step list for a room with no exhibits', () => {
    expect(buildGuidedTourSteps({ id: roomId, exhibits: [] })).toEqual([]);
  });

  it('orders steps by authored displayOrder then exhibit id without mutating room.exhibits', () => {
    const exhibits = [
      { id: 'exhibit-c', displayOrder: 20 },
      { id: 'exhibit-b', displayOrder: 5 },
      { id: 'exhibit-a', displayOrder: 20 },
      { id: 'exhibit-neg', displayOrder: -1 },
    ];
    const snapshot = exhibits.map((item) => ({ ...item }));

    const steps = buildGuidedTourSteps({ id: roomId, exhibits });

    expect(steps).toEqual([
      { roomId, exhibitId: 'exhibit-neg' },
      { roomId, exhibitId: 'exhibit-b' },
      { roomId, exhibitId: 'exhibit-a' },
      { roomId, exhibitId: 'exhibit-c' },
    ]);
    expect(exhibits).toEqual(snapshot);
  });

  it('places non-finite displayOrder items deterministically after finite authored orders', () => {
    const exhibits = [
      { id: 'undef-item', displayOrder: undefined },
      { id: 'nan-item', displayOrder: Number.NaN },
      { id: 'first-item', displayOrder: 1 },
    ];

    expect(buildGuidedTourSteps({ id: roomId, exhibits })).toEqual([
      { roomId, exhibitId: 'first-item' },
      { roomId, exhibitId: 'nan-item' },
      { roomId, exhibitId: 'undef-item' },
    ]);
  });

  it('preserves stable exhibit IDs across localized copy changes and keeps outside-room exhibits for blocked 3D parity', () => {
    const original = {
      id: roomId,
      exhibits: [
        { id: 'inside-1', displayOrder: 1, title: 'Trống đồng', isOutsideRoom: false },
        { id: 'outside-2', displayOrder: 2, title: 'Tượng ngoài biên', isOutsideRoom: true },
      ],
    };
    const translated = {
      id: roomId,
      exhibits: original.exhibits.map((item) => ({
        ...item,
        title: `Translated ${item.id}`,
      })),
    };

    const steps = buildGuidedTourSteps(original);
    expect(steps).toEqual([
      { roomId, exhibitId: 'inside-1' },
      { roomId, exhibitId: 'outside-2' },
    ]);
    expect(buildGuidedTourSteps(translated)).toEqual(steps);
  });
});
