import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import { toBcp47 } from '@/core/i18n/format';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { useCatalogueTheme } from './catalogueTheme';
import { localizeExhibit, resolveTranscript } from './localizeContent';

function creditText(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

export function ExhibitStorySection({ exhibit }: { exhibit: PublicRoomExhibitPayload }) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const { description } = localizeExhibit(exhibit, locale);
  const transcript = resolveTranscript(exhibit, locale);
  const credits = [
    { label: t('ui.credits.image', 'Hình ảnh'), rights: exhibit.image?.rights },
    { label: t('ui.credits.audio-vi', 'Thuyết minh tiếng Việt'), rights: exhibit.audio?.vi?.audio.rights },
    { label: t('ui.credits.audio-en', 'Thuyết minh tiếng Anh'), rights: exhibit.audio?.en?.audio.rights },
  ].flatMap(({ label, rights }) => {
    const author = creditText(rights?.author);
    const source = creditText(rights?.source);
    const license = creditText(rights?.license);
    return author || source || license ? [{ label, author, source, license }] : [];
  });

  const heading = [styles.heading, { color: theme.ink, fontFamily: theme.headingFont }];
  const body = [styles.body, { color: theme.ink }];
  return (
    <>
      {description.trim() ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={heading}>{t('ui.exhibit.story', 'Câu chuyện hiện vật')}</Text>
          <Text style={body}>{description}</Text>
        </View>
      ) : null}
      {transcript.text && transcript.locale ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={heading}>{t('ui.exhibit.transcript', 'Bản thuyết minh')}</Text>
          {transcript.locale === 'vi' && locale !== 'vi' ? (
            <Text style={[styles.caption, { color: theme.muted }]}>
              {t('ui.mobile.exhibit.transcript-original', 'Chưa có bản dịch thuyết minh, đang hiển thị bản tiếng Việt gốc.')}
            </Text>
          ) : null}
          <Text style={body} accessibilityLanguage={toBcp47(transcript.locale)}>{transcript.text}</Text>
        </View>
      ) : null}
      {credits.length ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={heading}>{t('ui.exhibit.credits', 'Nguồn & bản quyền')}</Text>
          {credits.map(({ label, author, source, license }, index) => (
            <View key={index} style={styles.credit}>
              <Text style={[body, styles.emphasis]}>{label}</Text>
              {author ? <Text style={body}>{t('ui.credits.author', 'Tác giả: {value}', { value: author })}</Text> : null}
              {source ? <Text style={body}>{t('ui.credits.source', 'Nguồn: {value}', { value: source })}</Text> : null}
              {license ? <Text style={body}>{t('ui.credits.license', 'Giấy phép: {value}', { value: license })}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 26 },
  caption: { fontSize: 14, lineHeight: 20 },
  credit: { gap: 2 },
  emphasis: { fontWeight: '600' },
});
