import { fireEvent, render, screen } from '@testing-library/react-native';
import { FlatList, StyleSheet } from 'react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { ExhibitCatalogueList, gridCardWidth } from './ExhibitCatalogueList';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  return { Image: (props: Record<string, unknown>) => <View {...props} /> };
});

const wrap = (node: React.ReactNode) => <ThemeProvider>{node}</ThemeProvider>;

const make = (id: string, name: string, order: number): PublicRoomExhibitPayload => ({
  id,
  roomId: 'r1',
  displayOrder: order,
  name,
  description: 'Mô tả',
  placeholderShape: 'box',
  placeholderColor: '#fff',
});

describe('ExhibitCatalogueList', () => {
  it('sorts by order and then id without mutating the cached data, and selects once', () => {
    const onSelect = jest.fn();
    const exhibits = Object.freeze([
      make('z', 'Hiện vật Z', 1), make('b', 'Hiện vật B', 2), make('a', 'Hiện vật A', 1),
    ]);
    render(
      wrap(
        <ExhibitCatalogueList
          exhibits={exhibits}
          onSelect={onSelect}
        />,
      ),
    );
    const items = screen.getAllByRole('button');
    expect(items.map((item) => item.props.accessibilityLabel)).toEqual(['Hiện vật A', 'Hiện vật Z', 'Hiện vật B']);
    expect(exhibits.map((item) => item.id)).toEqual(['z', 'b', 'a']);
    fireEvent.press(screen.getByRole('button', { name: 'Hiện vật A' }));
    expect(onSelect).toHaveBeenCalledWith('a');
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('renders a two-column grid with equal card widths and keeps list order', () => {
    const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
    const exhibits = [make('a', 'Hiện vật A', 0), make('b', 'Hiện vật B', 1), make('c', 'Hiện vật C', 2)];
    render(wrap(<ExhibitCatalogueList exhibits={exhibits} onSelect={jest.fn()} layout="grid" />));
    expect(screen.getByTestId('catalogue-list-grid')).toBeOnTheScreen();
    expect(screen.UNSAFE_getByType(FlatList).props.numColumns).toBe(2);
    expect(screen.getAllByRole('button').map((item) => item.props.accessibilityLabel))
      .toEqual(['Hiện vật A', 'Hiện vật B', 'Hiện vật C']);
    let shell = screen.getByTestId('catalogue-exhibit-c').parent;
    while (shell && StyleSheet.flatten(shell.props.style)?.width === undefined) shell = shell.parent;
    expect(StyleSheet.flatten(shell?.props.style)).toMatchObject({ width: gridCardWidth(390) });
    dimensions.mockRestore();
  });

  it('falls back to a single column when text is scaled up', () => {
    const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1.6 });
    render(wrap(<ExhibitCatalogueList exhibits={[make('a', 'Hiện vật A', 0)]} onSelect={jest.fn()} layout="grid" />));
    expect(screen.getByTestId('catalogue-list-list')).toBeOnTheScreen();
    expect(screen.UNSAFE_getByType(FlatList).props.numColumns).toBe(1);
    dimensions.mockRestore();
  });

  it.each([
    { fontScale: 1, columns: 2, lines: 2 },
    { fontScale: 1.3, columns: 2, lines: 2 },
    { fontScale: 2, columns: 1, lines: undefined },
  ])('keeps the full exhibit name and save state at font scale $fontScale', ({ fontScale, columns, lines }) => {
    const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
    try {
      const title = 'Bình hoa lam vẽ thiên nga và họa tiết cánh sen';
      render(wrap(<ExhibitCatalogueList exhibits={[make('a', title, 0)]} onSelect={jest.fn()}
        layout="grid" isSaved={() => true} onToggleSave={jest.fn()} />));
      expect(screen.UNSAFE_getByType(FlatList).props.numColumns).toBe(columns);
      expect(screen.getByText(title).props.numberOfLines).toBe(lines);
      expect(screen.getByRole('button', { name: title })).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: `Bỏ lưu ${title}`, selected: true })).toBeOnTheScreen();
    } finally {
      dimensions.mockRestore();
    }
  });

  it('computes grid card widths from the window, capped for tablets', () => {
    expect(gridCardWidth(390)).toBe(173);
    expect(gridCardWidth(1024)).toBe(gridCardWidth(600));
    expect(gridCardWidth(1024) * 2 + 12 + 32).toBeLessThanOrEqual(600);
  });

  it('keeps a 150-exhibit catalogue virtualized', () => {
    const exhibits = Array.from({ length: 150 }, (_, index) => make(String(index), `Hiện vật ${index}`, index));
    render(wrap(<ExhibitCatalogueList exhibits={exhibits} onSelect={jest.fn()} />));
    expect(screen.UNSAFE_getByType(FlatList).props.data).toHaveLength(150);
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Hiện vật 149' })).toBeNull();
  });
});
