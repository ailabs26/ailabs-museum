import { Link } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Screen } from '@/components/layout/Screen';
import { useI18n } from '@/core/i18n/I18nProvider';
import { localizeRoom } from '@/features/catalogue/localizeContent';
import { useTheme } from '@/theme/ThemeProvider';
import { OfflineRoomButton } from '@/features/offline/OfflineRoomButton';
import {
  isWaitingForNetwork,
  useRoomsQuery,
} from '@/features/catalogue/room-queries';

export default function RoomsScreen() {
  const theme = useTheme();
  const { locale, t } = useI18n();
  // Qua react-query: danh sách đã tải được lưu cache và vẫn hiện khi mất mạng (MOB-E12-01).
  const query = useRoomsQuery();
  const rooms = query.data?.map((room) => localizeRoom(room, locale)) ?? [];
  const loading = query.data === undefined && query.isFetching;
  const error =
    query.data || loading
      ? null
      : isWaitingForNetwork(query)
        ? t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')
        : query.isError
          ? t('ui.rooms.load-error', 'Không tải được danh sách phòng')
          : null;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ gap: theme.spacing.md, padding: theme.spacing.md }}>
        <Text
          accessibilityRole="header"
          style={{ color: theme.colors.text, fontSize: theme.fontSize.lg, fontWeight: '700' }}
        >
          {t('ui.mobile.rooms.heading', 'Danh sách phòng')}
        </Text>
        {loading ? (
          <ActivityIndicator
            accessibilityLabel={t('ui.rooms.loading', 'Đang tải danh sách phòng…')}
            color={theme.colors.primary}
          />
        ) : null}
        {error ? (
          <View style={{ gap: theme.spacing.sm }}>
            <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
              {error}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => void query.refetch()}>
              <Text style={{ color: theme.colors.primary }}>{t('ui.common.retry', 'Thử lại')}</Text>
            </Pressable>
          </View>
        ) : null}
        {!loading && !error && rooms.length === 0 ? (
          <Text style={{ color: theme.colors.textMuted }}>{t('ui.rooms.empty', 'Chưa có phòng trưng bày công khai.')}</Text>
        ) : null}
        {!loading && !error
          ? rooms.map((room) => (
              <View key={room.id}>
                <Link
                  href={{ pathname: '/room/[slug]', params: { slug: room.slug } }}
                  accessibilityRole="link"
                  style={{ color: theme.colors.primary, fontSize: theme.fontSize.md }}
                >
                  {room.name}
                </Link>
                <Link
                  href={{ pathname: '/catalogue/[slug]', params: { slug: room.slug } }}
                  accessibilityRole="link"
                  style={{ color: theme.colors.textMuted, fontSize: theme.fontSize.sm }}
                >
                  {t('ui.mobile.rooms.open-catalogue', 'Xem danh sách hiện vật')}
                </Link>
                <OfflineRoomButton slug={room.slug} name={room.name} />
              </View>
            ))
          : null}
      </ScrollView>
    </Screen>
  );
}
