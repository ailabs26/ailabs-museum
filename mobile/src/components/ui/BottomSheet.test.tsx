import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { BottomSheet } from './BottomSheet';

jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);

it('bảng cao co lại theo chỗ còn trống khi bàn phím mở, không tràn khỏi màn hình', () => {
  render(<BottomSheet visible onClose={() => undefined} title="Trợ lý" height="tall" testID="sheet"><Text>Nội dung</Text></BottomSheet>);
  const style = StyleSheet.flatten(screen.getByTestId('sheet').props.style);
  expect(style).toMatchObject({ flexShrink: 1, maxHeight: '100%' });
});
