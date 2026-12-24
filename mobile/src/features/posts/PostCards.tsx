import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { MuseumImage } from '@/components/ui/MuseumImage';
import { formatDate, formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import type { PostCard as PostCardData } from './postsApi';

/** "24 tháng 12, 2026 · 5 phút đọc" */
export function usePostMeta(post: Pick<PostCardData, 'publishedAt' | 'readingMinutes'>): string {
  const { locale, t } = useI18n();
  return [
    post.publishedAt ? formatDate(post.publishedAt, locale) : null,
    t('ui.posts.reading-minutes', '{n} phút đọc', { n: formatNumber(post.readingMinutes, locale) }),
  ].filter(Boolean).join(' · ');
}

/** `lead` là bài mở đầu với ảnh lớn; `row` là bài trong danh sách. */
export function PostCard({ post, variant = 'row' }: { post: PostCardData; variant?: 'lead' | 'row' }) {
  const theme = useCatalogueTheme();
  const { width } = useWindowDimensions();
  const meta = usePostMeta(post);
  const lead = variant === 'lead';
  return (
    <Link href={{ pathname: '/posts/[slug]', params: { slug: post.slug } }} asChild>
      <Pressable testID={`post-${post.slug}`} accessibilityRole="link" accessibilityLabel={`${post.title}. ${meta}`}
        style={{ ...(lead ? styles.lead : styles.row), borderBottomColor: theme.hairline }}>
        <MuseumImage image={post.cover ? { url: post.cover.url } : null} layoutWidth={lead ? Math.min(width, 700) : 112}
          style={lead ? styles.leadImage : styles.rowImage} />
        <View style={lead ? styles.leadCopy : styles.rowCopy}>
          <Text style={[theme.type.label, styles.meta, { color: theme.bronzeText }]}>{meta}</Text>
          <Text numberOfLines={3} style={[theme.type.display, lead ? styles.leadTitle : styles.rowTitle, { color: theme.ink }]}>{post.title}</Text>
          {lead && post.excerpt ? (
            <Text numberOfLines={3} style={[theme.type.body, styles.excerpt, { color: theme.muted }]}>{post.excerpt}</Text>
          ) : null}
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  lead: { gap: 16, paddingBottom: 24, borderBottomWidth: 1 },
  leadImage: { width: '100%', aspectRatio: 4 / 3, borderRadius: 2 },
  leadCopy: { gap: 8 },
  leadTitle: { fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  excerpt: { fontSize: 16, lineHeight: 25 },
  row: { flexDirection: 'row', gap: 16, paddingVertical: 16, borderBottomWidth: 1 },
  rowImage: { width: 112, height: 112, borderRadius: 2 },
  rowCopy: { flex: 1, gap: 6, justifyContent: 'center' },
  rowTitle: { fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  meta: { fontSize: 12, lineHeight: 17, letterSpacing: 0.3 },
});
