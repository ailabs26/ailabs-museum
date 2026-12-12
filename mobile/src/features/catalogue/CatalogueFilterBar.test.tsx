import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { CatalogueFilterBar } from './CatalogueFilterBar';

function setup(overrides: Partial<Parameters<typeof CatalogueFilterBar>[0]> = {}) {
  const props = {
    filter: 'all' as const, onFilterChange: jest.fn(), layout: 'grid' as const, onLayoutChange: jest.fn(),
    query: '', onQueryChange: jest.fn(), ...overrides,
  };
  render(<CatalogueFilterBar {...props} />);
  return props;
}

it('marks the active filter and changes filters through 48dp chips', () => {
  const props = setup({ filter: 'audio' });
  expect(screen.getByRole('button', { name: 'Có thuyết minh' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'Tất cả' })).not.toBeSelected();
  for (const name of ['Tất cả', 'Có thuyết minh', 'Có 3D/AR', 'Điểm khám phá']) {
    expect(StyleSheet.flatten(screen.getByRole('button', { name }).props.style)).toMatchObject({ minHeight: 48 });
  }
  fireEvent.press(screen.getByRole('button', { name: 'Có 3D/AR' }));
  expect(props.onFilterChange).toHaveBeenLastCalledWith('model');
  fireEvent.press(screen.getByRole('button', { name: 'Điểm khám phá' }));
  expect(props.onFilterChange).toHaveBeenLastCalledWith('hotspots');
});

it('switches between grid and list with a selected state', () => {
  const props = setup({ layout: 'list' });
  expect(screen.getByRole('button', { name: 'Dạng danh sách' })).toBeSelected();
  fireEvent.press(screen.getByRole('button', { name: 'Dạng lưới' }));
  expect(props.onLayoutChange).toHaveBeenCalledWith('grid');
  expect(StyleSheet.flatten(screen.getByTestId('catalogue-layout-grid').props.style)).toMatchObject({ minWidth: 48, minHeight: 48 });
});

it('searches within the room and only offers clearing when there is a query', () => {
  const props = setup();
  expect(screen.queryByRole('button', { name: 'Xóa từ khóa' })).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Tìm trong phòng này'), 'gốm');
  expect(props.onQueryChange).toHaveBeenLastCalledWith('gốm');

  screen.unmount();
  const filled = setup({ query: 'gốm' });
  fireEvent.press(screen.getByRole('button', { name: 'Xóa từ khóa' }));
  expect(filled.onQueryChange).toHaveBeenLastCalledWith('');
});
