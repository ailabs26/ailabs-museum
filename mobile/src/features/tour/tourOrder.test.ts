import { isOrderChanged, moveItem, sortForTour, type TourOrderItem } from './tourOrder';

const item = (id: string, displayOrder?: number): TourOrderItem => ({ id, displayOrder });

describe('sortForTour', () => {
  it('orders finite displayOrder ascending (including negative and zero) with id tie-breaker', () => {
    const input = [
      item('exhibit-c', 2),
      item('exhibit-z', -5),
      item('exhibit-b', 0),
      item('exhibit-a', 2),
      item('exhibit-m', 0),
    ];

    expect(sortForTour(input).map((entry) => entry.id)).toEqual([
      'exhibit-z',
      'exhibit-b',
      'exhibit-m',
      'exhibit-a',
      'exhibit-c',
    ]);
  });

  it('places undefined, NaN, and infinite displayOrder items deterministically after finite items', () => {
    const mixed = [
      item('nan-b', Number.NaN),
      item('finite-2', 2),
      item('undef-a', undefined),
      item('inf-pos', Number.POSITIVE_INFINITY),
      item('finite-1', 1),
      item('inf-neg', Number.NEGATIVE_INFINITY),
      item('nan-a', Number.NaN),
    ];

    expect(sortForTour(mixed).map((entry) => entry.id)).toEqual([
      'finite-1',
      'finite-2',
      'inf-neg',
      'inf-pos',
      'nan-a',
      'nan-b',
      'undef-a',
    ]);
  });

  it('maintains strict weak ordering regardless of input permutation when NaN and undefined are mixed', () => {
    const base = [
      item('b', Number.NaN),
      item('a', 10),
      item('c', 1),
      item('d', undefined),
    ];
    const expectedIds = ['c', 'a', 'b', 'd'];

    expect(sortForTour(base).map((entry) => entry.id)).toEqual(expectedIds);
    expect(sortForTour([...base].reverse()).map((entry) => entry.id)).toEqual(expectedIds);
    expect(sortForTour([base[1]!, base[3]!, base[0]!, base[2]!]).map((entry) => entry.id)).toEqual(
      expectedIds,
    );
  });

  it('does not mutate the input array and always returns a fresh array reference', () => {
    const empty: TourOrderItem[] = [];
    const list = [item('c', 3), item('a', 1), item('b', 2)];
    const snapshot = list.map((entry) => ({ ...entry }));

    const sortedEmpty = sortForTour(empty);
    const sortedList = sortForTour(list);

    expect(sortedEmpty).toEqual([]);
    expect(sortedEmpty).not.toBe(empty);
    expect(sortedList.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
    expect(sortedList).not.toBe(list);
    expect(list).toEqual(snapshot);
  });
});

describe('moveItem', () => {
  const list = ['a', 'b', 'c', 'd'];

  it('moves an item down and up without mutating the source list', () => {
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(list, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(list).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns a shallow copy for no-op, out-of-range, or non-integer indices', () => {
    for (const [from, to] of [
      [1, 1],
      [-1, 2],
      [0, 4],
      [1.5, 2],
      [0, Number.NaN],
    ] as const) {
      const result = moveItem(list, from, to);
      expect(result).toEqual(list);
      expect(result).not.toBe(list);
    }
  });
});

describe('isOrderChanged', () => {
  it('detects sequence or length changes by exhibit id', () => {
    const original = [item('a', 1), item('b', 2)];
    expect(isOrderChanged(original, [item('a', 10), item('b', 20)])).toBe(false);
    expect(isOrderChanged(original, [item('b', 2), item('a', 1)])).toBe(true);
    expect(isOrderChanged(original, [item('a', 1)])).toBe(true);
  });
});
