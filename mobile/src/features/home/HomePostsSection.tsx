import { StyleSheet, View } from 'react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useT } from '@/core/i18n/I18nProvider';
import { PostCard } from '@/features/posts/PostCards';
import { useLatestPosts } from '@/features/posts/usePosts';

/** Bài viết mới nhất; chưa có bài hoặc không tải được thì ẩn cả mục. */
export function HomePostsSection({ index }: { index?: number }) {
  const t = useT();
  const posts = useLatestPosts().data?.items;
  if (!posts?.length) return null;
  return (
    <View testID="home-posts" style={styles.section}>
      <SectionHeader index={index} eyebrow={t('ui.posts.title', 'Bài viết')} title={t('ui.mobile.home.posts-title', 'Chuyện từ bảo tàng')}
        actionLabel={t('ui.mobile.common.see-all', 'Xem tất cả')} actionHref="/posts" />
      {posts.map((post, at) => <PostCard key={post.slug} post={post} variant={at === 0 ? 'lead' : 'row'} />)}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: 14 } });
