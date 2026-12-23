import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CatalogueAction, CatalogueHero, CataloguePageHeader, CatalogueSurface } from './CatalogueSurface';
import { getCatalogueTheme } from './catalogueTheme';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);

it('renders the hero, leaves out missing copy, and keeps the action accessible', () => {
  const retry = jest.fn();
  render(
    <SafeAreaProvider>
      <CatalogueSurface>
        <CatalogueHero title="Tên phòng" description="   " eyebrow="AURA MUSEUM">
          <Text>Hai hiện vật</Text>
          <CatalogueAction label="Thử lại" onPress={retry} variant="on-hero" />
        </CatalogueHero>
      </CatalogueSurface>
    </SafeAreaProvider>,
  );
  expect(screen.getByRole('header', { name: 'Tên phòng' })).toBeOnTheScreen();
  expect(screen.getByText('Hai hiện vật')).toBeOnTheScreen();
  expect(screen.queryByText(' ', { exact: true })).toBeNull();
  expect(screen.queryByTestId('catalogue-hero-motif')).toBeNull();
  const action = screen.getByRole('button', { name: 'Thử lại' });
  expect(StyleSheet.flatten(action.props.style)).toMatchObject({ minHeight: 48 });
  fireEvent.press(action);
  expect(retry).toHaveBeenCalledTimes(1);
});

it('renders the light editorial page header with bronze eyebrow and muted copy', () => {
  const theme = getCatalogueTheme('light');
  render(
    <SafeAreaProvider>
      <CatalogueSurface>
        <CataloguePageHeader testID="page-heading" eyebrow="Aura Museum" title="Danh sách phòng" description="Chọn một phòng">
          <Text>12 hiện vật</Text>
        </CataloguePageHeader>
      </CatalogueSurface>
    </SafeAreaProvider>,
  );
  const heading = screen.getByRole('header', { name: 'Danh sách phòng' });
  expect(heading.props.testID).toBe('page-heading');
  expect(StyleSheet.flatten(heading.props.style)).toMatchObject({ color: theme.ink });
  expect(StyleSheet.flatten(screen.getByText('AURA MUSEUM').props.style)).toMatchObject({ color: theme.bronzeText });
  expect(StyleSheet.flatten(screen.getByText('Chọn một phòng').props.style)).toMatchObject({ color: theme.muted });
  expect(screen.getByText('12 hiện vật')).toBeOnTheScreen();
});
