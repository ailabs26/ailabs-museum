import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { EditorialButton } from '@/components/ui/EditorialButton';
import { FormField } from '@/components/ui/FormField';
import { ApiException } from '@/core/api/api-error';
import { formatDate } from '@/core/i18n/format';
import { useI18n } from '@/core/i18n/I18nProvider';
import { useCatalogueTheme } from '@/features/catalogue/catalogueTheme';
import { postsApi } from './postsApi';
import { usePostComments } from './usePosts';

/** Bình luận đã duyệt và form gửi bình luận mới (hiện sau khi bảo tàng duyệt). */
export function PostComments({ slug }: { slug: string }) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const comments = usePostComments(slug, true);
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const send = useMutation({
    // Mất mạng thì báo lỗi ngay, không xếp hàng gửi ngầm sau này.
    networkMode: 'always',
    mutationFn: () => postsApi.comment(slug, { authorName: name.trim(), body: body.trim() }),
    onSuccess: () => setBody(''),
  });
  const ready = Boolean(name.trim() && body.trim());
  const failure = send.error instanceof ApiException && send.error.status === 429
    ? t('ui.newsletter.too-many', 'Bạn thao tác hơi nhanh, vui lòng thử lại sau ít phút.')
    : t('ui.posts.send-error', 'Chưa gửi được bình luận, hãy thử lại.');

  return (
    <View testID="post-comments" style={styles.section}>
      <Text accessibilityRole="header" style={[theme.type.display, styles.title, { color: theme.ink }]}>{t('ui.posts.comments', 'Bình luận')}</Text>
      {comments.data?.length ? comments.data.map((comment) => (
        <View key={comment.id} style={[styles.comment, { borderTopColor: theme.hairline }]}>
          <View style={styles.head}>
            <Text style={[theme.type.label, styles.author, { color: theme.ink }]}>{comment.authorName}</Text>
            <Text style={[theme.type.body, styles.small, { color: theme.muted }]}>{formatDate(comment.createdAt, locale)}</Text>
          </View>
          <Text selectable style={[theme.type.body, styles.text, { color: theme.ink }]}>{comment.body}</Text>
        </View>
      )) : comments.isSuccess ? (
        <Text style={[theme.type.body, styles.text, { color: theme.muted }]}>
          {t('ui.posts.no-comments', 'Chưa có bình luận nào. Hãy là người đầu tiên chia sẻ cảm nghĩ.')}
        </Text>
      ) : comments.isError ? (
        <EditorialButton variant="outline" size="compact" iconLeft="refresh" label={t('ui.common.retry', 'Thử lại')}
          onPress={() => void comments.refetch()} style={styles.start} />
      ) : null}

      <View style={[styles.form, { borderTopColor: theme.border }]}>
        <Text accessibilityRole="header" style={[theme.type.heading, styles.formTitle, { color: theme.ink }]}>
          {t('ui.posts.leave-comment', 'Để lại bình luận')}
        </Text>
        <FormField testID="comment-name" label={t('ui.posts.your-name', 'Tên của bạn')} value={name} onChangeText={setName}
          maxLength={80} autoComplete="nickname" textContentType="nickname" />
        <FormField testID="comment-body" label={t('ui.posts.your-comment', 'Nội dung bình luận')} value={body} onChangeText={setBody}
          maxLength={2000} multiline />
        <Text style={[theme.type.body, styles.small, { color: theme.muted }]}>
          {t('ui.posts.moderation-note', 'Bình luận sẽ hiển thị sau khi được bảo tàng duyệt.')}
        </Text>
        <EditorialButton testID="comment-send" disabled={!ready || send.isPending}
          label={send.isPending ? t('ui.posts.sending', 'Đang gửi…') : t('ui.posts.send', 'Gửi bình luận')} onPress={() => send.mutate()} />
        {send.isSuccess ? (
          <Text accessibilityLiveRegion="polite" style={[theme.type.medium, styles.text, { color: theme.bronzeText }]}>
            {t('ui.posts.sent', 'Cảm ơn bạn! Bình luận đang chờ duyệt.')}
          </Text>
        ) : send.isError ? (
          <Text accessibilityRole="alert" style={[theme.type.medium, styles.text, { color: theme.error }]}>{failure}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 16 },
  title: { fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  comment: { borderTopWidth: 1, paddingTop: 14, gap: 6 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 10 },
  author: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 19 },
  text: { fontSize: 16, lineHeight: 25 },
  start: { alignSelf: 'flex-start' },
  form: { borderTopWidth: 1, paddingTop: 20, gap: 14 },
  formTitle: { fontSize: 21, lineHeight: 28 },
});
