import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DisplayText } from '@/components/ui/DisplayText';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { useT } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { isWaitingForNetwork } from '@/features/catalogue/room-queries';
import { usePullRefresh } from '@/hooks/usePullRefresh';
import { PostCard } from './PostCards';
import { usePostList } from './usePosts';

/** Tab Bài viết: bài mới nhất nổi bật, các bài sau tự tải thêm khi cuộn. */
export function PostListScreen() {
  const t = useT();
  const theme = useCatalogueTheme();
  const query = usePostList();
  const { refreshing, onRefresh } = usePullRefresh(query.refetch);
  // Bài mới đăng giữa hai lần tải trang có thể đẩy một bài sang cả hai trang.
  const posts = [...new Map(query.data?.pages.flatMap((page) => page.items).map((post) => [post.slug, post])).values()];

  const empty = isWaitingForNetwork(query) ? (
    <CatalogueFeedback kind="offline"
      title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')} />
  ) : query.isPending ? (
    <CatalogueFeedback kind="loading" skeleton="exhibit" title={t('ui.mobile.posts.loading', 'Đang tải bài viết…')} />
  ) : query.isError ? (
    <CatalogueFeedback kind="error" title={t('ui.posts.error', 'Chưa tải được bài viết. Hãy thử lại sau.')} onRetry={() => void query.refetch()} />
  ) : (
    <CatalogueFeedback kind="empty" title={t('ui.posts.empty', 'Chưa có bài viết nào. Hãy quay lại sau nhé.')} />
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.screen, { backgroundColor: theme.background }]}>
      <FlatList
        testID="post-list"
        data={posts}
        keyExtractor={(post) => post.slug}
        renderItem={({ item, index }) => <PostCard post={item} variant={index === 0 ? 'lead' : 'row'} />}
        ListHeaderComponent={(
          <View style={styles.header}>
            <DisplayText testID="posts-heading">{t('ui.posts.title', 'Bài viết')}</DisplayText>
            <Text style={[theme.type.body, styles.intro, { color: theme.muted }]}>
              {t('ui.posts.intro', 'Câu chuyện phía sau hiện vật, ghi chép từ các phòng trưng bày và tin tức của bảo tàng.')}
            </Text>
          </View>
        )}
        ListEmptyComponent={empty}
        ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={theme.bronze} style={styles.footer} />
          : query.isFetchNextPageError ? (
            <EditorialButton variant="outline" size="compact" iconLeft="refresh" label={t('ui.common.retry', 'Thử lại')}
              onPress={() => void query.fetchNextPage()} style={styles.footer} />
          ) : null}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetching && !query.isFetchNextPageError) void query.fetchNextPage();
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={theme.bronze} colors={[theme.bronze]} />}
        contentContainerStyle={styles.content}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 700, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 40 },
  header: { gap: 10, paddingTop: 20, paddingBottom: 24 },
  intro: { fontSize: 16, lineHeight: 25 },
  footer: { marginTop: 20, alignSelf: 'center' },
});
