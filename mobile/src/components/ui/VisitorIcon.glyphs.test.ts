import glyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json';
import { VISITOR_GLYPHS } from './visitorGlyphs';

it('mã icon rút gọn khớp font Ionicons đi kèm', () => {
  const bundled: Record<string, number> = glyphMap;
  const wrong = Object.entries(VISITOR_GLYPHS).filter(([name, code]) => bundled[name] !== code);
  expect(wrong).toEqual([]);
});
