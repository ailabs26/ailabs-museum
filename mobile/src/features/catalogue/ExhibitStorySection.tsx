import { StyleSheet, Text, View } from 'react-native';
import { useI18n } from '@/core/i18n/I18nProvider';
import { toBcp47 } from '@/core/i18n/format';
import type { PublicRoomExhibitPayload } from '@/features/scene3d/museumTypes';
import { useCatalogueTheme } from './catalogueTheme';
import { collectMediaCredits } from './mediaCredits';
import { MediaCreditList } from './MediaCreditList';
import { readingText, useReading } from '@/features/reading/readingStore';
import { localizeExhibit, resolveTranscript } from './localizeContent';

/** Câu chuyện, lời thuyết minh và ghi công; áp cỡ chữ và kiểu chữ của chế độ đọc. */
export function ExhibitStorySection({ exhibit }: { exhibit: PublicRoomExhibitPayload }) {
  const { locale, t } = useI18n();
  const theme = useCatalogueTheme();
  const { description } = localizeExhibit(exhibit, locale);
  const transcript = resolveTranscript(exhibit, locale);
  const reading = useReading();

  const heading = [styles.heading, { color: theme.ink, fontFamily: theme.headingFont }];
  const body = [reading.enabled ? theme.type.heading : theme.type.body, readingText(reading), { color: theme.ink }];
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
      {collectMediaCredits(exhibit, t).length ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={heading}>{t('ui.exhibit.credits', 'Nguồn & bản quyền')}</Text>
          <MediaCreditList exhibit={exhibit} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  heading: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  caption: { fontSize: 14, lineHeight: 20 },
});
