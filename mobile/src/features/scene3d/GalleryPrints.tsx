import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SRGBColorSpace, TextureLoader, type Texture } from 'three';
import { appConfig } from '@/config/env';
import { wallStories } from './galleryWallMedia';
import type { GalleryTheme } from './galleryTheme';
import type { MuseumDisplay } from './museumTypes';

type Publish = (id: string, texture?: Texture) => void;
export const GalleryPrintContext = createContext<ReadonlyMap<string, Texture>>(new Map());

export function useGalleryPrints() {
  const [prints, setPrints] = useState(() => new Map<string, Texture>());
  const publish = useCallback<Publish>((id, texture) => {
    setPrints(previous => {
      if (previous.get(id) === texture) return previous;
      const next = new Map(previous);
      if (texture) next.set(id, texture);
      else next.delete(id);
      return next;
    });
  }, []);
  return { prints, publish };
}

export function useGalleryPrint(id: string) {
  return useContext(GalleryPrintContext).get(id);
}

// Only the public caption view is rasterized, never the screen or the GL surface.
// Keep the temporary PNG until EXGL is done with the texture's localUri.
function Print({ id, version = id, publish, children, ready = true }: {
  id: string; version?: string; publish: Publish; children: ReactNode; ready?: boolean;
}) {
  const ref = useRef<View>(null);
  const discardRef = useRef<(() => void) | null>(null);
  const [laidOut, setLaidOut] = useState<string>();
  useEffect(() => () => {
    if (!discardRef.current) return;
    publish(id);
    discardRef.current();
    discardRef.current = null;
  }, [id, publish]);
  useEffect(() => {
    if (laidOut !== version || !ready) return;
    let disposed = false;
    let release: (() => void) | undefined;
    async function draw() {
      // Load only after layout so older native builds can still use the scene and 2D list.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { captureRef, releaseCapture } = require('react-native-view-shot') as typeof import('react-native-view-shot');
      if (disposed || !ref.current) return;
      const uri = await captureRef(ref, { format: 'png', result: 'tmpfile' });
      if (disposed) return releaseCapture(uri);
      release = () => releaseCapture(uri);
      const texture = await new TextureLoader().loadAsync(uri);
      if (disposed) return texture.dispose();
      texture.colorSpace = SRGBColorSpace;
      publish(id, texture);
      // The previous print stays visible until its replacement is ready.
      discardRef.current?.();
      const releaseShown = release;
      release = undefined;
      discardRef.current = () => { texture.dispose(); releaseShown(); };
    }
    const frame = requestAnimationFrame(() => {
      // A missing font/image or native module must not take down the gallery.
      void draw().catch(() => {
        release?.();
        release = undefined;
      });
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      release?.();
    };
  }, [laidOut, id, version, publish, ready]);
  return <View key={version} ref={ref} collapsable={false} onLayout={() => setLaidOut(version)} style={styles.print}>{children}</View>;
}

function WallPrint({ story, theme, publish }: {
  story: ReturnType<typeof wallStories>[number]; theme: GalleryTheme; publish: Publish;
}) {
  const [loaded, setLoaded] = useState(false);
  return <Print id={story.id} ready={loaded} publish={publish}>
    <View style={[styles.panel, { backgroundColor: theme.panel }]}>
      <View style={[styles.frame, { borderColor: theme.metal }]} />
      <Image source={{ uri: story.url }} resizeMode="contain" fadeDuration={0} style={styles.image} onLoad={() => setLoaded(true)} />
      <View style={[styles.rule, { backgroundColor: theme.accent }]} />
      <Text numberOfLines={2} allowFontScaling={false} style={[styles.caption, { color: theme.light }]}>{story.title}</Text>
      <Text numberOfLines={1} allowFontScaling={false} style={[styles.author, { color: theme.light }]}>{story.author}</Text>
    </View>
  </Print>;
}

export function GalleryPrints({ displays, selectedId, publish, theme, low }: {
  displays: readonly MuseumDisplay[]; selectedId: string | null; publish: Publish;
  theme: GalleryTheme; low: boolean;
}) {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.sheet}>
    {wallStories(theme, displays, low, appConfig.apiUrl).map(story =>
      <WallPrint key={JSON.stringify(story)} story={story} theme={theme} publish={publish} />)}
    {displays.filter(d => !d.isOutsideRoom).map(({ id, title }) => {
      const selected = id === selectedId;
      return <Print key={id} id={id} version={JSON.stringify([title, selected])} publish={publish}>
        <View style={[styles.label, { backgroundColor: selected ? '#235149' : '#271f19' }]}>
          <Text numberOfLines={1} allowFontScaling={false} style={styles.title}>{title}</Text>
        </View>
      </Print>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', top: 0, left: 0, width: 256, height: 320, opacity: 0 },
  print: { position: 'absolute', left: 0, top: 0, width: 256 },
  panel: { height: 320, alignItems: 'center' },
  frame: { position: 'absolute', top: 6, left: 6, width: 244, height: 308, borderWidth: 1.5 },
  image: { width: 229, height: 204, marginTop: 20.5 },
  rule: { width: 49, height: 1.5, marginTop: 13 },
  caption: { marginTop: 10, maxWidth: 226, lineHeight: 16, fontSize: 13, fontFamily: 'serif', textAlign: 'center' },
  author: { position: 'absolute', top: 289, maxWidth: 220, fontSize: 9, fontFamily: 'serif' },
  label: { height: 64, justifyContent: 'center', paddingHorizontal: 12, borderColor: '#d8ba86', borderWidth: 2 },
  title: { color: '#fff1cf', fontFamily: 'serif', fontSize: 15, textAlign: 'center' },
});
