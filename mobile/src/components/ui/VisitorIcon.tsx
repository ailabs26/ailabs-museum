
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from './ionicons';
import type { VISITOR_GLYPHS } from './visitorGlyphs';

const tabGlyphs = {
  home: 'home-outline',
  albums: 'albums-outline',
  compass: 'compass-outline',
  newspaper: 'newspaper-outline',
  person: 'person-outline',
} as const;

type TabIcon = keyof typeof tabGlyphs;

export type VisitorIconName = keyof typeof VISITOR_GLYPHS;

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
