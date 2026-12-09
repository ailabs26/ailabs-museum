import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CatalogueAction, CatalogueHero, CatalogueSurface } from './CatalogueSurface';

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
