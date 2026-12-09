import { fireEvent, render, screen } from '@testing-library/react-native';
import { FlatList } from 'react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { ExhibitCatalogueList } from './ExhibitCatalogueList';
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

  it('keeps a 150-exhibit catalogue virtualized', () => {
    const exhibits = Array.from({ length: 150 }, (_, index) => make(String(index), `Hiện vật ${index}`, index));
    render(wrap(<ExhibitCatalogueList exhibits={exhibits} onSelect={jest.fn()} />));
    expect(screen.UNSAFE_getByType(FlatList).props.data).toHaveLength(150);
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Hiện vật 149' })).toBeNull();
  });
});
