import { Image, type ImageContentFit } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { pickImageUrl, type ImageVariantSource } from './imageVariant';
import { VisitorIcon } from './VisitorIcon';

/**
 * Ảnh dùng chung: tải bản thu nhỏ vừa khung (`layoutWidth` tính bằng dp), có lớp nền mờ của chính ảnh khi
 * hiển thị trọn vẹn, và giữ khung với ký hiệu ảnh khi thiếu hoặc lỗi.
 * `alt` rỗng nghĩa là ảnh trang trí, trình đọc màn hình bỏ qua.
 */
export function MuseumImage({ image, layoutWidth, alt = '', contentFit = 'cover', backdrop = false, style, testID }: {
  image?: ImageVariantSource | null;
  layoutWidth: number;
  alt?: string;
  contentFit?: ImageContentFit;
  /** Lót bản mờ của ảnh phía sau, dùng với `contentFit="contain"`. */
  backdrop?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const theme = useCatalogueTheme();
  const uri = image?.url.trim() ? pickImageUrl(image, layoutWidth) : undefined;
  const [failedUri, setFailedUri] = useState<string>();
  const failed = !uri || failedUri === uri;
  return (
    <View style={[styles.frame, { backgroundColor: theme.sand }, style]}>
      {failed ? (
        <View testID={testID ? `${testID}-fallback` : undefined} style={styles.fallback}>
          <VisitorIcon name="image-outline" color={theme.muted} size={28} />
        </View>
      ) : (
        <>
          {backdrop ? (
            <Image source={{ uri }} accessible={false} contentFit="cover" blurRadius={40} cachePolicy="disk"
              style={[StyleSheet.absoluteFill, styles.backdrop]} />
          ) : null}
          <Image
            testID={testID}
            source={{ uri }}
            alt={alt}
            accessible={Boolean(alt)}
            contentFit={contentFit}
            recyclingKey={uri}
            cachePolicy="disk"
            transition={200}
            onError={() => setFailedUri(uri)}
            style={StyleSheet.absoluteFill}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden' },
  fallback: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  backdrop: { opacity: 0.45 },
});
