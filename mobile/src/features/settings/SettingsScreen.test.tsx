
import { render, screen } from '@testing-library/react-native';
import SettingsScreen from '../../../app/(tabs)/settings';

jest.mock('@/components/ui/VisitorIcon', () => ({ VisitorIcon: () => null }));
jest.mock('./LanguageSettings', () => ({
  LanguageSettings: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text>Language controls</Text>;
  },
}));
jest.mock('./StorageSettings', () => ({
  StorageSettings: () => {
    const { Text } = jest.requireActual('react-native');
    return <Text>Storage controls</Text>;
  },
}));

it('shows the translated settings groups and their existing controls once', () => {
  render(<SettingsScreen />);
  expect(screen.getByRole('header', { name: 'Cài đặt' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Ngôn ngữ' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Bộ nhớ đệm' })).toBeOnTheScreen();
  expect(screen.getAllByText('Language controls')).toHaveLength(1);
  expect(screen.getAllByText('Storage controls')).toHaveLength(1);
  expect(screen.queryByText(/^Môi trường:/)).toBeNull();
});
