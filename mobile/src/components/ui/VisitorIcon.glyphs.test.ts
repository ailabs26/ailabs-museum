import glyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json';
import { VISITOR_GLYPHS } from './VisitorIcon';

it('only declares glyphs that exist in the bundled Ionicons font', () => {
  const missing = VISITOR_GLYPHS.filter((name) => !(name in glyphMap));
  expect(missing).toEqual([]);
});
