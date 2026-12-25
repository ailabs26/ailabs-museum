import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SRGBColorSpace, TextureLoader, type Texture } from 'three';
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
function Print({ id, publish, children, ready = true }: {
  id: string; publish: Publish; children: ReactNode; ready?: boolean;
}) {
  const ref = useRef<View>(null);
  const [laidOut, setLaidOut] = useState(false);
  useEffect(() => {
    if (!laidOut || !ready) return;
    let disposed = false;
    let texture: Texture | undefined;
    let release: (() => void) | undefined;
    async function draw() {
      // Load only after layout so older native builds can still use the scene and 2D list.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { captureRef, releaseCapture } = require('react-native-view-shot') as typeof import('react-native-view-shot');
      if (disposed || !ref.current) return;
      const uri = await captureRef(ref, { format: 'png', result: 'tmpfile' });
      if (disposed) return releaseCapture(uri);
      release = () => releaseCapture(uri);
      texture = await new TextureLoader().loadAsync(uri);
      if (disposed) return texture.dispose();
      texture.colorSpace = SRGBColorSpace;
      publish(id, texture);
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
      if (texture) {
        publish(id);
        texture.dispose();
      }
      release?.();
    };
  }, [laidOut, id, publish, ready]);
  return <View ref={ref} collapsable={false} onLayout={() => setLaidOut(true)} style={styles.print}>{children}</View>;
}

export function GalleryPrints({ displays, selectedId, publish }: {
  displays: readonly MuseumDisplay[]; selectedId: string | null; publish: Publish;
}) {
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.sheet}>
    {displays.filter(d => !d.isOutsideRoom).map(({ id, title }) => {
      const selected = id === selectedId;
      return <Print key={JSON.stringify([id, title, selected])} id={id} publish={publish}>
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
  label: { height: 64, justifyContent: 'center', paddingHorizontal: 12, borderColor: '#d8ba86', borderWidth: 2 },
  title: { color: '#fff1cf', fontFamily: 'serif', fontSize: 15, textAlign: 'center' },
});
