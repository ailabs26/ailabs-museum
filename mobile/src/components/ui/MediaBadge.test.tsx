import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { getCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { MediaBadge } from './MediaBadge';

const theme = getCatalogueTheme('light');

it('announces a soft bronze capability badge', () => {
  render(<MediaBadge kind="audio" label="Thuyết minh" />);
  const badge = screen.getByLabelText('Thuyết minh');
  expect(badge.props.testID).toBe('media-badge-audio');
  expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBe(theme.bronzeSoft);
  expect(StyleSheet.flatten(screen.getByText('Thuyết minh').props.style).color).toBe(theme.bronzeText);
});

it('uses a dark glass tone over imagery', () => {
  render(<MediaBadge kind="3d" label="3D" tone="overlay" />);
  expect(StyleSheet.flatten(screen.getByText('3D').props.style).color).toBe(theme.onCharcoal);
});
