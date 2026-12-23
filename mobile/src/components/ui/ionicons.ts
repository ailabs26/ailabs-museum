import createIconSet from '@expo/vector-icons/createIconSet';
import font from '@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf';
import { VISITOR_GLYPHS } from './visitorGlyphs';

/** Như `@expo/vector-icons/Ionicons` (cùng font, cùng tên họ) nhưng chỉ có các icon app dùng. */
export const Ionicons = createIconSet(VISITOR_GLYPHS, 'ionicons', font);
