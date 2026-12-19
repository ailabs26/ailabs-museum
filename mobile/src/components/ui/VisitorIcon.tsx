
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

const tabGlyphs = {
  home: 'home-outline',
  easel: 'easel-outline',
  search: 'search-outline',
  settings: 'settings-outline',
  bookmark: 'bookmark-outline',
} as const;

type TabIcon = keyof typeof tabGlyphs;

/** Glyph Ionicons dùng trong giao diện khách tham quan (Luxury Editorial 2.0). */
export const VISITOR_GLYPHS = [
  'language-outline', 'moon-outline', 'sunny-outline', 'accessibility-outline', 'archive-outline',
  'information-circle-outline', 'checkmark', 'close', 'arrow-forward', 'arrow-back', 'image-outline',
  'chevron-down', 'chevron-up', 'chevron-forward', 'qr-code-outline', 'heart', 'heart-outline',
  'share-outline', 'cube-outline', 'headset-outline', 'sparkles-outline', 'grid-outline', 'list-outline',
  'play', 'pause', 'play-back-outline', 'play-forward-outline', 'time-outline', 'compass-outline', 'expand-outline', 'flash', 'flash-outline',
  'trash-outline', 'search-outline', 'close-circle', 'phone-portrait-outline', 'speedometer-outline',
  'cloud-download-outline', 'cloud-done-outline', 'keypad-outline', 'camera-outline', 'albums-outline',
  'location-outline', 'locate-outline', 'refresh', 'scan-outline', 'bookmark-outline', 'volume-high-outline',
] as const;

export type VisitorIconName = TabIcon | (typeof VISITOR_GLYPHS)[number];

let loading: Promise<boolean> | undefined;
let fontReady = false;

export function VisitorIcon({ name, color, size = 24, focused }: {
  name: VisitorIconName;
  color: string;
  size?: number;
  focused?: boolean;
}) {
  const [ready, setReady] = useState(fontReady);
  useEffect(() => {
    loading ??= Ionicons.loadFont().then(() => {
      fontReady = true;
      return true;
    }, () => false);
    let mounted = true;
    void loading.then((loaded) => {
      if (mounted) setReady(loaded);
    });
    return () => { mounted = false; };
  }, []);
  const glyph = focused === false && name in tabGlyphs ? tabGlyphs[name as TabIcon] : name;
  return (
    <View
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      {ready ? <Ionicons name={glyph} color={color} size={size} allowFontScaling={false} /> : null}
    </View>
  );
}
