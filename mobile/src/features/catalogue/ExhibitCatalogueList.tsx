import { Image } from 'expo-image';
import { FlatList, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';
import { useI18n } from '@/core/i18n/I18nProvider';
import { resolveAltText } from './exhibit-detail';
import { localizeExhibit } from './localizeContent';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';

/**
 * Danh sách hiện vật 2D của một phòng (MOB-E4-03): thumbnail + tên, cuộn mượt bằng FlatList.
 * Ảnh tải lười qua expo-image; chạm một item gọi `onSelect(exhibitId)`.
 */
export function ExhibitCatalogueList({
  exhibits,
  onSelect,
}: {
  exhibits: readonly PublicRoomExhibitPayload[];
  onSelect: (exhibitId: string) => void;
}) {
  const theme = useTheme();
  const { locale } = useI18n();
  const ordered = exhibits.map((item) => localizeExhibit(item, locale))
    .sort((a, b) => a.displayOrder - b.displayOrder);

  return (
    <FlatList
      data={ordered}
      keyExtractor={(item) => item.id}
      contentContainerStyle={{ gap: theme.spacing.sm, padding: theme.spacing.md }}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.name}
          onPress={() => onSelect(item.id)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.md,
            padding: theme.spacing.sm,
            borderRadius: theme.radius.md,
            backgroundColor: theme.colors.surface,
            borderWidth: 1,
            borderColor: theme.colors.border,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Image
            // Ảnh trang trí trong danh sách — nội dung chính là tên; ẩn khỏi trình đọc để tránh đọc lặp.
            accessibilityElementsHidden
            importantForAccessibility="no"
            source={item.image ? { uri: item.image.url } : undefined}
            contentFit="cover"
            style={{
              width: 56,
              height: 56,
              borderRadius: theme.radius.sm,
              backgroundColor: theme.colors.background,
            }}
            alt={resolveAltText(item.image, locale, item.name)}
          />
          <View style={{ flex: 1 }}>
            <AppText variant="label">{item.name}</AppText>
            {item.description ? (
              <AppText variant="caption" color="textMuted" numberOfLines={2}>
                {item.description}
              </AppText>
            ) : null}
          </View>
        </Pressable>
      )}
    />
  );
}
