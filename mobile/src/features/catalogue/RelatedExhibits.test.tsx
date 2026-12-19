import { fireEvent, render, screen } from '@testing-library/react-native';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { pickRelatedExhibits, RelatedExhibits, relatedCardWidth } from './RelatedExhibits';

jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const make = (id: string, order: number): PublicRoomExhibitPayload => ({
  id, roomId: 'r', displayOrder: order, name: `Hiện vật ${id}`, description: '',
  placeholderShape: 'box', placeholderColor: '#fff',
});

it('picks other exhibits of the room in display order, capped at ten', () => {
  const exhibits = Array.from({ length: 13 }, (_, index) => make(`e${index}`, 12 - index));
  const related = pickRelatedExhibits(exhibits, 'e12');
  expect(related).toHaveLength(10);
  expect(related[0]?.id).toBe('e11');
  expect(related.some((item) => item.id === 'e12')).toBe(false);
});

it('opens a related exhibit and hides itself when the room has nothing else', () => {
  const onSelect = jest.fn();
  const { rerender } = render(
    <RelatedExhibits exhibits={[make('a', 0), make('b', 1)]} currentId="a" roomSlug="gom" onSelect={onSelect} />,
  );
  expect(screen.getByRole('header', { name: 'Hiện vật khác trong phòng này' })).toBeOnTheScreen();
  fireEvent.press(screen.getByRole('button', { name: 'Hiện vật b' }));
  expect(onSelect).toHaveBeenCalledWith('b');
  expect(screen.queryByRole('button', { name: 'Hiện vật a' })).toBeNull();

  rerender(<RelatedExhibits exhibits={[make('a', 0)]} currentId="a" roomSlug="gom" onSelect={onSelect} />);
  expect(screen.queryByTestId('related-exhibits')).toBeNull();
});

it('sizes related cards from the content column', () => {
  expect(relatedCardWidth(390)).toBe(203);
  expect(relatedCardWidth(1024)).toBe(312);
});
