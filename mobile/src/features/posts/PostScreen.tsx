import * as Linking from 'expo-linking';
import { useRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useOptionalToast } from '@/components/feedback/ToastProvider';
import { DisplayText } from '@/components/ui/DisplayText';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { MuseumImage } from '@/components/ui/MuseumImage';
import { VisitorIcon } from '@/components/ui/VisitorIcon';
import { formatNumber } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { CatalogueFeedback } from '@/features/catalogue/CatalogueFeedback';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { isWaitingForNetwork } from '@/features/catalogue/room-queries';
import { AssistantButton } from '@/features/ai/AssistantButton';
import { ReadingControls } from '@/features/reading/ReadingControls';
import { useReading } from '@/features/reading/readingStore';
import { PostComments } from './PostComments';
import { PostContent } from './PostContent';
import { usePostMeta } from './PostCards';
import type { Post } from './postsApi';
import { isPostMissing, useLikePost, usePost } from './usePosts';

/** Một bài viết: ảnh bìa, nội dung, tim, chia sẻ và bình luận. `slug` rỗng = liên kết sai dạng. */
export function PostScreen({ slug }: { slug?: string }) {
  const { t } = useI18n();
  const query = usePost(slug);
  if (slug && query.data) return <Article key={slug} post={query.data} />;

  let feedback;
  if (!slug || isPostMissing(query.error)) {
    feedback = <CatalogueFeedback kind="empty" title={t('ui.posts.not-found', 'Không tìm thấy bài viết')} />;
  } else if (isWaitingForNetwork(query)) {
    feedback = <CatalogueFeedback kind="offline"
      title={t('ui.mobile.offline.not-cached', 'Bạn đang offline và nội dung này chưa được tải trước. Kết nối mạng rồi thử lại.')} />;
  } else if (query.isPending) {
    feedback = <CatalogueFeedback kind="loading" skeleton="room" title={t('ui.mobile.posts.loading', 'Đang tải bài viết…')} />;
  } else {
    feedback = <CatalogueFeedback kind="error" title={t('ui.posts.error', 'Chưa tải được bài viết. Hãy thử lại sau.')}
      onRetry={() => void query.refetch()} />;
  }
  return (
    <ScrollView contentContainerStyle={styles.feedback}>
      {feedback}
      {query.isFetching && slug ? null : (
        <EditorialButton variant="outline" label={t('ui.posts.back', 'Về danh sách bài viết')} href="/posts" replace />
      )}
    </ScrollView>
  );
}

function Article({ post }: { post: Post }) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const toast = useOptionalToast();
  const { width } = useWindowDimensions();
  const reading = useReading();
  const like = useLikePost(post.slug);
  const meta = usePostMeta(post);
  const scroll = useRef<ScrollView>(null);
  const bodyY = useRef(0);
  const commentsY = useRef(0);
  const ratio = post.cover?.width && post.cover.height ? Math.max(post.cover.width / post.cover.height, 0.8) : 4 / 3;

  const share = async () => {
    const url = Linking.createURL(`/posts/${encodeURIComponent(post.slug)}`);
    try {
      await Share.share(Platform.OS === 'ios' ? { title: post.title, message: post.title, url } : { title: post.title, message: `${post.title}\n${url}` });
    } catch {
      toast?.show(t('ui.mobile.detail.share-failed', 'Không chia sẻ được. Vui lòng thử lại.'), 'error');
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={96} style={styles.fill}>
      <ScrollView ref={scroll} testID="post-article" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.article}>
        {post.cover ? (
          <MuseumImage image={{ url: post.cover.url }} alt={post.cover.alt ?? ''} layoutWidth={Math.min(width, 700)}
            style={[styles.cover, { aspectRatio: ratio }]} />
        ) : null}
        <View onLayout={(event) => { bodyY.current = event.nativeEvent.layout.y; }} style={styles.body}>
          <View style={styles.head}>
            <Text style={[theme.type.label, styles.meta, { color: theme.bronzeText }]}>{meta}</Text>
            <DisplayText testID="post-title">{post.title}</DisplayText>
            {post.excerpt ? <Text style={[theme.type.body, styles.lede, { color: theme.muted }]}>{post.excerpt}</Text> : null}
            {post.author ? (
              <Text style={[theme.type.body, styles.meta, { color: theme.muted }]}>
                {t('ui.posts.by', 'Bài viết của')} <Text style={[theme.type.label, { color: theme.ink }]}>{post.author}</Text>
              </Text>
            ) : null}
          </View>
          <ReadingControls />
          <PostContent doc={post.content} scale={reading.enabled ? 1.08 * reading.fontScale : 1} />
          <AssistantButton scope={{ type: 'post', id: post.slug }} />
          <View accessibilityLabel={t('ui.posts.actions', 'Tương tác với bài viết')} style={[styles.actions, { borderColor: theme.hairline }]}>
            <Pressable testID="post-like" accessibilityRole="button" accessibilityState={{ selected: post.liked, disabled: like.isPending }}
              accessibilityLabel={`${post.liked ? t('ui.posts.liked', 'Đã tim') : t('ui.posts.like', 'Tim bài này')} · ${formatNumber(post.likeCount, locale)}`}
              disabled={like.isPending}
              onPress={() => like.mutate(undefined, {
                onError: () => toast?.show(t('ui.mobile.posts.like-failed', 'Chưa lưu được lượt tim. Vui lòng thử lại.'), 'error'),
              })}
              style={[styles.action, { borderColor: post.liked ? theme.bronze : theme.controlBorder, backgroundColor: post.liked ? theme.bronzeSoft : 'transparent' }]}>
              <VisitorIcon name={post.liked ? 'heart' : 'heart-outline'} color={post.liked ? theme.bronzeText : theme.ink} size={20} />
              <Text style={[theme.type.label, styles.actionText, { color: theme.ink }]}>{formatNumber(post.likeCount, locale)}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${formatNumber(post.commentCount, locale)} ${t('ui.posts.comments-lower', 'bình luận')}`}
              onPress={() => scroll.current?.scrollTo({ y: bodyY.current + commentsY.current, animated: true })}
              style={[styles.action, { borderColor: theme.controlBorder }]}>
              <VisitorIcon name="chatbubble-outline" color={theme.ink} size={20} />
              <Text style={[theme.type.label, styles.actionText, { color: theme.ink }]}>{formatNumber(post.commentCount, locale)}</Text>
            </Pressable>
            <Pressable testID="post-share" accessibilityRole="button" accessibilityLabel={t('ui.posts.share', 'Chia sẻ')} onPress={() => void share()}
              style={[styles.action, { borderColor: theme.controlBorder }]}>
              <VisitorIcon name="share-outline" color={theme.ink} size={20} />
              <Text style={[theme.type.label, styles.actionText, { color: theme.ink }]}>{t('ui.posts.share', 'Chia sẻ')}</Text>
            </Pressable>
          </View>
          <View onLayout={(event) => { commentsY.current = event.nativeEvent.layout.y; }}><PostComments slug={post.slug} /></View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  feedback: { gap: 16, padding: 20 },
  article: { width: '100%', maxWidth: 700, alignSelf: 'center', paddingBottom: 48 },
  cover: { width: '100%' },
  body: { gap: 32, paddingHorizontal: 20, paddingTop: 24 },
  head: { gap: 12 },
  meta: { fontSize: 13, lineHeight: 19 },
  lede: { fontSize: 18, lineHeight: 28 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: 16 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, borderWidth: 1, borderRadius: 999, paddingHorizontal: 18 },
  actionText: { fontSize: 14, lineHeight: 20 },
});
