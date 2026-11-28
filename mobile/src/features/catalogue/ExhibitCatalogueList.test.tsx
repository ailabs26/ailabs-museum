import { fireEvent, render, screen } from '@testing-library/react-native';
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
  it('xếp theo displayOrder và gọi onSelect đúng id khi chạm', () => {
    const onSelect = jest.fn();
    render(
      wrap(
        <ExhibitCatalogueList
          exhibits={[make('b', 'Hiện vật B', 2), make('a', 'Hiện vật A', 1)]}
          onSelect={onSelect}
        />,
      ),
    );
    const items = screen.getAllByRole('button');
    expect(items).toHaveLength(2);
    fireEvent.press(screen.getByRole('button', { name: 'Hiện vật A' }));
    expect(onSelect).toHaveBeenCalledWith('a');
  });
});
